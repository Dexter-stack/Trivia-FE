// Coins (Trivia-BE CoinController and SoloController::lifeline). Accounts only;
// separate from stars, and the only thing spent. The server owns the balance:
// every purchase sends the price the player was shown, and a changed price
// comes back as 409 `price_changed` with the new `price` (nothing charged).
//
//   GET  /api/coins                         -> { data: wallet }
//   POST /api/coins/daily                   -> { data: { earned, ...wallet } }
//   POST /api/coins/streak-freeze  {price}  -> { data: { coins, freezes, freezes_max } }
//   POST /api/solo/{id}/rounds/{n}/lifeline {lifeline, price}
//        -> { data: { lifeline, tile_id, eliminated, first_tile, coins, charged } }
//   wallet: { coins, daily_login: { amount, claimed_today }, prices: { lifelines: { first_tile, eliminate, freeze }, streak_freeze } }
import { apiRequest } from './client';

const num = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));

export function toWallet(body) {
  const w = body?.data ?? body;
  if (!w || num(w.coins) == null) throw new Error('Unexpected response from the server.');
  const lifelines = w.prices?.lifelines ?? {};
  return {
    coins: num(w.coins),
    dailyLogin: { amount: num(w.daily_login?.amount) ?? 0, claimedToday: Boolean(w.daily_login?.claimed_today) },
    prices: {
      firstTile: num(lifelines.first_tile),
      eliminate: num(lifelines.eliminate),
      streakFreeze: num(w.prices?.streak_freeze),
    },
  };
}

export async function fetchCoins(options = {}) {
  return toWallet(await apiRequest('/api/coins', { ...options, method: 'GET' }));
}

/** Today's login coins: `earned` is 0 when already collected. */
export async function claimDailyCoins(options = {}) {
  const body = await apiRequest('/api/coins/daily', { ...options, method: 'POST' });
  return { ...toWallet(body), earned: num(body?.data?.earned) ?? 0 };
}

export async function buyStreakFreeze(price, options = {}) {
  const body = await apiRequest('/api/coins/streak-freeze', { ...options, method: 'POST', body: { price } });
  const d = body?.data ?? {};
  return { coins: num(d.coins) ?? 0, freezes: num(d.freezes) ?? 0, freezesMax: num(d.freezes_max) ?? 0 };
}

/** lifeline: 'first_tile' | 'eliminate'. */
export async function buyLifeline(gameId, number, lifeline, price, options = {}) {
  // The path is spelled out (not soloRoundPath) so Home's coin card doesn't pull solo code into the first load.
  const path = `/api/solo/${encodeURIComponent(gameId)}/rounds/${Number(number)}/lifeline`;
  const body = await apiRequest(path, {
    ...options,
    method: 'POST',
    body: { lifeline, price },
  });
  const d = body?.data;
  if (typeof d?.tile_id !== 'string') throw new Error('Unexpected response from the server.');
  return {
    lifeline: d.lifeline,
    tileId: d.tile_id,
    eliminated: Array.isArray(d.eliminated) ? d.eliminated.map(String) : [],
    firstTile: typeof d.first_tile === 'string' ? d.first_tile : null,
    coins: num(d.coins) ?? 0,
    charged: num(d.charged) ?? 0,
  };
}

/** What to tell the player when a purchase is refused. `price` is the new price after a change. */
export function coinError(err) {
  if (err?.code === 'price_changed') {
    const price = num(err.data?.price);
    return { message: `The price is now ${price} coins. Tap again to buy.`, price };
  }
  if (err?.code === 'not_enough_coins') return { message: 'Not enough coins yet.', price: null };
  if (err?.code === 'no_decoys') return { message: 'No decoys left to remove.', price: null, noDecoys: true };
  if (err?.code === 'freezes_full') return { message: 'You already hold the most freezes.', price: null };
  return { message: err?.message || 'Could not buy that.', price: null };
}
