import '@testing-library/jest-dom/vitest';
import { beforeEach, vi } from 'vitest';

// No test should see storage left behind by another.
// (The edge function tests in api/ run without a browser.)
const browser = typeof window !== 'undefined';
beforeEach(() => browser && localStorage.clear());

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
beforeEach(() => browser && setReducedMotion(true));

// Home's daily card loads GET /api/daily: keep tests off the network (the card
// then stays hidden). The daily screen and card tests pass their own loaders.
vi.mock('../api/daily', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchDaily: vi.fn(() => Promise.reject(new Error('No network in tests'))),
}));

// Home's coin card loads GET /api/coins: off the network too (the card stays
// hidden). The coin tests pass their own loaders.
vi.mock('../api/coins', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchCoins: vi.fn(() => Promise.reject(new Error('No network in tests'))),
}));

// Home's competition line and the level sheet's badges: off the network too.
vi.mock('../competition/CompetitionLine', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, fetchCompetitionLine: vi.fn(() => Promise.reject(new Error('No network in tests'))) };
});

// Home's sponsored game card: off the network too.
vi.mock('../sponsored/SponsoredLine', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, fetchSponsoredLine: vi.fn(() => Promise.reject(new Error('No network in tests'))) };
});

// Home's weekly rank card loads GET /api/leaderboards/weekly: off the network
// too (the card stays hidden). Its own tests pass a loader.
vi.mock('../home/WeeklyRankCard', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, fetchWeeklyRank: vi.fn(() => Promise.reject(new Error('No network in tests'))) };
});

// Online unless a test goes offline (navigator.onLine plus the window event).
export function setOnline(online) {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => online });
  window.dispatchEvent(new Event(online ? 'online' : 'offline'));
}
beforeEach(() => browser && setOnline(true));
