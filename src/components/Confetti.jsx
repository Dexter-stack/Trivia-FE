import { prefersReducedMotion } from '../ui/motion';

const COLORS = ['var(--yellow)', 'var(--green)', 'var(--blue)', 'var(--pink)', 'var(--teal)', 'var(--orange)'];
const PIECES = Array.from({ length: 36 }, (_, i) => ({
  left: (i * 37) % 100, // spread across the width without randomness
  color: COLORS[i % COLORS.length],
  delay: ((i * 7) % 12) / 10,
  drift: ((i * 13) % 9) - 4,
  round: i % 3 === 0,
}));

/**
 * A one-off burst of falling confetti (decoration; skipped with reduced motion).
 * `contained` keeps it inside the nearest positioned parent instead of the whole screen.
 */
export default function Confetti({ delay = 0, contained = false }) {
  if (prefersReducedMotion()) return null;
  return (
    <div
      className={`confetti${contained ? ' confetti--contained' : ''}`}
      aria-hidden="true"
      style={{ '--start': `${delay}s` }}
    >
      {PIECES.map((p, i) => (
        <span
          key={i}
          className={p.round ? 'is-round' : undefined}
          style={{ left: `${p.left}%`, background: p.color, '--d': `${p.delay}s`, '--x': `${p.drift * 10}px` }}
        />
      ))}
    </div>
  );
}
