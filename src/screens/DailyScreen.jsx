import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import Hud from '../components/Hud';
import RoundMeta from '../components/RoundMeta';
import AnswerBar from '../components/AnswerBar';
import RulesStrip from '../components/RulesStrip';
import TileBank from '../components/TileBank';
import Controls from '../components/Controls';
import GuideModal from '../components/GuideModal';
import AnswerReveal from '../multiplayer/AnswerReveal';
import NearMiss, { solutionTiles } from '../game/NearMiss';
import XpCard from '../xp/XpCard';
import { answerDaily, fetchDaily } from '../api/daily';
import { ApiError } from '../api/client';
import { shareText } from '../daily/share';
import SharePanel from '../components/SharePanel';
import { sound } from '../sound/sound';
import { useMusic } from '../sound/useSound';
import { withColors, fmt } from '../ui/look';
import { useAuth } from '../auth/AuthContext';
import { profileFromEntry } from '../xp/xp';
import { buyStreakFreeze } from '../api/coins';
import BuyFreeze from '../coins/BuyFreeze';

/** The server calls the daily screen makes. Tests pass fakes. */
export const dailyApi = {
  load: () => fetchDaily(),
  answer: (tileIds) => answerDaily(tileIds),
  buyFreeze: (price) => buyStreakFreeze(price),
};

/**
 * Today's puzzle: 3 tries, checked on the server. Once the day is over it
 * shows the answer, the stars, the streak and the emoji grid to share.
 */
export default function DailyScreen({ api = dailyApi }) {
  const [state, setState] = useState({ status: 'loading', day: null, error: null, loads: 0 });

  const load = useCallback(async () => {
    setState((s) => ({ status: 'loading', day: null, error: null, loads: s.loads }));
    try {
      const day = await api.load();
      setState((s) => ({ status: 'ready', day, error: null, loads: s.loads + 1 }));
    } catch (err) {
      setState((s) => ({ status: 'error', day: null, error: err?.message || 'Could not load the daily puzzle.', loads: s.loads }));
    }
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  if (state.status === 'ready') return <DailyDay key={`${state.day.date}:${state.loads}`} initial={state.day} api={api} onReload={load} />;

  return (
    <main className="app">
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      {state.status === 'loading' ? (
        <p className="subtitle" role="status">
          Getting today&apos;s puzzle…
        </p>
      ) : (
        <section className="card" role="alert" style={{ textAlign: 'center' }}>
          <p>{state.error}</p>
          <button type="button" className="btn btn--green btn--block" onClick={load}>
            Try again
          </button>
        </section>
      )}
      <div className="grow" />
      <Link className="btn btn--block" to="/">
        Back to Home
      </Link>
    </main>
  );
}

function DailyDay({ initial, api, onReload }) {
  const [day, setDay] = useState(initial);
  const [placed, setPlaced] = useState([]);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState(null); // { kind: 'wrong' | 'error', text }
  const [guideOpen, setGuideOpen] = useState(false);
  const [justFinished, setJustFinished] = useState(false);
  const { user, setXp, updateUser } = useAuth();
  const closeGuide = useCallback(() => setGuideOpen(false), []);
  useMusic(day.me.finished ? null : 'round');

  const tiles = useMemo(() => withColors(day.round.tiles), [day.round.tiles]);
  const byId = useMemo(() => new Map(tiles.map((t) => [t.id, t])), [tiles]);

  const check = async () => {
    if (checking || placed.length === 0) return;
    if (placed.length < day.round.slots) {
      setNote({ kind: 'error', text: `Use all ${day.round.slots} tiles.` });
      return;
    }
    setChecking(true);
    setNote(null);
    try {
      const next = await api.answer(placed);
      setDay(next);
      if (next.correct) {
        sound.play('correct');
      } else {
        sound.play('wrong');
        if (!next.me.finished) {
          setNote({ kind: 'wrong', text: `Not quite. ${next.me.triesLeft} ${next.me.triesLeft === 1 ? 'try' : 'tries'} left.` });
        }
      }
      if (next.me.finished) setJustFinished(true);
      const profile = profileFromEntry(next.xp);
      if (profile) setXp(profile);
      if (next.coinsEarned > 0 && user?.coins != null) updateUser({ coins: Number(user.coins) + next.coinsEarned });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        onReload(); // finished elsewhere (another tab or device)
        return;
      }
      setNote({ kind: 'error', text: err?.message || 'Could not check your answer.' });
    } finally {
      setChecking(false);
    }
  };

  if (day.me.finished) {
    return (
      <DailyResult
        day={day}
        tiles={tiles}
        justFinished={justFinished}
        guest={!day.me.eligible}
        signedIn={Boolean(user)}
        coins={user && !user.is_guest && user.coins != null ? Number(user.coins) : null}
        buyFreeze={api.buyFreeze}
        onBought={(bought) => {
          setDay((d) => ({ ...d, streak: { ...d.streak, freezes: bought.freezes, freezesMax: bought.freezesMax } }));
          updateUser({ coins: bought.coins });
        }}
      />
    );
  }

  const bank = tiles.filter((t) => !placed.includes(t.id));
  const tryNumber = day.me.triesUsed + 1;

  return (
    <main className="app app--game">
      <Hud
        left={
          <>
            <Link to="/" className="icon-btn" aria-label="Home">
              ←
            </Link>
            <span className="pill">Daily #{day.number}</span>
          </>
        }
        center={
          <span className="pill pill--teal" aria-label={`Try ${tryNumber} of ${day.me.triesMax}`}>
            Try {tryNumber} of {day.me.triesMax}
          </span>
        }
        right={day.streak && day.streak.current > 0 ? <span className="pill">🔥 {day.streak.current}</span> : null}
      />
      <RoundMeta round={day.round} />
      <AnswerBar
        tiles={placed.map((id) => byId.get(id))}
        mode={day.round.mode}
        slots={day.round.slots}
        onRemove={(tileId) => setPlaced((p) => p.filter((id) => id !== tileId))}
        disabled={checking}
        wrong={note?.kind === 'wrong'}
      />
      {note && (
        <p className={`banner ${note.kind === 'wrong' ? 'banner--wrong' : 'banner--wait'}`} role="status">
          {note.text}
        </p>
      )}
      <RulesStrip round={day.round} />
      <TileBank
        tiles={bank}
        placedIds={placed}
        onPlace={(tileId) => {
          setNote(null);
          setPlaced((p) => [...p, tileId]);
        }}
        disabled={checking}
      />
      <Controls
        onCheck={check}
        onClear={() => setPlaced([])}
        onGuide={() => setGuideOpen(true)}
        canCheck={!checking && placed.length > 0}
        checking={checking}
        disabled={checking}
      />
      <GuideModal open={guideOpen} onClose={closeGuide} />
    </main>
  );
}

function DailyResult({ day, tiles, justFinished, guest, signedIn, coins, buyFreeze, onBought }) {
  const text = shareText(day);
  const fanfare = useRef(false);

  useEffect(() => {
    if (justFinished && day.me.solved && !fanfare.current) {
      fanfare.current = true;
      const id = setTimeout(() => sound.play('fanfare'), 500);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [justFinished, day.me.solved]);

  return (
    <main className="app">
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      {justFinished && !day.me.solved && day.result && (
        <NearMiss tiles={solutionTiles(tiles, day.result.answer?.tileIds)} mode={day.round.mode} title="The answer was" />
      )}
      <section className="daily-result" aria-label="Today's result">
        <p className="label">Daily #{day.number}</p>
        <h2 className="title">
          {day.me.solved ? `Solved in ${day.me.triesUsed}/${day.me.triesMax}!` : 'Out of tries'}
        </h2>
        {day.streak && (
          <p className="daily-streak" aria-label={`${day.streak.current}-day streak`}>
            <span aria-hidden="true">🔥</span> <b>{day.streak.current}</b>-day streak
            <small>
              Best {day.streak.best} · {freezeText(day.streak.freezes)}
            </small>
          </p>
        )}
        {day.coinsEarned > 0 && (
          <p className="daily-coins" role="status">
            <span aria-hidden="true">🪙 </span>+{fmt(day.coinsEarned)} coins for your {day.streak?.current}-day streak!
          </p>
        )}
        {day.streak?.nextMilestone && (
          <p className="daily-milestone">
            A {day.streak.nextMilestone.days}-day streak pays <span aria-hidden="true">🪙</span>
            {fmt(day.streak.nextMilestone.coins)}
            <span className="sr-only"> coins</span>
          </p>
        )}
        {day.streak && <BuyFreeze streak={day.streak} coins={coins} buy={buyFreeze} onBought={onBought} />}
        <pre className="daily-grid" aria-label="Your tries">
          {day.result?.grid.join('\n')}
        </pre>
      </section>

      <SharePanel text={text} kind="daily" />

      <AnswerReveal answer={day.result?.answer} round={day.round} report={{ mode: 'daily', date: day.date }} />
      {day.xp ? (
        <XpCard entry={day.xp} from="/daily" />
      ) : (
        day.me.eligible &&
        day.me.xpEarned > 0 && (
          <p className="subtitle">
            +{fmt(day.me.xpEarned)} <span aria-hidden="true">⭐</span> stars today
          </p>
        )
      )}
      {guest && (
        <section className="card account-prompt" aria-label="Sign up">
          <p>{day.me.message ?? 'Sign up to keep your streak and earn stars'}</p>
          <Link className="btn btn--green btn--small" to="/signup" state={{ from: '/daily' }}>
            Sign up
          </Link>
          {!signedIn && (
            <Link className="link-btn" to="/login" state={{ from: '/daily' }}>
              Log in
            </Link>
          )}
        </section>
      )}
      <p className="subtitle">New puzzle at midnight ({resetIn(day.resetsAt)})</p>
      <div className="grow" />
      <Link className="btn btn--block" to="/">
        Back to Home
      </Link>
    </main>
  );
}

function freezeText(n) {
  if (n <= 0) return 'no freeze left';
  return `🧊 ${n} ${n === 1 ? 'freeze' : 'freezes'} ready`;
}

/** "in 5 h 12 min" until the next puzzle. */
function resetIn(resetsAt) {
  if (!resetsAt) return 'Lagos time';
  const mins = Math.max(0, Math.round((resetsAt - Date.now()) / 60000));
  const h = Math.floor(mins / 60);
  return h > 0 ? `in ${h} h ${mins % 60} min` : `in ${mins} min`;
}
