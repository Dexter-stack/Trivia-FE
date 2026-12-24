import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { fetchDaily } from '../api/daily';

/**
 * Home: today's puzzle and the streak. Hidden until it loads, and if it
 * can't (the rest of Home works without it).
 */
export default function DailyCard({ load = fetchDaily }) {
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

  if (!day) return null;
  const streak = day.streak?.current ?? 0;
  const done = day.me.finished;

  return (
    <section className="card daily-card" aria-label="Today's puzzle">
      <div>
        <p className="daily-card__title">
          <span aria-hidden="true">📅 </span>Daily #{day.number}
        </p>
        <p className="daily-card__sub">
          {streak > 0 ? `🔥 ${streak}-day streak` : 'Start a streak today'}
          {done && ' · done for today ✓'}
        </p>
      </div>
      <Link className={`btn btn--small ${done ? 'btn--panel' : 'btn--yellow'}`} to="/daily">
        {done ? 'See result' : day.me.triesUsed > 0 ? 'Keep going' : 'Play'}
      </Link>
    </section>
  );
}
