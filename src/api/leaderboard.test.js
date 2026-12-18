import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchLeaderboard } from './leaderboard';
import { setToken } from './token';
import { jsonResponse } from '../test/fakeFetch';

beforeEach(() => {
  vi.stubEnv('VITE_API_URL', 'https://api.test');
  setToken('tok');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  setToken(null);
});

const row = { rank: 1, user_id: 7, name: 'Ann', total_points: 900, matches_played: 4, wins: 3, best_score: 410 };

describe('fetchLeaderboard', () => {
  it('requests the top N with the token and maps entries and me', async () => {
    const fetchMock = jsonResponse(200, { data: [row], me: row });
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchLeaderboard(20);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.test/api/leaderboard?limit=20');
    expect(init.headers.Authorization).toBe('Bearer tok');
    const entry = { rank: 1, id: 7, name: 'Ann', totalPoints: 900, matchesPlayed: 4, wins: 3, bestScore: 410 };
    expect(result).toEqual({ entries: [entry], me: entry });
  });

  it('handles an empty board and an unranked player', async () => {
    vi.stubGlobal('fetch', jsonResponse(200, { data: [], me: null }));
    await expect(fetchLeaderboard()).resolves.toEqual({ entries: [], me: null });
  });
});
