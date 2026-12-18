import '@testing-library/jest-dom/vitest';
import { beforeEach } from 'vitest';

// No test should see storage left behind by another.
beforeEach(() => localStorage.clear());

// Tests run with reduced motion (final screens at once) unless a test turns it off.
export function setReducedMotion(reduce) {
  window.matchMedia = (query) => ({
    matches: reduce && query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  });
}
beforeEach(() => setReducedMotion(true));
