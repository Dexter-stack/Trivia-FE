import AnswerReveal from './AnswerReveal';
import XpCard from '../xp/XpCard';
import ScoreReveal from './ScoreReveal';
import { standings } from './roomReducer';
import { ordinal } from '../ui/look';
import { useCountdown } from './useCountdown';

/** Between rounds: who solved it, points gained this round, and when the next one starts. */
export default function RoundResults({
  intermission,
  players,
  meId,
  clockOffset = 0,
  answer = null,
  round = null,
  xp = null, // this player's XP entry for the round
  xpFrom = null, // guests: where sign-up comes back to
  code = null, // the room, for "Report puzzle"
}) {
  const left = useCountdown(intermission?.nextRoundAt ?? 0, clockOffset);
  const seconds = Math.ceil(left / 1000);

  if (!intermission) {
    return (
      <>
        <p className="brand">[ REBUS PUZZLE GAME ]</p>
        <section className="get-ready" role="status" aria-label="Get ready">
          <h2 className="title">Get ready!</h2>
          <p className="subtitle">The first round is coming…</p>
        </section>
      </>
    );
  }

  const gained = new Map(intermission.results.map((r) => [r.userId, r]));
  const solved = intermission.results.filter((r) => r.correct);
  // More points = answered sooner: the speed bonus shrinks with time.
  const fastest = solved.reduce((best, r) => (!best || r.points > best.points ? r : best), null);
  const fastestName = fastest && players.find((p) => p.id === fastest.userId)?.name;
  // A player's own verdict for the round (the admin host has none).
  const meRanked = standings(players).find((p) => p.id === meId);
  const mine = meRanked && { ...meRanked, correct: Boolean(gained.get(meId)?.correct), points: gained.get(meId)?.points ?? 0 };

  return (
    <>
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      <section role="status" aria-label="Round over">
        <h2 className="title">Round {intermission.round} results</h2>
      </section>
      <div className="chips-row">
        <span className="pill pill--green">
          {solved.length} of {players.length} solved
        </span>
        {fastestName && <span className="pill">Fastest: {fastestName}</span>}
      </div>

      {mine && (
        <div className={`verdict ${mine.correct ? 'verdict--right' : 'verdict--wrong'}`}>
          <p className="verdict__title">{mine.correct ? `You got it! +${mine.points}` : 'Missed this one'}</p>
          <p className="verdict__rank">You&apos;re in {ordinal(mine.rank)} place</p>
        </div>
      )}

      <XpCard entry={xp} scope="round" from={xpFrom} />

      <AnswerReveal answer={answer} round={round} report={code && round ? { mode: 'room', code, number: round.number } : null} />

      <ScoreReveal players={players} meId={meId} gained={gained} />

      <div className="grow" />
      <p className="next-pill">
        {intermission.isLastRound ? 'Final results in' : 'Next round starts in'}
        <b>{intermission.nextRoundAt && seconds > 0 ? seconds : '…'}</b>
      </p>
    </>
  );
}
