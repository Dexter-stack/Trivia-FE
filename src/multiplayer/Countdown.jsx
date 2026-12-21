import { useEffect, useRef } from 'react';
import { useCountdown } from './useCountdown';
import { sound } from '../sound/sound';
import { useCountdownTicks } from '../sound/useSound';

/**
 * Yellow seconds badge in the HUD, following the server deadline. It ticks
 * through the last 5 seconds and sounds "time up" at 0 (unless `timeUpSound`
 * is false, e.g. for a player who already solved the round).
 */
export default function Countdown({ round, onTimeUp, timeUpSound = true }) {
  const left = useCountdown(round.endsAt, round.clockOffset);
  const seconds = Math.ceil(left / 1000);
  const wasRunning = useRef(left > 0);

  useCountdownTicks(seconds);

  useEffect(() => {
    if (left === 0) {
      // Only when it ran out on screen, not when a reload lands on a finished clock.
      if (wasRunning.current && timeUpSound) sound.play('timeUp');
      wasRunning.current = false;
      onTimeUp?.();
    } else {
      wasRunning.current = true;
    }
  }, [left, onTimeUp, timeUpSound]);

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
