import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import SharePanel from '../components/SharePanel';
import XpCard from '../xp/XpCard';
import { ChallengeRound, RoundOver } from './ChallengeScreen';
import { useAuth } from '../auth/AuthContext';
import { profileFromEntry } from '../xp/xp';
import {
  checkSponsoredRound,
  endSponsoredRound,
  enterSponsored,
  fetchSponsored,
  joinSponsored,
  markSponsoredOpened,
  sponsoredVisitUrl,
  startSponsoredRound,
} from '../api/sponsored';
import { formatDuration } from '../challenge/score';
import { countdown, plural, STATUS_LABELS } from '../competition/competitionFormat';
import { localTime, sponsoredShareText } from '../sponsored/sponsoredFormat';
import SponsoredBy from '../sponsored/SponsoredBy';
import SponsoredPrize from '../sponsored/SponsoredPrize';
import LiveStart, { useServerNow } from '../sponsored/LiveStart';

/** The server calls the game page makes. Tests pass fakes. */
export const sponsoredApi = {
  load: fetchSponsored,
  enter: enterSponsored,
  join: joinSponsored,
  start: startSponsoredRound,
  check: checkSponsoredRound,
  end: endSponsoredRound,
  opened: markSponsoredOpened,
};

const POLL_MS = 30_000;
const NOT_COUNTED = {
  admin: "You're an admin: you can play, but your score isn't counted.",
  test: "This is a test account: your score isn't counted.",
  suspended: "Your score isn't counted.",
};

/**
 * /sponsored/{code}: a game run on a brand's behalf ("Open window"). Before
 * the start a countdown; while live, Start (accounts only, one attempt, each
 * puzzle on the server's clock); after the end the final board. "Sponsored
 * by" shows on the lobby, the rounds (a slim strip) and the results; our
 * own game name stays at the top. Times show in the player's own zone.
 * A live game is joined here and played in its room (/room/{code}).
 */
export default function SponsoredScreen({ api = sponsoredApi }) {
  const { code = '' } = useParams();
  const auth = useAuth();
  const [view, setView] = useState({ phase: 'loading', game: null, error: null });
  const [round, setRound] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const [score, setScore] = useState(0);
  const busy = useRef(false);
  const navigate = useNavigate();
  const from = `/sponsored/${code}`;

  const load = useCallback(
    async (keepPhase = false) => {
      try {
        const game = await api.load(code);
        setView((v) => (keepPhase && v.phase !== 'detail' ? v : { phase: 'detail', game, error: null }));
        return game;
      } catch (err) {
        if (!keepPhase) setView({ phase: 'error', game: null, error: err?.message ?? 'Could not load the game.' });
        return null;
      }
    },
    [api, code],
  );

  // Once the saved sign-in has been checked (so `me` comes back).
  const loaded = useRef(false);
  useEffect(() => {
    if (auth.status === 'checking' || loaded.current) return;
    loaded.current = true;
    load();
    api.opened?.(code);
  }, [auth.status, load, api, code]);

  const open = view.phase === 'detail' && ['live', 'scheduled'].includes(view.game?.status);
  useEffect(() => {
    if (!open) return undefined;
    const timer = setInterval(() => load(true), POLL_MS);
    return () => clearInterval(timer);
  }, [open, load]);

  const startRound = useCallback(
    async (game, number) => {
      if (busy.current) return;
      busy.current = true;
      setView((v) => ({ ...v, phase: 'starting', error: null }));
      try {
        setRound(await api.start(code, number));
        setOutcome(null);
        setView({ phase: 'round', game, error: null });
      } catch (err) {
        busy.current = false;
        const fresh = await load();
        setView((v) => ({ ...v, phase: 'detail', game: fresh ?? game, error: err?.message ?? 'Could not start the puzzle.' }));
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
      const game = await api.enter(code);
      busy.current = false;
      const p = game.me?.play;
      setScore(p?.score ?? 0);
      if (p?.current) {
        setRound(p.current);
        setOutcome(null);
        setView({ phase: 'round', game, error: null });
      } else if (p && !p.finished && p.nextRound) {
        startRound(game, p.nextRound);
      } else {
        setView({ phase: 'detail', game, error: null });
      }
    } catch (err) {
      busy.current = false;
      const fresh = await load(true);
      setView((v) => ({ ...v, phase: 'detail', game: fresh ?? v.game, error: err?.message ?? 'Could not start.' }));
    }
  };

  // Live: join the lobby, then on to the room (where the game happens).
  const join = async () => {
    if (busy.current) return;
    busy.current = true;
    setView((v) => ({ ...v, phase: 'starting', error: null }));
    try {
      const game = await api.join(code);
      busy.current = false;
      // No "How to play" dialog on arrival: it would cover the start time, and the
      // lobby already has the walkthrough under it.
      if (game.me?.roomCode) navigate(`/room/${game.me.roomCode}`);
      else setView({ phase: 'detail', game, error: null });
    } catch (err) {
      busy.current = false;
      const fresh = await load(true);
      setView((v) => ({ ...v, phase: 'detail', game: fresh ?? v.game, error: err?.message ?? 'Could not join.' }));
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
  const { phase, game, error } = view;

  if (phase === 'loading' || !game) {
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
            Loading the game…
          </p>
        )}
        <div className="grow" />
        <Link className="btn btn--block" to="/">
          Home
        </Link>
      </main>
    );
  }

  const strip = <SponsoredBy brand={game.brand} size="strip" />;

  if (phase === 'round' && round) {
    return <ChallengeRound key={round.number} code={code} round={round} roundsTotal={game.puzzles} score={score} api={roundApi} onOver={onOver} strip={strip} />;
  }

  if (phase === 'over' && round && outcome) {
    const last = outcome.finished || round.number >= game.puzzles;
    return (
      <RoundOver
        code={code}
        round={round}
        outcome={outcome}
        roundsTotal={game.puzzles}
        from={from}
        last={last}
        strip={strip}
        report={{ mode: 'sponsored', code, number: round.number }}
        onNext={() => (last ? load() : startRound(game, round.number + 1))}
      />
    );
  }

  return <Lobby game={game} auth={auth} error={error} busy={phase === 'starting'} from={from} code={code} onPlay={game.isLive ? join : play} />;
}

function Lobby({ game: g, auth, error, busy, from, code, onPlay }) {
  const now = useServerNow(g.clockOffset);
  const ended = g.status === 'ended';

  return (
    <main className="app sponsored" style={g.brand?.colour ? { '--brand': g.brand.colour } : undefined}>
      <p className="brand">[ REBUS PUZZLE GAME ]</p>

      <section className="card sponsored-head" aria-label="Game">
        <SponsoredBy brand={g.brand} />
        <p className="competition-head__status">
          <span className={`pill pill--${g.status}`}>{STATUS_LABELS[g.status] ?? g.status}</span>
          {g.status === 'live' && !g.isLive && (
            <span className="competition-head__clock" role="timer">
              Ends in {countdown(g.endsAt - now)}
            </span>
          )}
          {g.isLive && <span className="pill pill--dark">Live game</span>}
        </p>
        <h1 className="title sponsored-head__title">{g.title}</h1>
        {g.message && <p className="sponsored-head__message">{g.message}</p>}
        {g.isLive && g.status === 'scheduled' && <LiveStart game={g} />}
        {g.isLive && g.status === 'live' && <p className="sponsored-head__message">It&apos;s being played right now.</p>}
        {!g.isLive && g.status === 'scheduled' && (
          <p className="sponsored-countdown" role="timer" aria-label={`Starts in ${countdown(g.startsAt - now)}`}>
            <small>Starts in</small>
            <b>{countdown(g.startsAt - now)}</b>
          </p>
        )}
        {!ended && <SponsoredPrize prize={g.prize} />}
        {!g.isLive && (
          <p className="competition-head__when">
            {localTime(g.startsAt)} to {localTime(g.endsAt)} <small>(your time)</small>
          </p>
        )}
        <p className="competition-head__rules">
          {g.isLive
            ? `${plural(g.puzzles, 'round')}, ${g.seconds} seconds each, everyone plays together. Most points wins (faster answers score more); a tie goes to the faster total time.`
            : `${plural(g.puzzles, 'puzzle')}, ${g.seconds} seconds each, one go. Most solved wins; a tie goes to the faster total time.`}
          {g.playerLimit ? ` Up to ${plural(g.playerLimit, 'player')}.` : ''}
        </p>
        {g.rules && <p className="sponsored-head__rules">{g.rules}</p>}
        {g.brand?.hasWebsite && (
          <a className="btn btn--small btn--panel sponsored-head__visit" href={sponsoredVisitUrl(code)} target="_blank" rel="noopener noreferrer sponsored">
            Visit {g.brand.name} ↗
          </a>
        )}
      </section>

      {g.status === 'cancelled' && (
        <section className="card" role="status">
          <p>
            <b>This game was cancelled.</b>
            {g.cancelledReason ? ` ${g.cancelledReason}` : ''}
          </p>
        </section>
      )}

      {ended && <Finale game={g} />}

      <MePanel game={g} auth={auth} error={error} busy={busy} from={from} code={code} onPlay={onPlay} />

      <Board game={g} me={auth.user?.id ?? null} />

      <div className="grow" />
      <Link className="btn btn--block" to="/">
        Home
      </Link>
    </main>
  );
}

/** After the end: celebrate the top players (and the prize, only if there is one). */
function Finale({ game: g }) {
  const top = g.board.filter((r) => r.rank === 1);
  if (!g.resultsFinal) {
    return (
      <section className="card competition-winner" role="status">
        <p>Time&apos;s up! The last puzzles are finishing: the final board is ready in a minute.</p>
      </section>
    );
  }
  return (
    <section className="card competition-winner sponsored-finale" role="status" aria-label="Final results">
      <p className="sponsored-finale__cheer">🎉 Well played, everyone!</p>
      {top.length > 0 && (
        <p>
          🏆 <b>{top.map((r) => r.name).join(', ')}</b> {top.length === 1 ? 'tops' : 'top'} the board.
        </p>
      )}
      <SponsoredPrize prize={g.prize} />
    </section>
  );
}

function MePanel({ game: g, auth, error, busy, from, code, onPlay }) {
  const me = g.me;
  const location = useLocation();
  const open = g.status === 'scheduled' || g.status === 'live';

  if (!me || auth.status !== 'authed') {
    if (!open) return null;
    return (
      <section className="card competition-me" aria-label="Play">
        <p>Log in to play. It&apos;s free.</p>
        <div className="competition-me__row">
          <Link className="btn btn--green" to="/login" state={{ from: location.pathname }}>
            Log in
          </Link>
          <Link className="btn" to="/signup" state={{ from: location.pathname }}>
            Sign up
          </Link>
        </div>
      </section>
    );
  }

  if (me.isGuest) {
    return open ? (
      <section className="card competition-me" aria-label="Play">
        <p>This game needs an account, so your score can count.</p>
        <Link className="btn btn--green btn--block" to="/signup" state={{ from: location.pathname }}>
          Sign up to play
        </Link>
      </section>
    ) : null;
  }

  if (g.isLive) return <LiveMePanel game={g} me={me} error={error} busy={busy} code={code} onJoin={onPlay} />;

  const p = me.play;
  const s = me.score;
  const playedOut = s?.finished || (p && !p.current && !p.nextRound);
  const canPlay = g.status === 'live' && !playedOut && (me.entered || !g.full);
  const why = me.notCounted ? NOT_COUNTED[me.notCounted] : null;
  const brand = g.brand?.name ?? null;
  const shareText = sponsoredShareText({ title: g.title, brand, solved: s ? s.solved : null, puzzles: g.puzzles, rank: s?.rank, url: g.url, ended: g.status === 'ended' });

  return (
    <section className="card competition-me" aria-label="Your game">
      {why && (
        <p className="competition-me__note" role="note">
          {why}
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {s && (
        <p className="competition-me__score">
          {s.rank ? <b>#{s.rank} · </b> : null}
          {s.solved}/{g.puzzles} solved{s.finished ? ` in ${formatDuration(s.timeMs)}` : ''}
        </p>
      )}
      {canPlay && (
        <button type="button" className="btn btn--green btn--big btn--block" disabled={busy} onClick={onPlay}>
          {busy ? 'Getting ready…' : p ? 'Keep going' : 'Start'}
        </button>
      )}
      {g.status === 'live' && !me.entered && g.full && <p className="competition-me__hint">This game is full.</p>}
      {g.status === 'live' && !p && !g.full && (
        <p className="competition-me__hint">One go. Every puzzle has its own clock; reading the answers between puzzles doesn&apos;t count.</p>
      )}
      {g.status === 'scheduled' && <p className="competition-me__hint">Come back at {localTime(g.startsAt)} to play.</p>}
      {p?.gameXp?.eligible && s?.finished && g.status === 'live' && <XpCard entry={p.gameXp} scope="game" from={from} />}
      {(s?.finished || g.status === 'scheduled' || (g.status === 'live' && !p)) && (
        <SharePanel text={shareText} label={s?.finished ? 'Share your score' : 'Invite friends'} kind="sponsored" code={code} />
      )}
    </section>
  );
}

/** A live game: join the lobby (or go back to it), admins open the host view, and the score after. */
function LiveMePanel({ game: g, me, error, busy, code, onJoin }) {
  const s = me.score;
  const why = me.notCounted && !me.isHost ? NOT_COUNTED[me.notCounted] : null;
  const shareText = sponsoredShareText({ title: g.title, brand: g.brand?.name ?? null, solved: null, puzzles: g.puzzles, url: g.url, points: s ? s.points : null, rank: s?.rank, ended: g.status === 'ended' });

  return (
    <section className="card competition-me" aria-label="Your game">
      {why && (
        <p className="competition-me__note" role="note">
          {why}
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {s && (
        <p className="competition-me__score">
          {s.rank ? <b>#{s.rank} · </b> : null}
          {s.points ?? 0} points · {s.solved}/{g.puzzles} solved
        </p>
      )}
      {me.isHost && me.roomCode && g.status !== 'ended' && g.status !== 'cancelled' && (
        <>
          <p className="competition-me__hint">You&apos;re an admin: you run this game. Players join here and wait in the lobby.</p>
          <Link className="btn btn--green btn--big btn--block" to={`/room/${me.roomCode}`}>
            Open host view
          </Link>
        </>
      )}
      {!me.isHost && me.joined && me.roomCode && (g.status === 'scheduled' || g.status === 'live') && (
        <>
          <Link className="btn btn--green btn--big btn--block" to={`/room/${me.roomCode}`}>
            {g.status === 'live' ? 'Back to the game' : 'Go to the lobby'}
          </Link>
          {g.status === 'scheduled' && <p className="competition-me__hint">You&apos;re in. Wait in the lobby: the game starts there for everyone at once.</p>}
        </>
      )}
      {!me.isHost && !me.joined && g.status === 'scheduled' && !g.full && (
        <>
          <button type="button" className="btn btn--green btn--big btn--block" disabled={busy} onClick={onJoin}>
            {busy ? 'Joining…' : 'Join the game'}
          </button>
          <p className="competition-me__hint">Join now and wait in the lobby. Everyone plays the same puzzles at the same time.</p>
        </>
      )}
      {!me.isHost && !me.joined && g.status === 'scheduled' && g.full && <p className="competition-me__hint">This game is full.</p>}
      {!me.isHost && !me.joined && g.status === 'live' && <p className="competition-me__hint">This game has already started.</p>}
      {(g.status === 'scheduled' || (s && g.status === 'ended')) && (
        <SharePanel text={shareText} label={s ? 'Share your score' : 'Invite friends'} kind="sponsored" code={code} />
      )}
    </section>
  );
}

function Board({ game: g, me }) {
  // A live game has no scores before it starts: everyone would show 0 pts.
  if (g.isLive && g.status === 'scheduled') return null;
  if (g.board.length === 0) {
    return g.status === 'live' ? (
      <section className="card competition-top" aria-label="Top players">
        <p className="label">Top players</p>
        <p className="subtitle">No scores yet. Be the first!</p>
      </section>
    ) : null;
  }
  return (
    <section className="card competition-top" aria-label={g.status === 'ended' ? 'Final board' : 'Top players'}>
      <p className="label">{g.status === 'ended' ? 'Final board' : 'Top players'}</p>
      <ol className="competition-top__list sponsored-board">
        {g.board.map((r) => (
          <li key={r.userId} className={r.userId === me ? 'is-mine' : undefined}>
            <span className="competition-top__rank">{r.rank}</span>
            <span className="competition-top__name">{r.name}</span>
            <span className="competition-top__pts">
              {g.isLive ? `${r.points ?? 0} pts` : `${r.solved}/${g.puzzles}`} <small>{formatDuration(r.timeMs)}</small>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
