import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { fetchDaily } from '../api/daily';
import { shareResult, shareText } from './share';

/**
 * Today's puzzle for Home, loaded once (and again when `key` changes, e.g.
 * when the next puzzle comes out). null until it loads, and if it can't.
 */
export function useDaily(load = fetchDaily, key = 0) {
  const [day, setDay] = useState(null);

  useEffect(() => {
    let live = true;
    load().then(
      (d) => live && setDay(d),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [load, key]);

  return day;
}

/** "5h 12m", "42m", "under a minute": time until the next puzzle. */
export function untilNext(ms) {
  const minutes = Math.ceil(ms / 60000);
  if (minutes <= 1) return 'under a minute';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** The clock, ticking every `every` ms while `on`. */
function useNow(on, every = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [on, every]);
  return now;
}

/**
 * Home: today's puzzle. Not done yet: a card that stands out, with a big
 * "Play today's puzzle". Done: a countdown to the next puzzle, "See result"
 * and "Share". Pass `day` (Home loads it once), or `load` to fetch it here.
 * `onNextPuzzle` runs once the countdown reaches zero. Hidden until it
 * loads, and if it can't.
 */
export default function DailyCard({ day: given, load = fetchDaily, onNextPuzzle, share = shareResult }) {
  const fetched = useDaily(given === undefined ? load : NEVER);
  const day = given === undefined ? fetched : given;
  const done = Boolean(day?.me.finished);
  const resetsAt = day?.resetsAt ?? null;
  const now = useNow(done && resetsAt != null);
  const left = resetsAt != null ? resetsAt - now : null;
  const due = done && left != null && left <= 0;

  useEffect(() => {
    if (due) onNextPuzzle?.();
  }, [due, onNextPuzzle]);

  if (!day) return null;

  if (done) {
    return (
      <section className="card daily-card daily-card--done" aria-label="Today's puzzle">
        <div className="daily-card__text">
          <p className="daily-card__line">
            <span aria-hidden="true">✓ </span>Daily #{day.number} done
          </p>
          {left != null && (
            <p className="daily-card__next" role="timer" aria-live="off">
              {due ? 'The next puzzle is ready' : `Next puzzle in ${untilNext(left)}`}
            </p>
          )}
        </div>
        <div className="daily-card__actions">
          <Link className="btn btn--small btn--panel" to="/daily">
            See result
          </Link>
          <button type="button" className="btn btn--small btn--green" onClick={() => share(shareText(day))}>
            Share
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="card daily-card daily-card--main" aria-label="Today's puzzle">
      <div>
        <p className="daily-card__title">
          <span aria-hidden="true">📅 </span>Daily puzzle #{day.number}
        </p>
        <p className="daily-card__sub">One puzzle a day · 3 tries</p>
      </div>
      <Link className="btn btn--yellow btn--big btn--block" to="/daily">
        {day.me.triesUsed > 0 ? 'Keep going' : "Play today's puzzle"}
      </Link>
    </section>
  );
}

// A loader that never settles, for when the day is passed in.
const NEVER = () => new Promise(() => {});
