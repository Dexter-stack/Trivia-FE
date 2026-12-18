// Small presentation helpers shared by the game screens.

const hash = (value) => [...String(value)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Stable avatar colour per player. */
export const avatarClass = (id) => `avatar--a${hash(id) % 6}`;
export const initial = (name) => (name?.trim()?.[0] ?? '?').toUpperCase();

/** Gives each tile a bottom-edge colour by its position in the round, cycling pink, teal, blue, yellow. */
export const withColors = (tiles) => tiles.map((t, i) => ({ ...t, color: i % 4 }));

export const fmt = (n) => Number(n || 0).toLocaleString('en-US');

export function ordinal(n) {
  const v = n % 100;
  const suffix = ['th', 'st', 'nd', 'rd'][(v - 20) % 10] || ['th', 'st', 'nd', 'rd'][v] || 'th';
  return `${n}${suffix}`;
}
