import { useEffect, useState } from 'react';
import { countdown } from '../competition/competitionFormat';
import { localTime } from './sponsoredFormat';

/** Ticks once a second: the server's "now", from the offset measured when the data arrived. */
export function useServerNow(offset = 0) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(timer);
  }, [offset]);
  return now;
}

/** What players are told about when a live game starts. */
export function liveStartText({ startsAt, startMissed }, now) {
  if (startsAt != null && !startMissed && startsAt > now) return `The game starts at ${localTime(startsAt)} (your time).`;
  if (startsAt != null) return 'Starting any moment: waiting for the host.';
  return 'The game starts when the host starts it. Stay on this page.';
}

/**
 * A live game's start: "The game starts at Sat 26 Dec, 6:30 pm (your time)"
 * with a countdown, or "starts when the host starts it" when no time is
 * set, or "waiting for the host" once the time has passed.
 */
export default function LiveStart({ game, dark = false }) {
  const now = useServerNow(game.clockOffset ?? 0);
  const counting = game.startsAt != null && !game.startMissed && game.startsAt > now;
  return (
    <div className={`live-start${dark ? ' live-start--dark' : ''}`} role="status">
      <p className="live-start__text">{liveStartText(game, now)}</p>
      {counting && (
        <p className="live-start__clock" role="timer" aria-label={`Starts in ${countdown(game.startsAt - now)}`}>
          <small>Starts in</small>
          <b>{countdown(game.startsAt - now)}</b>
        </p>
      )}
    </div>
  );
}
