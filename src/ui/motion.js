import { useEffect, useState } from 'react';

/** True when the user asked for less motion, or the environment can't tell (tests, old browsers). */
export function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Counts from `from` to `to` over `duration` ms once `active` is true (eased). */
export function useCountUp(from, to, { active = true, duration = 900 } = {}) {
  const reduced = prefersReducedMotion();
  const [value, setValue] = useState(reduced || from === to ? to : from);

  useEffect(() => {
    if (reduced || from === to) {
      setValue(to);
      return undefined;
    }
    if (!active) {
      setValue(from);
      return undefined;
    }
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      setValue(Math.round(from + (to - from) * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [from, to, active, duration, reduced]);

  return value;
}
