// Small helpers for the competition screens (no React).

const LAGOS = 'Africa/Lagos';

/** "Sat 10 Jan, 6:00 pm" in Nigeria time, whatever the device's zone (admin screens). */
export function lagosTime(ms) {
  if (!Number.isFinite(ms)) return '';
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: LAGOS,
  }).format(ms);
}

/** "Sat 10 Jan, 6:00 pm" in the player's own time zone (what players see). */
export function localTime(ms, timeZone = undefined) {
  if (!Number.isFinite(ms)) return '';
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    ...(timeZone ? { timeZone } : {}),
  }).format(ms);
}

/** "3 winners", "1 winner" */
export const winnersText = (n) => (n ? `${n} ${n === 1 ? 'winner' : 'winners'}` : null);

/** "2d 4h", "3h 05m", "4:09": a countdown, coarser the further away. */
export function countdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

export const STATUS_LABELS = {
  scheduled: 'Upcoming',
  live: 'Live',
  ended: 'Ended',
  cancelled: 'Cancelled',
  draft: 'Draft',
};

export const TYPE_LABELS = {
  state: 'States',
  university: 'Universities',
  faculty: 'Faculties',
  department: 'Departments',
  custom: 'Teams',
};

export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** "needs 3 more players" */
export const needsText = (n) => `needs ${plural(n, 'more player', 'more players')}`;

/** The WhatsApp/Copy text after playing. */
export function competitionShareText({ name, group, points, rank, url }) {
  const standing = rank ? ` We're #${rank}.` : '';
  return `🏆 ${name}: I scored ${points} points for ${group}.${standing} Play for us: ${url}`;
}
