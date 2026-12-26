import { useCallback, useMemo, useState } from 'react';
import Hud from '../components/Hud';
import RoundMeta from '../components/RoundMeta';
import AnswerBar from '../components/AnswerBar';
import RulesStrip from '../components/RulesStrip';
import TileBank from '../components/TileBank';
import Controls from '../components/Controls';
import ResultBanner from '../components/ResultBanner';
import GuideModal from '../components/GuideModal';
import Countdown, { TimeBar } from './Countdown';
import { BossBanner, FeverBadge, FeverTimer } from './Fever';
import { useGame } from '../game/useGame';
import { createServerCheck } from '../game/serverCheck';
import { withColors } from '../ui/look';
import { useAnswerSounds } from '../sound/useSound';

/**
 * One synced race round. Mount with key={round.number} so each round starts
 * fresh. Correctness and points come only from the server.
 * solvedEarlier: { points } when the state snapshot says this player already solved it (after a reload).
 */
export default function RaceRound({
  round,
  roomCode,
  roundsTotal,
  solvedCount,
  score,
  onScore,
  onLeave,
  solvedEarlier = null,
  strip = null, // a sponsored game's "Sponsored by" line, under the timer
  fever = null, // this player's fast-solve run coming into the round
}) {
  const check = useMemo(() => {
    const serverCheck = createServerCheck(roomCode);
    return async (roundId, tileIds) => {
      const result = await serverCheck(roundId, tileIds);
      if (typeof result.score === 'number') onScore(result.score);
      return result;
    };
  }, [roomCode, onScore]);

  const rounds = useMemo(() => [round], [round]);
  const game = useGame(rounds, check);
  const { state } = game;
  const [timeUp, setTimeUp] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const closeGuide = useCallback(() => setGuideOpen(false), []);
  const markTimeUp = useCallback(() => setTimeUp(true), []);
  useAnswerSounds(state.status);

  const tiles = useMemo(() => withColors(round.tiles), [round.tiles]);
  const tileById = (id) => tiles.find((t) => t.id === id);
  const locked = Boolean(solvedEarlier) || timeUp || ['checking', 'correct'].includes(state.status);

  return (
    <>
      <Hud
        score={score}
        left={
          <>
            <button type="button" className="icon-btn" onClick={onLeave} aria-label="Leave">
              ✕
            </button>
            <span className="pill">
              Round {round.number}
              {roundsTotal ? ` of ${roundsTotal}` : ''}
            </span>
          </>
        }
        center={
          <FeverTimer fever={fever}>
            <Countdown
              round={round}
              onTimeUp={timeUp ? undefined : markTimeUp}
              timeUpSound={!solvedEarlier && state.status !== 'correct'}
            />
          </FeverTimer>
        }
      />
      <TimeBar round={round} />
      {strip}
      <BossBanner round={round} />
      <div className="chips-row chips-row--fever">
        <FeverBadge fever={fever} />
      </div>
      <RoundMeta round={round} />

      <AnswerBar
        tiles={state.answer.map(tileById)}
        mode={round.mode}
        onRemove={game.remove}
        disabled={locked}
        wrong={state.status === 'wrong'}
      />

      {solvedEarlier ? (
        <div className="banner banner--correct" role="status">
          <div>
            <p className="banner__title">
              <span>You already solved this round ✓</span>
              {solvedEarlier.points > 0 && <span> +{solvedEarlier.points}</span>}
            </p>
            <p className="banner__note">Waiting for the round to end…</p>
          </div>
        </div>
      ) : timeUp && state.status !== 'correct' ? (
        <div className="banner banner--wait" role="status">
          <div>
            <p className="banner__title">Time&apos;s up!</p>
            <p className="banner__note">Waiting for the next round…</p>
          </div>
        </div>
      ) : (
        <ResultBanner
          status={state.status}
          points={state.lastPoints}
          alreadySolved={state.alreadySolved}
          error={state.error}
          waitingText="Waiting for the round to end…"
        />
      )}

      <RulesStrip round={round} />
      <TileBank tiles={state.bank.map(tileById)} placedIds={state.answer} onPlace={game.place} disabled={locked} />
      <p className="solved-count">
        {solvedCount === 0
          ? 'No one has solved it yet'
          : solvedCount === 1
            ? '1 player has solved it'
            : `${solvedCount} players have solved it`}
      </p>

      <Controls
        onCheck={game.submit}
        onClear={game.clear}
        onGuide={() => setGuideOpen(true)}
        canCheck={!locked && state.answer.length > 0}
        checking={state.status === 'checking'}
        disabled={locked}
      />
      <GuideModal open={guideOpen} onClose={closeGuide} />
    </>
  );
}
