/**
 * Fever (server-calculated): fast solves in a row heat up the timer.
 * 1-2 fast solves: warm. A multiplier above 1 (3+ by default): fever, glowing.
 */
export function heatOf(fever) {
  if (!fever || fever.fastStreak <= 0) return 0;
  if (fever.multiplier >= 3) return 3;
  if (fever.multiplier >= 2) return 2;
  return 1;
}

/** Wraps the countdown: a glow that grows with the heat. */
export function FeverTimer({ fever, children }) {
  const heat = heatOf(fever);
  if (heat === 0) return children;
  return <span className={`fever-timer fever-timer--${heat}`}>{children}</span>;
}

/** "🔥 Fever ×2", or "⚡ 2 fast in a row" while warming up. */
export function FeverBadge({ fever }) {
  const heat = heatOf(fever);
  if (heat === 0) return null;
  if (heat === 1) {
    return (
      <span className="fever-badge fever-badge--warm">
        <span aria-hidden="true">⚡ </span>
        {fever.fastStreak} fast in a row
      </span>
    );
  }
  return (
    <span className={`fever-badge fever-badge--hot fever-badge--${heat}`} role="status">
      <span aria-hidden="true">🔥 </span>Fever ×{fever.multiplier}
    </span>
  );
}

/** Shown on boss rounds: less time, double stars. */
export function BossBanner({ round }) {
  if (!round?.isBoss) return null;
  return (
    <p className="boss-banner" role="status">
      <span aria-hidden="true">👹 </span>
      <b>Boss round</b> · double stars, less time
    </p>
  );
}
