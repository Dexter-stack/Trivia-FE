import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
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
import NearMiss, { solutionTiles } from '../game/NearMiss';
import XpCard from '../xp/XpCard';
import { useGame } from '../game/useGame';
import { createSoloCheck } from '../game/serverCheck';
import { getSoloHint, giveUpSolo, markSoloShown, startSolo } from '../api/solo';
import { fetchCategories } from '../api/categories';
import CategoryPicker from '../categories/CategoryPicker';
import { useCategories } from '../categories/useCategories';
import { useAnswerSounds, useMusic, useSoundCue } from '../sound/useSound';
import { withColors } from '../ui/look';
import { POINTS_PER_ROUND } from '../game/scoring';
import ChallengeButton from '../challenge/ChallengeButton';
import { createChallenge } from '../api/challenges';
import { getToken } from '../api/token';
import { buyLifeline, fetchCoins } from '../api/coins';
import Lifelines from '../coins/Lifelines';
import { useWallet } from '../coins/useWallet';

/** The server calls single-player makes. Tests pass fakes. */
export const soloApi = {
  categories: fetchCategories,
  start: (choice) => startSolo(choice),
  check: (gameId) => createSoloCheck(gameId),
  hint: (gameId, number) => getSoloHint(gameId, number),
  giveUp: (gameId, number) => giveUpSolo(gameId, number),
  // When each puzzle appears, so a challenge from this game can time it.
  shown: (gameId, number) => markSoloShown(gameId, number),
  challenge: (source) => createChallenge(source),
  // Coins (accounts only): the balance and prices, and buying a lifeline.
  wallet: () => fetchCoins(),
  lifeline: (gameId, number, lifeline, price) => buyLifeline(gameId, number, lifeline, price),
};

/**
 * Single-player: pick a category (or Mix), then the server deals the
 * puzzles and checks every answer, so the app never holds a solution.
 * Signed-out players can play; only accounts earn XP. "Play Again" asks
 * the server for a new game in the same category.
 */
export default function SoloGame({ api = soloApi }) {
  const [load, setLoad] = useState({ status: 'picking', game: null, error: null });
  const [category, setCategory] = useState(null);
  const starting = useRef(false);
  const categories = useCategories(api.categories);
  // From the leaderboard's "Challenge a friend": a link is made after a game.
  const challenging = Boolean(useLocation().state?.challenge);

  const start = useCallback(async () => {
    if (starting.current) return; // one request at a time
    starting.current = true;
    setLoad({ status: 'loading', game: null, error: null });
    try {
      setLoad({ status: 'ready', game: await api.start({ category }), error: null });
    } catch (err) {
      const message = err?.errors?.category?.[0] ?? err?.message ?? 'Could not start a game.';
      setLoad({ status: 'error', game: null, error: message });
    } finally {
      starting.current = false;
    }
  }, [api, category]);

  const pickAgain = useCallback(() => setLoad({ status: 'picking', game: null, error: null }), []);

  if (load.status === 'ready') {
    return <SoloPlay key={load.game.id} game={load.game} api={api} onRestart={start} onPickCategory={pickAgain} />;
  }

  return (
    <main className="app">
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      {load.status === 'picking' && (
        <section className="panel" aria-label="Pick a category" style={{ padding: 16 }}>
          <h2 className="title" style={{ fontSize: '1.4rem', textAlign: 'left' }}>
            Practise solo
          </h2>
          {challenging && (
            <p className="subtitle" role="status" style={{ textAlign: 'left' }}>
              Finish a game, then send your challenge link.
            </p>
          )}
          <CategoryPicker value={category} onChange={setCategory} data={categories.data} status={categories.status} name="solo-category" />
          <button type="button" className="btn btn--green btn--big btn--block" onClick={start}>
            Start
          </button>
        </section>
      )}
      {load.status === 'loading' && (
        <p className="subtitle" role="status">
          Getting your puzzles…
        </p>
      )}
      {load.status === 'error' && (
        <section className="card" role="alert" style={{ textAlign: 'center' }}>
          <p>Could not start a game: {load.error}</p>
          <button type="button" className="btn btn--green btn--block" onClick={start}>
            Try again
          </button>
          <button type="button" className="link-btn" onClick={pickAgain}>
            Pick another category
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

function SoloPlay({ game, api, onRestart, onPickCategory }) {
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
  const wallet = useWallet(api.wallet);
  const buy = useCallback(
    (lifeline, price) => api.lifeline(game.id, Number(round.id), lifeline, price),
    [api, game.id, round.id],
  );

  // Tell the server each puzzle is on screen (for timing a challenge made
  // from this game). Fire and forget: a failure never stops the game.
  const shown = api.shown;
  const finishedNow = state.status === 'finished';
  useEffect(() => {
    if (finishedNow || !shown) return;
    Promise.resolve()
      .then(() => shown(game.id, Number(round.id)))
      .catch(() => {});
  }, [shown, game.id, round.id, finishedNow]);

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
        <GameOver score={state.score} maxScore={game.maxScore} onRestart={onRestart} onPickCategory={onPickCategory}>
          {/* Signed out: the challenge needs a name. */}
          <ChallengeButton
            source={{ soloGameId: game.id }}
            askName={!getToken()}
            create={api.challenge}
            gameSolved={Math.round(state.score / POINTS_PER_ROUND)}
          />
        </GameOver>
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
        pinnedId={state.pinned}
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
      {state.status === 'revealed' && (
        <NearMiss
          key={round.id}
          tiles={solutionTiles(tiles, state.reveal?.tileIds)}
          mode={round.mode}
          title="The answer was"
        />
      )}
      {roundOver && <AnswerReveal answer={state.reveal} round={round} report={{ mode: 'solo', gameId: game.id, number: Number(round.id) }} />}
      {state.status === 'correct' && <XpCard entry={state.xp} from="/solo" />}
      {!roundOver && (
        <>
          <RulesStrip round={round} />
          <TileBank
            tiles={bankTiles}
            placedIds={state.answer}
            onPlace={play.place}
            disabled={locked}
            eliminatedIds={state.eliminated}
          />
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
          <Lifelines
            key={round.id}
            wallet={wallet}
            round={round}
            pinned={state.pinned}
            eliminated={state.eliminated}
            disabled={locked}
            buy={buy}
            onFirstTile={play.pinFirstTile}
            onEliminated={play.eliminate}
          />
        </>
      )}

      <GuideModal open={guideOpen} onClose={closeGuide} />
    </main>
  );
}
