import { useEffect } from 'react';
import { useCountdown } from './useCountdown';

/** Yellow seconds badge in the HUD, following the server deadline. */
export default function Countdown({ round, onTimeUp }) {
  const left = useCountdown(round.endsAt, round.clockOffset);
  const seconds = Math.ceil(left / 1000);

  useEffect(() => {
    if (left === 0) onTimeUp?.();
  }, [left, onTimeUp]);

  return (
    <span className={`timer${seconds <= 5 ? ' timer--low' : ''}`} role="timer" aria-label={`${seconds} seconds left`}>
      {seconds}
    </span>
  );
}

/** Thin bar under the HUD showing how much of the round is left. */
export function TimeBar({ round }) {
  const left = useCountdown(round.endsAt, round.clockOffset);
  const total = Math.max(1, round.endsAt - round.startsAt);
  const pct = Math.min(100, (left / total) * 100);
  return (
    <div className={`timebar${left <= 5000 ? ' timebar--low' : ''}`} aria-hidden="true">
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}
