import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { fetchDaily } from '../api/daily';

/** Today's puzzle for Home, loaded once (Home also reads the streak from it). null until it loads, and if it can't. */
export function useDaily(load = fetchDaily) {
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
  }, [load]);

  return day;
}

/**
 * Home: today's puzzle. Not done yet: the main card with a big Play button.
 * Done: one slim line with "See result". Pass `day` (Home loads it once),
 * or `load` to fetch it here. Hidden until it loads, and if it can't.
 */
export default function DailyCard({ day: given, load = fetchDaily }) {
  const fetched = useDaily(given === undefined ? load : NEVER);
  const day = given === undefined ? fetched : given;

  if (!day) return null;
  const streak = day.streak?.current ?? 0;
  const done = day.me.finished;

  if (done) {
    return (
      <section className="card daily-card daily-card--done" aria-label="Today's puzzle">
        <p className="daily-card__line">
          <span aria-hidden="true">✓ </span>Daily #{day.number} done
          {streak > 0 && <span className="daily-card__streak"> · 🔥 {streak}</span>}
        </p>
        <Link className="btn btn--small btn--panel" to="/daily">
          See result
        </Link>
      </section>
    );
  }

  return (
    <section className="card daily-card daily-card--main" aria-label="Today's puzzle">
      <div>
        <p className="daily-card__title">
          <span aria-hidden="true">📅 </span>Daily puzzle #{day.number}
        </p>
        <p className="daily-card__sub">
          {streak > 0 ? `🔥 ${streak}-day streak: keep it going` : 'One puzzle a day, 3 tries. Start a streak today'}
        </p>
      </div>
      <Link className="btn btn--yellow btn--big btn--block" to="/daily">
        {day.me.triesUsed > 0 ? 'Keep going' : 'Play'}
      </Link>
    </section>
  );
}

// A loader that never settles, for when the day is passed in.
const NEVER = () => new Promise(() => {});
