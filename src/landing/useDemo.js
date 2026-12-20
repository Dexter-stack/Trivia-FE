import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../ui/motion';

/**
 * Tracks whether an element is on screen. `seen` stays true once it has been.
 * Without IntersectionObserver (old browsers, tests) everything counts as on screen.
 */
export function useInView({ threshold = 0.3 } = {}) {
  const ref = useRef(null);
  const [state, setState] = useState({ inView: false, seen: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setState({ inView: true, seen: true });
      return undefined;
    }
    const io = new IntersectionObserver(
      ([entry]) => setState((s) => ({ inView: entry.isIntersecting, seen: s.seen || entry.isIntersecting })),
      { threshold },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);

  return { ref, ...state };
}

/**
 * Steps through a looping animation: `durations[i]` is how long frame i stays up (ms).
 * It runs only while `active` (on screen), and pauses where it is otherwise.
 * With reduced motion it never ticks and shows the last frame, the finished picture.
 * `loop` counts completed cycles, for keys that replay entrance animations.
 */
export function useTimeline(durations, active) {
  const reduced = prefersReducedMotion();
  const last = durations.length - 1;
  const [state, setState] = useState({ frame: 0, loop: 0 });

  useEffect(() => {
    if (reduced || !active) return undefined;
    const timer = setTimeout(
      () => setState((s) => (s.frame >= last ? { frame: 0, loop: s.loop + 1 } : { frame: s.frame + 1, loop: s.loop })),
      durations[state.frame],
    );
    return () => clearTimeout(timer);
  }, [state, active, reduced, durations, last]);

  return reduced ? { frame: last, loop: 0, still: true } : { ...state, still: false };
}

/** A looping demo that plays while its element is on screen. */
export function useDemo(durations) {
  const view = useInView();
  const timeline = useTimeline(durations, view.inView);
  return { ref: view.ref, playing: view.inView && !timeline.still, ...timeline };
}
