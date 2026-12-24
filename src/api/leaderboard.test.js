import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchLeaderboard, fetchXpLeaderboard, saveMyState } from './leaderboard';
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
    const entry = { rank: 1, id: 7, name: 'Ann', totalPoints: 900, matchesPlayed: 4, wins: 3, bestScore: 410, next: null };
    expect(result).toEqual({ entries: [entry], me: entry });
  });

  it('handles an empty board and an unranked player', async () => {
    vi.stubGlobal('fetch', jsonResponse(200, { data: [], me: null }));
    await expect(fetchLeaderboard()).resolves.toEqual({ entries: [], me: null });
  });
});

describe('stars boards', () => {
  it('asks for one state or for friends, and maps the gap to the player above', async () => {
    const fetchMock = jsonResponse(200, {
      data: {
        period: 'today', scope: 'state', state: 'lagos', resets_at: '2026-12-24T00:00:00+01:00',
        entries: [{ rank: 1, user_id: 2, name: 'Bo', xp: 90, level: 2, rank_title: 'JJC' }],
        me: { rank: 2, user_id: 1, name: 'Ann', xp: 40, level: 1, rank_title: 'JJC', in_scope: true, next: { user_id: 2, name: 'Bo', xp: 90, gap: 51 } },
      },
    });
    vi.stubGlobal('fetch', fetchMock);

    const board = await fetchXpLeaderboard('today', { state: 'lagos' });
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.test/api/leaderboards/today?state=lagos');
    expect(board.scope).toBe('state');
    expect(board.me).toMatchObject({ rank: 2, inScope: true, next: { id: 2, name: 'Bo', score: 90, gap: 51 } });

    await fetchXpLeaderboard('weekly', { friends: true });
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.test/api/leaderboards/weekly?scope=friends');
  });

  it('saves the home state', async () => {
    const fetchMock = jsonResponse(200, { id: 1, state: 'fct' });
    vi.stubGlobal('fetch', fetchMock);

    await expect(saveMyState('fct')).resolves.toMatchObject({ state: 'fct' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.test/api/user');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({ state: 'fct' });
  });
});
