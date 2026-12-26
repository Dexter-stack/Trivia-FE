// Small formatters for the admin pages.

/** 0.1667 -> "17%"; null -> "–". */
export const pct = (rate) => (rate == null ? '–' : `${Math.round(rate * 100)}%`);

/** 12_400 -> "12.4s", 75_000 -> "1m 15s"; null -> "–". */
export function secs(ms) {
  if (ms == null) return '–';
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}

/** An ISO time as "26 Dec, 14:05" in the viewer's time zone. */
export function when(iso) {
  if (!iso) return '–';
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

/** "2026-12-27" -> "Sun 27 Dec". */
export function day(date) {
  const d = new Date(`${date}T12:00:00`);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

export const MODE_LABELS = { room: 'Rooms', solo: 'Solo', daily: 'Daily', challenge: 'Challenges', competition: 'Competitions', sponsored: 'Sponsored' };
export const REASON_LABELS = {
  wrong_answer: 'Wrong answer',
  confusing: 'Confusing',
  typo: 'Typo',
  offensive: 'Offensive',
  other: 'Other',
};
