import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router';
import SharePanel from '../components/SharePanel';
import XpCard from '../xp/XpCard';
import { ChallengeRound, RoundOver } from './ChallengeScreen';
import { useAuth } from '../auth/AuthContext';
import { profileFromEntry } from '../xp/xp';
import {
  checkCompetitionRound,
  chooseCompetitionGroup,
  endCompetitionRound,
  enterCompetition,
  fetchCompetition,
  startCompetitionRound,
} from '../api/competitions';
import { formatDuration } from '../challenge/score';
import { competitionShareText, countdown, localTime, needsText, plural, STATUS_LABELS, winnersText } from '../competition/competitionFormat';
import { fmt } from '../ui/look';

/** The server calls the competition page makes. Tests pass fakes. */
export const competitionApi = {
  load: fetchCompetition,
  choose: chooseCompetitionGroup,
  enter: enterCompetition,
  start: startCompetitionRound,
  check: checkCompetitionRound,
  end: endCompetitionRound,
};

const POLL_MS = 30_000;
const NOT_COUNTED = {
  admin: "You're an admin: you can play, but your score isn't counted.",
  test: "This is a test account: your score isn't counted.",
  disqualified: "You've been disqualified from this competition.",
};

/**
 * /competitions/{code}: a team competition. Details, a countdown, the group
 * table and the player's group's top players; pick a group (locked at the
 * first puzzle), play the puzzles once on the server's clock, then share.
 * `?group=` (the invite link) preselects a group.
 */
export default function CompetitionScreen({ api = competitionApi }) {
  const { code = '' } = useParams();
  const [params] = useSearchParams();
  const inviteGroup = Number(params.get('group')) || null;
  const auth = useAuth();
  const [view, setView] = useState({ phase: 'loading', competition: null, error: null });
  const [round, setRound] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const [score, setScore] = useState(0);
  const busy = useRef(false);
  const from = `/competitions/${code}${inviteGroup ? `?group=${inviteGroup}` : ''}`;

  const load = useCallback(
    async (keepPhase = false) => {
      try {
        const competition = await api.load(code, { group: inviteGroup });
        setView((v) => (keepPhase && v.phase !== 'detail' ? v : { phase: 'detail', competition, error: null }));
        return competition;
      } catch (err) {
        if (!keepPhase) setView({ phase: 'error', competition: null, error: err?.message ?? 'Could not load the competition.' });
        return null;
      }
    },
    [api, code, inviteGroup],
  );

  // Once the saved sign-in has been checked (so `me` comes back).
  const loaded = useRef(false);
  useEffect(() => {
    if (auth.status === 'checking' || loaded.current) return;
    loaded.current = true;
    load();
  }, [auth.status, load]);

  // The table moves while it's live: refresh it on the details page.
  const live = view.phase === 'detail' && ['live', 'scheduled'].includes(view.competition?.status);
  useEffect(() => {
    if (!live) return undefined;
    const timer = setInterval(() => load(true), POLL_MS);
    return () => clearInterval(timer);
  }, [live, load]);

  const startRound = useCallback(
    async (competition, number) => {
      if (busy.current) return;
      busy.current = true;
      setView((v) => ({ ...v, phase: 'starting', error: null }));
      try {
        setRound(await api.start(code, number));
        setOutcome(null);
        setView({ phase: 'round', competition, error: null });
      } catch (err) {
        busy.current = false;
        const fresh = await load();
        setView((v) => ({ ...v, phase: 'detail', competition: fresh ?? competition, error: err?.message ?? 'Could not start the puzzle.' }));
        return;
      }
      busy.current = false;
    },
    [api, code, load],
  );

  const play = async () => {
    if (busy.current) return;
    busy.current = true;
    setView((v) => ({ ...v, phase: 'starting', error: null }));
    try {
      const competition = await api.enter(code);
      busy.current = false;
      const p = competition.me?.play;
      setScore(p?.score ?? 0);
      if (p?.current) {
        setRound(p.current);
        setOutcome(null);
        setView({ phase: 'round', competition, error: null });
      } else if (p && !p.finished && p.nextRound) {
        startRound(competition, p.nextRound);
      } else {
        setView({ phase: 'detail', competition, error: null });
      }
    } catch (err) {
      busy.current = false;
      setView((v) => ({ ...v, phase: 'detail', error: err?.message ?? 'Could not start.' }));
    }
  };

  const choose = async (groupId) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const competition = await api.choose(code, groupId);
      setView({ phase: 'detail', competition, error: null });
    } catch (err) {
      setView((v) => ({ ...v, error: err?.message ?? 'Could not choose that group.' }));
    } finally {
      busy.current = false;
    }
  };

  const onOver = useCallback(
    (result) => {
      setOutcome(result);
      setScore(result.score);
      if (result.xp?.eligible) auth.setXp(profileFromEntry(result.xp));
      if (result.gameXp?.eligible) auth.setXp(profileFromEntry(result.gameXp));
      setView((v) => ({ ...v, phase: 'over' }));
    },
    [auth],
  );

  const roundApi = useMemo(() => ({ check: api.check, end: api.end }), [api]);
  const { phase, competition, error } = view;

  if (phase === 'loading' || !competition) {
    return (
      <main className="app">
        <p className="brand">[ REBUS PUZZLE GAME ]</p>
        {phase === 'error' ? (
          <section className="card" role="alert" style={{ textAlign: 'center' }}>
            <p>{error}</p>
            <button type="button" className="btn btn--green btn--block" onClick={() => load()}>
              Try again
            </button>
          </section>
        ) : (
          <p className="subtitle" role="status">
            Loading the competition…
          </p>
        )}
        <div className="grow" />
        <Link className="btn btn--block" to="/competitions">
          All competitions
        </Link>
      </main>
    );
  }

  if (phase === 'round' && round) {
    return (
      <ChallengeRound key={round.number} code={code} round={round} roundsTotal={competition.puzzles} score={score} api={roundApi} onOver={onOver} />
    );
  }

  if (phase === 'over' && round && outcome) {
    const last = outcome.finished || round.number >= competition.puzzles;
    return (
      <RoundOver
        code={code}
        round={round}
        outcome={outcome}
        roundsTotal={competition.puzzles}
        from={from}
        last={last}
        report={{ mode: 'competition', code, number: round.number }}
        onNext={() => (last ? load() : startRound(competition, round.number + 1))}
      />
    );
  }

  return (
    <Details
      competition={competition}
      auth={auth}
      inviteGroup={inviteGroup}
      error={error}
      busy={phase === 'starting'}
      from={from}
      onChoose={choose}
      onPlay={play}
    />
  );
}

/** Ticks once a second: the server's "now", from the offset measured when the page loaded. */
function useServerNow(offset) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(timer);
  }, [offset]);
  return now;
}

function Details({ competition: c, auth, inviteGroup, error, busy, from, onChoose, onPlay }) {
  const now = useServerNow(c.clockOffset);
  const me = c.me;
  const mine = me?.group?.id ?? null;
  const focus = c.focus;
  const myRow = mine ? c.table.find((r) => r.group.id === mine) : null;

  let clock = null;
  if (c.status === 'scheduled') clock = `Starts in ${countdown(c.startsAt - now)}`;
  else if (c.status === 'live') clock = `Ends in ${countdown(c.endsAt - now)}`;

  return (
    <main className="app competition">
      <p className="brand">[ REBUS PUZZLE GAME ]</p>

      <section className="card competition-head" aria-label="Competition">
        <p className="competition-head__status">
          <span className={`pill pill--${c.status}`}>{STATUS_LABELS[c.status] ?? c.status}</span>
          {clock && (
            <span className="competition-head__clock" role="timer">
              {clock}
            </span>
          )}
        </p>
        <h1 className="title competition-head__name">{c.name}</h1>
        {c.prize && (
          <div className="competition-head__prize" aria-label="Prize">
            <p>🎁 {c.prize}</p>
            {(c.prizeWinners || c.prizeContact) && (
              <p className="sponsored-prize__how">
                {[winnersText(c.prizeWinners), c.prizeContact].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
        )}
        {c.sponsor && (
          <p className="competition-head__sponsor">
            {c.sponsor.logoUrl && <img src={c.sponsor.logoUrl} alt="" width="32" height="32" loading="lazy" />}
            {c.sponsor.name && <span>Sponsored by {c.sponsor.name}</span>}
          </p>
        )}
        <p className="competition-head__when">
          {localTime(c.startsAt)} to {localTime(c.endsAt)} <small>(your time)</small>
        </p>
        <p className="competition-head__rules">
          {plural(c.puzzles, 'puzzle')}, {c.seconds} seconds each, one go. Each group&apos;s top {c.topN} scores count; a group needs{' '}
          {plural(c.minPlayers, 'player')} to win.
        </p>
      </section>

      {c.status === 'cancelled' && (
        <section className="card" role="status">
          <p>
            <b>This competition was cancelled.</b>
            {c.cancelledReason ? ` ${c.cancelledReason}` : ''}
          </p>
        </section>
      )}

      {c.status === 'ended' && (
        <section className="card competition-winner" role="status">
          {c.resultsFinal ? (
            c.winner ? (
              <p>
                🏆 <b>{c.winner.name}</b> won!
              </p>
            ) : (
              <p>No group reached {plural(c.minPlayers, 'player')}, so there is no winner.</p>
            )
          ) : (
            <p>Time&apos;s up! The last puzzles are finishing: results in a minute.</p>
          )}
          {me?.badge && <p className="competition-winner__badge">You earned a badge: {me.badge.label}</p>}
        </section>
      )}

      <MyPanel competition={c} auth={auth} inviteGroup={inviteGroup} myRow={myRow} error={error} busy={busy} from={from} onChoose={onChoose} onPlay={onPlay} />

      {focus && <TopPlayers row={focus} topN={c.topN} mine={focus.group.id === mine} />}

      <GroupTable table={c.table} mine={mine} />

      <div className="grow" />
      <Link className="btn btn--block" to="/competitions">
        All competitions
      </Link>
    </main>
  );
}

function MyPanel({ competition: c, auth, inviteGroup, myRow, error, busy, from, onChoose, onPlay }) {
  const me = c.me;
  const open = c.status === 'scheduled' || c.status === 'live';
  const [pick, setPick] = useState(() => String(me?.group?.id ?? (c.groups.some((g) => g.id === inviteGroup) ? inviteGroup : '')));
  const location = useLocation();

  if (!me || auth.status !== 'authed') {
    if (!open) return null;
    return (
      <section className="card competition-me" aria-label="Play">
        <p>Log in to play for your group. It&apos;s free.</p>
        <div className="competition-me__row">
          <Link className="btn btn--green" to="/login" state={{ from: location.pathname + location.search }}>
            Log in
          </Link>
          <Link className="btn" to="/signup" state={{ from: location.pathname + location.search }}>
            Sign up
          </Link>
        </div>
      </section>
    );
  }

  if (me.isGuest) {
    return open ? (
      <section className="card competition-me" aria-label="Play">
        <p>Competitions need an account, so your score can count for your group.</p>
        <Link className="btn btn--green btn--block" to="/signup" state={{ from: location.pathname + location.search }}>
          Sign up to play
        </Link>
      </section>
    ) : null;
  }

  const p = me.play;
  const s = me.score;
  const playedOut = s?.finished || (p && !p.current && !p.nextRound);
  const canPlay = c.status === 'live' && !me.disqualified && !playedOut;
  const why = me.notCounted ? NOT_COUNTED[me.notCounted] : null;
  const groupName = me.group?.name;
  const shareText =
    me.group && me.inviteUrl
      ? competitionShareText({ name: c.name, group: groupName, points: s?.points ?? 0, rank: myRow?.rank, url: me.inviteUrl })
      : null;

  return (
    <section className="card competition-me" aria-label="Your entry">
      {why && <p className="competition-me__note" role="note">{why}</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {me.locked ? (
        <p className="competition-me__group">
          Playing for <b>{me.group.fullName}</b> <span className="pill">locked</span>
        </p>
      ) : (
        open && (
          <form
            className="competition-pick"
            onSubmit={(e) => {
              e.preventDefault();
              if (pick) onChoose(Number(pick));
            }}
          >
            <label className="field">
              <span>{me.group ? 'Your group (you can change it until you start)' : 'Choose your group'}</span>
              <select value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">Pick one…</option>
                {c.groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.fullName}
                  </option>
                ))}
              </select>
            </label>
            {String(me.group?.id ?? '') !== pick && (
              <button type="submit" className="btn btn--block" disabled={!pick || busy}>
                {me.group ? 'Change group' : 'Play for this group'}
              </button>
            )}
          </form>
        )
      )}

      {s && (
        <p className="competition-me__score">
          You: <b>{fmt(s.points)} points</b> · {plural(s.solved, 'puzzle')} solved
          {s.finished ? ` in ${formatDuration(s.timeMs)}` : ''}
        </p>
      )}

      {me.group && canPlay && (
        <button type="button" className="btn btn--green btn--big btn--block" disabled={busy} onClick={onPlay}>
          {busy ? 'Getting ready…' : p ? 'Keep going' : 'Start'}
        </button>
      )}
      {me.group && !me.locked && c.status === 'scheduled' && (
        <p className="competition-me__hint">You&apos;re in! Come back at {localTime(c.startsAt)} to play.</p>
      )}
      {me.group && !me.locked && !p && c.status === 'live' && (
        <p className="competition-me__hint">Your group locks when you start. Every puzzle has its own clock; reading the answers between puzzles doesn&apos;t count.</p>
      )}

      {p?.gameXp?.eligible && s?.finished && <XpCard entry={p.gameXp} scope="game" from={from} />}

      {shareText && (me.locked || c.status === 'scheduled') && (
        <SharePanel text={shareText} label={s ? 'Share your score' : `Invite friends to play for ${groupName}`} kind="competition" />
      )}
    </section>
  );
}

function TopPlayers({ row, topN, mine }) {
  return (
    <section className="card competition-top" aria-label={`Top players: ${row.group.name}`}>
      <p className="label">
        {mine ? 'Your group' : row.group.name}: top {topN}
      </p>
      <p className="competition-top__summary">
        {row.rank ? `#${row.rank} · ` : ''}
        {fmt(row.score)} points · {plural(row.players, 'player')}
        {!row.qualified && ` · ${needsText(row.needs)}`}
      </p>
      {row.top.length === 0 ? (
        <p className="subtitle">No scores yet. Be the first!</p>
      ) : (
        <ol className="competition-top__list">
          {row.top.map((p) => (
            <li key={p.userId}>
              <span className="competition-top__rank">{p.rank}</span>
              <span className="competition-top__name">{p.name}</span>
              <span className="competition-top__pts">{fmt(p.points)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function GroupTable({ table, mine }) {
  if (table.length === 0) return null;
  return (
    <section className="card competition-table" aria-label="Group table">
      <p className="label">Groups</p>
      <ol className="competition-table__list">
        {table.map((r) => (
          <li key={r.group.id} className={r.group.id === mine ? 'is-mine' : undefined}>
            <span className="competition-table__rank">{r.rank ?? '–'}</span>
            <span className="competition-table__name">
              {r.group.name}
              <small>{r.qualified ? plural(r.players, 'player') : needsText(r.needs)}</small>
            </span>
            <span className="competition-table__score">{fmt(r.score)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
