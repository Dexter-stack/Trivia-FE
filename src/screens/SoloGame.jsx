import { useCallback, useMemo, useState } from 'react';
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
import { useGame } from '../game/useGame';
import { useAnswerSounds, useMusic, useSoundCue } from '../sound/useSound';
import { getRounds } from '../game/rounds';
import { checkAnswer } from '../game/checkAnswer';
import { POINTS_PER_ROUND } from '../game/scoring';
import { withColors } from '../ui/look';

const defaultRounds = getRounds();

export default function SoloGame({ rounds = defaultRounds, check = checkAnswer }) {
  const game = useGame(rounds, check);
  const { state, round } = game;
  const [guideOpen, setGuideOpen] = useState(false);
  const closeGuide = useCallback(() => setGuideOpen(false), []);

  const tiles = useMemo(() => withColors(round.tiles), [round.tiles]);
  const tileById = (id) => tiles.find((t) => t.id === id);
  const bankTiles = state.bank.map(tileById);
  const answerTiles = state.answer.map(tileById);
  const locked = ['checking', 'correct'].includes(state.status);
  const finished = state.status === 'finished';
  useAnswerSounds(state.status);
  useMusic(finished ? null : 'round');
  useSoundCue('fanfare', finished, 300);

  return (
    <main className={`app${finished ? '' : ' app--game'}`}>
      {finished ? (
        <GameOver score={state.score} maxScore={state.rounds.length * POINTS_PER_ROUND} onRestart={game.restart} />
      ) : (
        <>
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
            onRemove={game.remove}
            disabled={locked}
            wrong={state.status === 'wrong'}
          />
          <ResultBanner
            status={state.status}
            solvedAnswer={state.solvedAnswer}
            points={state.lastPoints}
            error={state.error}
            onNext={game.next}
            isLastRound={game.isLastRound}
          />
          <RulesStrip round={round} />
          <TileBank tiles={bankTiles} placedIds={state.answer} onPlace={game.place} disabled={locked} />
          {state.showHint && <HintPanel tiles={bankTiles} onClose={game.toggleHint} />}
          <Controls
            onCheck={game.submit}
            onHint={game.toggleHint}
            onClear={game.clear}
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
