import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import Hud from '../components/Hud';
import RoundMeta from '../components/RoundMeta';
import AnswerBar from '../components/AnswerBar';
import RulesStrip from '../components/RulesStrip';
import TileBank from '../components/TileBank';
import Controls from '../components/Controls';
import ResultBanner from '../components/ResultBanner';
import GuideModal from '../components/GuideModal';
import AccountPrompt from '../components/AccountPrompt';
import SharePanel from '../components/SharePanel';
import Countdown, { TimeBar } from '../multiplayer/Countdown';
import { BossBanner } from '../multiplayer/Fever';
import AnswerReveal from '../multiplayer/AnswerReveal';
import NearMiss, { solutionTiles } from '../game/NearMiss';
import XpCard from '../xp/XpCard';
import { useGame } from '../game/useGame';
import { useAuth } from '../auth/AuthContext';
import { profileFromEntry } from '../xp/xp';
import {
  checkChallengeRound,
  endChallengeRound,
  enterChallenge,
  fetchChallenge,
  fetchChallengeResults,
  joinChallengeAsGuest,
  startChallengeRound,
} from '../api/challenges';
import { passOnText, challengeText } from '../challenge/share';
import { compareScores, formatDuration, scoreLine } from '../challenge/score';
import { useAnswerSounds, useMusic, useSoundCue } from '../sound/useSound';
import { fmt, withColors } from '../ui/look';

/** The server calls a challenge makes. Tests pass fakes. */
export const challengeApi = {
  load: fetchChallenge,
  results: fetchChallengeResults,
  join: joinChallengeAsGuest,
  enter: enterChallenge,
  start: startChallengeRound,
  check: checkChallengeRound,
  end: endChallengeRound,
};

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * /c/{code}: a friend's challenge. Shows the sender's score, then plays the
 * same puzzles in order, each round on the server's clock, then the table of
 * everyone who played. Anyone can play: signed-out friends pick a name and
 * play as a guest. Always a friendly game (no boards).
 */
export default function ChallengeScreen({ api = challengeApi }) {
  const { code = '' } = useParams();
  const auth = useAuth();
  const [view, setView] = useState({ phase: 'loading', challenge: null, error: null });
  const [round, setRound] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const [score, setScore] = useState(0);
  const [gameXp, setGameXp] = useState(null);
  const busy = useRef(false);
  const signedIn = auth.status === 'authed';
  const from = `/c/${code}`;

  const startRound = useCallback(
    async (challenge, number) => {
      if (busy.current) return;
      busy.current = true;
      setView((v) => ({ ...v, phase: 'starting', error: null }));
      try {
        setRound(await api.start(code, number));
        setOutcome(null);
        setView({ phase: 'round', challenge, error: null });
      } catch (err) {
        setView({ phase: 'intro', challenge, error: err?.message ?? 'Could not start the round.' });
      } finally {
        busy.current = false;
      }
    },
    [api, code],
  );

  // Pick up where the play stands: the open round, the next one, or the table.
  const resume = useCallback(
    (challenge) => {
      const play = challenge.me?.play;
      if (!play) return;
      setScore(play.score);
      if (play.finished) {
        setGameXp(play.gameXp);
        setView({ phase: 'results', challenge, error: null });
      } else if (play.current) {
        setRound(play.current);
        setOutcome(null);
        setView({ phase: 'round', challenge, error: null });
      } else {
        startRound(challenge, play.nextRound ?? 1);
      }
    },
    [startRound],
  );

  const load = useCallback(async () => {
    try {
      const challenge = await api.load(code);
      const play = challenge.me?.play;
      setScore(play?.score ?? 0);
      setGameXp(play?.gameXp ?? null);
      if (challenge.me?.isSender || play?.finished) setView({ phase: 'results', challenge, error: null });
      // A reload or reopened link mid-puzzle: straight back in, on the same clock.
      else if (play?.current) resume(challenge);
      else setView({ phase: 'intro', challenge, error: null });
    } catch (err) {
      setView({ phase: 'error', challenge: null, error: err?.message ?? 'Could not load the challenge.' });
    }
  }, [api, code, resume]);

  // Once, after a saved token has been checked (so `me` comes back). Joining
  // as a guest signs in mid-way: that must not reload the screen.
  const loaded = useRef(false);
  useEffect(() => {
    if (auth.status === 'checking' || loaded.current) return;
    loaded.current = true;
    load();
  }, [auth.status, load]);

  const begin = async (name) => {
    if (busy.current) return;
    busy.current = true;
    setView((v) => ({ ...v, phase: 'joining', error: null }));
    try {
      let challenge;
      if (signedIn) {
        challenge = await api.enter(code);
      } else {
        const joined = await api.join(code, name);
        auth.enterAsGuest({ token: joined.token, user: joined.user });
        challenge = joined.challenge;
      }
      busy.current = false;
      resume(challenge);
    } catch (err) {
      busy.current = false;
      const message = err?.errors?.name?.[0] ?? err?.message ?? 'Could not start the challenge.';
      setView((v) => ({ ...v, phase: 'intro', error: message }));
    }
  };

  const onOver = useCallback(
    (result) => {
      setOutcome(result);
      setScore(result.score);
      if (result.xp?.eligible) auth.setXp(profileFromEntry(result.xp));
      if (result.gameXp) {
        setGameXp(result.gameXp);
        if (result.gameXp.eligible) auth.setXp(profileFromEntry(result.gameXp));
      }
      setView((v) => ({ ...v, phase: 'over' }));
    },
    [auth],
  );

  const { phase, challenge, error } = view;

  if (phase === 'loading' || !challenge) {
    return (
      <main className="app">
        <p className="brand">[ REBUS PUZZLE GAME ]</p>
        {phase === 'error' ? (
          <section className="card" role="alert" style={{ textAlign: 'center' }}>
            <p>{error}</p>
            <button type="button" className="btn btn--green btn--block" onClick={load}>
              Try again
            </button>
          </section>
        ) : (
          <p className="subtitle" role="status">
            Loading the challenge…
          </p>
        )}
        <div className="grow" />
        <Link className="btn btn--block" to="/">
          Back to Home
        </Link>
      </main>
    );
  }

  if (phase === 'round' && round) {
    return (
      <ChallengeRound
        key={round.number}
        code={code}
        round={round}
        roundsTotal={challenge.roundsTotal}
        score={score}
        api={api}
        onOver={onOver}
      />
    );
  }

  if (phase === 'over' && round && outcome) {
    const last = outcome.finished || round.number >= challenge.roundsTotal;
    return (
      <RoundOver
        code={code}
        round={round}
        outcome={outcome}
        roundsTotal={challenge.roundsTotal}
        from={from}
        last={last}
        onNext={() =>
          last ? setView({ phase: 'results', challenge, error: null }) : startRound(challenge, round.number + 1)
        }
      />
    );
  }

  if (phase === 'results') {
    return <ChallengeResults challenge={challenge} code={code} api={api} gameXp={gameXp} guest={auth.user?.is_guest} from={from} />;
  }

  return <Intro challenge={challenge} signedIn={signedIn} user={auth.user} error={error} busy={phase !== 'intro'} onPlay={begin} />;
}

function Intro({ challenge, signedIn, user, error, busy, onPlay }) {
  const [name, setName] = useState('');
  const { sender } = challenge;
  const play = challenge.me?.play;
  const closed = challenge.expired ? 'This challenge has ended.' : challenge.full && !play ? 'This challenge is full.' : null;

  const submit = (event) => {
    event.preventDefault();
    onPlay(name.trim());
  };

  return (
    <main className="app">
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      <section className="challenge-intro" aria-label="Challenge">
        <p className="label">Challenge</p>
        <h2 className="title">
          {sender.name} got {scoreLine(sender.solved, challenge.roundsTotal, sender.timeMs)}. Beat that!
        </h2>
        <p className="subtitle challenge-intro__limits">
          {plural(challenge.roundsTotal, 'puzzle')}, {challenge.roundSeconds} seconds each
          {challenge.bossSeconds ? ` (boss rounds ${challenge.bossSeconds} seconds)` : ''}
        </p>
        <p className="challenge-intro__category">{challenge.category ?? 'Mix'}</p>
        <p className="challenge-intro__note">
          The same puzzles {sender.name} played, in the same order. One go each.
          {challenge.timed
            ? ' Each clock starts when the puzzle appears; most solved wins, and a tie goes to the faster total time. Reading the answers between puzzles doesn’t count.'
            : ''}{' '}
          A friendly game: it doesn&apos;t count for the boards.
          {challenge.playsCount > 0 && ` ${plural(challenge.playsCount, 'friend')} played so far.`}
        </p>
      </section>

      {closed ? (
        <section className="card" role="status" style={{ textAlign: 'center' }}>
          <p>{closed}</p>
          <Link className="btn btn--green btn--block" to="/">
            Play something else
          </Link>
        </section>
      ) : (
        <form className="card challenge-play" onSubmit={submit} aria-label="Play the challenge">
          {signedIn ? (
            <p className="challenge-play__as">
              Playing as <b>{user?.name}</b>
              {user?.is_guest ? ' (guest)' : ''}
            </p>
          ) : (
            <label className="field">
              <span>Your name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={16} autoComplete="nickname" required />
            </label>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="btn btn--green btn--big btn--block"
            disabled={busy || (!signedIn && name.trim().length < 2)}
          >
            {busy ? 'Getting ready…' : play ? 'Keep going' : 'Start'}
          </button>
          {!signedIn && (
            <p className="challenge-play__alt">
              No account needed. Have one? <Link to="/login" state={{ from: `/c/${challenge.code}` }}>Log in</Link>
            </p>
          )}
        </form>
      )}
      <div className="grow" />
      <Link className="btn btn--block" to="/">
        Back to Home
      </Link>
    </main>
  );
}

/** One round on the server's clock. Mount with key={round.number}. Competitions reuse it. */
export function ChallengeRound({ code, round, roundsTotal, score, api, onOver, strip = null }) {
  const [shown, setShown] = useState(score);
  const ending = useRef(false);

  const end = useCallback(async () => {
    if (ending.current) return;
    ending.current = true;
    try {
      onOver(await api.end(code, round.number));
    } catch {
      ending.current = false;
    }
  }, [api, code, round.number, onOver]);

  const check = useCallback(
    async (_roundId, tileIds) => {
      const result = await api.check(code, round.number, tileIds);
      setShown(result.score);
      if (result.roundOver) {
        ending.current = true;
        // Let the banner show the verdict for a moment before the answer.
        setTimeout(() => onOver(result), result.correct ? 700 : 0);
      }
      return { correct: result.correct, points: result.points, answer: null, score: result.score };
    },
    [api, code, round.number, onOver],
  );

  const rounds = useMemo(() => [round], [round]);
  const game = useGame(rounds, check);
  const { state } = game;
  const [guideOpen, setGuideOpen] = useState(false);
  const closeGuide = useCallback(() => setGuideOpen(false), []);
  useAnswerSounds(state.status);
  useMusic('round');

  const tiles = useMemo(() => withColors(round.tiles), [round.tiles]);
  const tileById = (id) => tiles.find((t) => t.id === id);
  const locked = ['checking', 'correct'].includes(state.status);

  return (
    <main className="app app--game">
      <Hud
        score={shown}
        left={
          <span className="pill">
            Round {round.number} of {roundsTotal}
          </span>
        }
        center={<Countdown round={round} onTimeUp={state.status === 'correct' ? undefined : end} timeUpSound={state.status !== 'correct'} />}
      />
      <TimeBar round={round} />
      {strip}
      <BossBanner round={round} />
      <RoundMeta round={round} />
      <AnswerBar
        tiles={state.answer.map(tileById)}
        mode={round.mode}
        slots={round.slots}
        onRemove={game.remove}
        disabled={locked}
        wrong={state.status === 'wrong'}
      />
      <ResultBanner status={state.status} points={state.lastPoints} error={state.error} waitingText="Nice one!" />
      <RulesStrip round={round} />
      <TileBank tiles={state.bank.map(tileById)} placedIds={state.answer} onPlace={game.place} disabled={locked} />
      <Controls
        onCheck={game.submit}
        onClear={game.clear}
        onGiveUp={end}
        onGuide={() => setGuideOpen(true)}
        canCheck={!locked && state.answer.length > 0}
        checking={state.status === 'checking'}
        disabled={locked}
      />
      <GuideModal open={guideOpen} onClose={closeGuide} />
    </main>
  );
}

/**
 * A round's verdict and answer. `report` says which round a report is about
 * (default: this challenge's). `strip` (e.g. "Sponsored by") sits under the title.
 */
export function RoundOver({ code, round, outcome, roundsTotal, from, last, onNext, report = null, strip = null }) {
  const tiles = useMemo(() => withColors(round.tiles), [round.tiles]);
  return (
    <main className="app">
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      {strip}
      {!outcome.correct && outcome.reveal && (
        <NearMiss tiles={solutionTiles(tiles, outcome.reveal.tileIds)} mode={round.mode} title="The answer was" />
      )}
      <section className="challenge-verdict" aria-label="Round result">
        <p className="label">
          Round {round.number} of {roundsTotal}
        </p>
        <h2 className="title">
          {outcome.correct ? `Solved! +${outcome.points}` : outcome.timeUp ? "Time's up!" : 'Skipped'}
        </h2>
        <p className="subtitle">
          {plural(outcome.solved, 'puzzle')} solved · <span aria-hidden="true">★</span> {fmt(outcome.score)}
        </p>
      </section>
      <AnswerReveal answer={outcome.reveal} round={round} report={report ?? { mode: 'challenge', code, number: round.number }} />
      {outcome.correct && outcome.xp?.eligible && <XpCard entry={outcome.xp} from={from} />}
      <div className="grow" />
      <button type="button" className="btn btn--green btn--big btn--block" onClick={onNext}>
        {last ? 'See how you did' : 'Next round'}
      </button>
    </main>
  );
}

function ChallengeResults({ challenge, code, api, gameXp, guest, from }) {
  const [table, setTable] = useState({ status: 'loading', rows: [] });
  const me = challenge.me;
  const isSender = me?.isSender;
  useSoundCue('fanfare', !isSender, 300);

  useEffect(() => {
    let live = true;
    api
      .results(code)
      .then((r) => live && setTable({ status: 'ready', rows: r.rows }))
      .catch(() => live && setTable({ status: 'error', rows: [] }));
    return () => {
      live = false;
    };
  }, [api, code]);

  const mine = table.rows.find((r) => r.isYou);
  const sender = challenge.sender;
  const total = challenge.roundsTotal;
  let headline = `${sender.name}'s challenge`;
  if (isSender) headline = 'Your challenge';
  else if (mine) {
    const versus = compareScores(challenge.timed, mine, sender);
    headline = versus > 0 ? `You beat ${sender.name}!` : versus === 0 ? `You tied with ${sender.name}!` : `${sender.name} wins this one`;
  }
  const line = (r) => scoreLine(r.solved, total, challenge.timed ? r.timeMs : null);

  return (
    <main className="app">
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      <section className="challenge-final" aria-label="Challenge results">
        <p className="label">Challenge</p>
        <h2 className="title">{headline}</h2>
        {mine && !isSender && (
          <p className="subtitle">
            You {line(mine)} · {sender.name} {line(sender)}
          </p>
        )}
        <p className="friendly-badge friendly-badge--center">Friendly game: doesn&apos;t count for boards</p>
      </section>

      <section className="card" aria-label="Everyone who played">
        {table.status === 'loading' && <p role="status">Loading the table…</p>}
        {table.status === 'error' && <p role="alert">Could not load the table.</p>}
        {table.status === 'ready' && (
          <ol className="challenge-table">
            {table.rows.map((r) => (
              <li key={`${r.rank}-${r.name}`} className={r.isYou ? 'is-you' : undefined}>
                <span className="challenge-table__rank">{r.rank}</span>
                <span className="challenge-table__name">
                  {r.name}
                  {r.isYou && ' (you)'}
                  {r.isSender && <small> sent it</small>}
                  {r.isGuest && <small> guest</small>}
                </span>
                <span className="challenge-table__score">
                  {challenge.timed ? (
                    <>
                      {r.solved}/{total}
                      {r.timeMs != null && <> · {formatDuration(r.timeMs)}</>}
                    </>
                  ) : (
                    <>
                      {r.solved}/{total} · {fmt(r.points)}
                    </>
                  )}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {gameXp?.eligible && <XpCard entry={gameXp} scope="game" />}
      {guest && (
        <AccountPrompt
          from={from}
          text="You're playing as a guest. Create an account to keep this score, earn stars and get on the leaderboards."
        />
      )}

      <SharePanel
        text={
          isSender
            ? challengeText(challenge)
            : passOnText(challenge, mine?.solved ?? me?.play?.solved ?? 0, mine?.timeMs ?? me?.play?.timeMs ?? null)
        }
        label="Pass it on"
        kind="challenge"
        shareLabel={isSender ? 'Send to friends' : 'Challenge your friends'}
      />

      <div className="grow" />
      <Link className="btn btn--block" to="/">
        Back to Home
      </Link>
    </main>
  );
}
