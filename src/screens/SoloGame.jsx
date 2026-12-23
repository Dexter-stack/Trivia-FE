import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import Hud from '../components/Hud';
import RoundMeta from '../components/RoundMeta';
import AnswerBar from '../components/AnswerBar';
import RulesStrip from '../components/RulesStrip';
import TileBank from '../components/TileBank';
import Controls from '../components/Controls';
import HintPanel from '../components/HintPanel';
import GuideModal from '../components/GuideModal';
import ResultBanner from '../components/ResultBanner';
import GameOver from '../components/GameOver';
import AnswerReveal from '../multiplayer/AnswerReveal';
import XpCard from '../xp/XpCard';
import { useGame } from '../game/useGame';
import { createSoloCheck } from '../game/serverCheck';
import { getSoloHint, giveUpSolo, startSolo } from '../api/solo';
import { useAnswerSounds, useMusic, useSoundCue } from '../sound/useSound';
import { withColors } from '../ui/look';

/** The server calls single-player makes. Tests pass fakes. */
export const soloApi = {
  start: () => startSolo(),
  check: (gameId) => createSoloCheck(gameId),
  hint: (gameId, number) => getSoloHint(gameId, number),
  giveUp: (gameId, number) => giveUpSolo(gameId, number),
};

/**
 * Single-player: the server deals the puzzles and checks every answer, so
 * the app never holds a solution. Signed-out players can play; only
 * accounts earn XP. "Play Again" asks the server for a new game.
 */
export default function SoloGame({ api = soloApi }) {
  const [load, setLoad] = useState({ status: 'loading', game: null, error: null });
  const starting = useRef(false);

  const start = useCallback(async () => {
    if (starting.current) return; // one request at a time (and once under StrictMode)
    starting.current = true;
    setLoad({ status: 'loading', game: null, error: null });
    try {
      setLoad({ status: 'ready', game: await api.start(), error: null });
    } catch (err) {
      setLoad({ status: 'error', game: null, error: err?.message || 'Could not start a game.' });
    } finally {
      starting.current = false;
    }
  }, [api]);

  useEffect(() => {
    start();
  }, [start]);

  if (load.status === 'ready') return <SoloPlay key={load.game.id} game={load.game} api={api} onRestart={start} />;

  return (
    <main className="app">
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      {load.status === 'loading' ? (
        <p className="subtitle" role="status">
          Getting your puzzles…
        </p>
      ) : (
        <section className="card" role="alert" style={{ textAlign: 'center' }}>
          <p>Could not start a game: {load.error}</p>
          <button type="button" className="btn btn--green btn--block" onClick={start}>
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

function SoloPlay({ game, api, onRestart }) {
  const check = useMemo(() => api.check(game.id), [api, game.id]);
  const extras = useMemo(
    () => ({
      hint: (roundId) => api.hint(game.id, Number(roundId)),
      giveUp: (roundId) => api.giveUp(game.id, Number(roundId)),
    }),
    [api, game.id],
  );
  const play = useGame(game.rounds, check, extras);
  const { state, round } = play;
  const [guideOpen, setGuideOpen] = useState(false);
  const closeGuide = useCallback(() => setGuideOpen(false), []);

  const tiles = useMemo(() => withColors(round.tiles), [round.tiles]);
  const tileById = (id) => tiles.find((t) => t.id === id);
  const bankTiles = state.bank.map(tileById);
  const answerTiles = state.answer.map(tileById);
  const locked = ['checking', 'correct', 'givingUp', 'revealed'].includes(state.status);
  const roundOver = state.status === 'correct' || state.status === 'revealed';
  const finished = state.status === 'finished';
  useAnswerSounds(state.status);
  useMusic(finished ? null : 'round');
  useSoundCue('fanfare', finished, 300);

  if (finished) {
    return (
      <main className="app">
        <GameOver score={state.score} maxScore={game.maxScore} onRestart={onRestart} />
        <GuideModal open={guideOpen} onClose={closeGuide} />
      </main>
    );
  }

  return (
    <main className="app app--game">
      <Hud
        score={state.score}
        left={
          <>
            <Link to="/" className="icon-btn" aria-label="Home">
              ←
            </Link>
            <span className="pill">
              Round {state.roundIndex + 1} of {state.rounds.length}
            </span>
          </>
        }
        center={<span className="pill pill--teal">Solo</span>}
      />
      <RoundMeta round={round} />
      <AnswerBar
        tiles={answerTiles}
        mode={round.mode}
        slots={round.slots}
        onRemove={play.remove}
        disabled={locked}
        wrong={state.status === 'wrong'}
      />
      <ResultBanner
        status={state.status}
        solvedAnswer={state.solvedAnswer}
        points={state.lastPoints}
        alreadySolved={state.alreadySolved}
        error={state.error}
        onNext={play.next}
        isLastRound={play.isLastRound}
      />
      {roundOver && <AnswerReveal answer={state.reveal} round={round} />}
      {state.status === 'correct' && <XpCard entry={state.xp} from="/solo" />}
      {!roundOver && (
        <>
          <RulesStrip round={round} />
          <TileBank tiles={bankTiles} placedIds={state.answer} onPlace={play.place} disabled={locked} />
          {state.showHint && <HintPanel hint={state.hint} onClose={play.toggleHint} />}
          <Controls
            onCheck={play.submit}
            onHint={play.toggleHint}
            onGiveUp={play.giveUp}
            onClear={play.clear}
            onGuide={() => setGuideOpen(true)}
            canCheck={!locked && state.answer.length > 0}
            checking={state.status === 'checking'}
            hintOpen={state.showHint}
            disabled={locked}
          />
        </>
      )}

      <GuideModal open={guideOpen} onClose={closeGuide} />
    </main>
  );
}
