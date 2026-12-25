// Challenge scores: puzzles solved, and on timed challenges the total answer
// time, as players read it ("2m 40s", "45s").
// Plain JS with no imports: the share-preview functions in api/ use it too.

/** ms -> "2m 40s" (whole seconds, rounded), "1m", "45s"; null for no time. */
export function formatDuration(ms) {
  if (ms == null || !Number.isFinite(Number(ms))) return null;
  const total = Math.max(0, Math.round(Number(ms) / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m === 0) return `${s}s`;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

/** "12/15 in 2m 40s", or "12/15" when there is no time (older challenges). */
export function scoreLine(solved, total, ms) {
  const time = formatDuration(ms);
  return time ? `${solved}/${total} in ${time}` : `${solved}/${total}`;
}

/**
 * > 0 when `a` beats `b`, 0 for a tie. Timed: most solved, then the lower
 * total time. Older challenges: most solved, then points.
 */
export function compareScores(timed, a, b) {
  if (a.solved !== b.solved) return a.solved - b.solved;
  if (timed) return (b.timeMs ?? Infinity) - (a.timeMs ?? Infinity) || 0;
  return a.points - b.points;
}
