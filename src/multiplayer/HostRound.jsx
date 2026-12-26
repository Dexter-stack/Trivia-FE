import { useMemo } from 'react';
import Hud from '../components/Hud';
import RoundMeta from '../components/RoundMeta';
import Tile from '../components/Tile';
import Countdown, { TimeBar } from './Countdown';
import { BossBanner } from './Fever';
import Board from './Board';
import { withColors } from '../ui/look';

const noop = () => {};

/**
 * The admin host's view of a live round: the puzzle as players see it (for a
 * projector), the countdown, who has solved it and the live scoreboard.
 * The host doesn't play, so there is no answer bar and no Check button.
 */
export default function HostRound({ round, roundsTotal, players, solvedBy, onLeave, strip = null }) {
  const tiles = useMemo(() => withColors(round.tiles), [round.tiles]);
  const solved = solvedBy.length;

  return (
    <>
      <Hud
        left={
          <>
            <button type="button" className="icon-btn" onClick={onLeave} aria-label="Back to home">
              ←
            </button>
            <span className="pill">
              Round {round.number}
              {roundsTotal ? ` of ${roundsTotal}` : ''}
            </span>
          </>
        }
        center={<Countdown round={round} />}
        right={<span className="pill pill--teal">Host</span>}
      />
      <TimeBar round={round} />
      {strip}
      <BossBanner round={round} />
      <RoundMeta round={round} />

      <section className="bank bank--show" aria-label="Puzzle tiles">
        <h2 className="label">The puzzle</h2>
        <div className="bank__tiles">
          {tiles.map((tile) => (
            <Tile key={tile.id} tile={tile} onClick={noop} disabled />
          ))}
        </div>
      </section>

      <div className="chips-row">
        <span className="pill pill--green" role="status">
          {solved} of {players.length} solved
        </span>
      </div>
      <Board players={players} solvedIds={solvedBy} />
    </>
  );
}
