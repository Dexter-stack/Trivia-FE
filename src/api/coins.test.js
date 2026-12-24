import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buyLifeline, buyStreakFreeze, claimDailyCoins, coinError, toWallet } from './coins';
import { ApiError } from './client';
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

const WALLET = {
  coins: 120,
  daily_login: { amount: 10, claimed_today: false },
  prices: { lifelines: { freeze: null, first_tile: 30, eliminate: 15 }, streak_freeze: 100 },
};

describe('coins api', () => {
  it('maps the wallet', () => {
    expect(toWallet({ data: WALLET })).toEqual({
      coins: 120,
      dailyLogin: { amount: 10, claimedToday: false },
      prices: { firstTile: 30, eliminate: 15, streakFreeze: 100 },
    });
    expect(() => toWallet({ data: {} })).toThrow();
  });

  it('collects the login coins', async () => {
    const fetchMock = jsonResponse(200, { data: { earned: 10, ...WALLET, coins: 130 } });
    vi.stubGlobal('fetch', fetchMock);

    await expect(claimDailyCoins()).resolves.toMatchObject({ earned: 10, coins: 130 });
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.test/api/coins/daily');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
  });

  it('buys a lifeline with the price the player saw', async () => {
    const fetchMock = jsonResponse(200, {
      data: { lifeline: 'eliminate', tile_id: 't4', eliminated: ['t4'], first_tile: null, coins: 105, charged: 15 },
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(buyLifeline('G1', 2, 'eliminate', 15)).resolves.toEqual({
      lifeline: 'eliminate', tileId: 't4', eliminated: ['t4'], firstTile: null, coins: 105, charged: 15,
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.test/api/solo/G1/rounds/2/lifeline');
    expect(JSON.parse(init.body)).toEqual({ lifeline: 'eliminate', price: 15 });
  });

  it('buys a streak freeze', async () => {
    const fetchMock = jsonResponse(200, { data: { coins: 20, freezes: 2, freezes_max: 2 } });
    vi.stubGlobal('fetch', fetchMock);

    await expect(buyStreakFreeze(100)).resolves.toEqual({ coins: 20, freezes: 2, freezesMax: 2 });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ price: 100 });
  });

  it('keeps the new price from a refused purchase', async () => {
    vi.stubGlobal('fetch', jsonResponse(409, { message: 'The price is now 20 coins.', code: 'price_changed', price: 20 }));

    const err = await buyLifeline('G1', 1, 'eliminate', 15).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(coinError(err)).toEqual({ message: 'The price is now 20 coins. Tap again to buy.', price: 20 });
    expect(coinError(new ApiError('x', 422, undefined, 'not_enough_coins')).message).toBe('Not enough coins yet.');
    expect(coinError(new ApiError('x', 422, undefined, 'no_decoys')).noDecoys).toBe(true);
  });
});
