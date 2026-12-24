// The daily puzzle (Trivia-BE DailyController). Signing in is optional: the
// saved token (account or guest) is sent when there is one. The answer, the
// emoji grid and the explanation arrive only once the player's day is over.
import { apiRequest } from './client';
import { toAnswer, toTile } from '../multiplayer/adapters';
import { toXpEntry } from '../xp/xp';

const MODES = { target_word: 'word', complete_sentence: 'sentence' };
const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

/** GET /api/daily and POST /api/daily/answer → what the daily screen shows. */
export function toDaily(body) {
  const d = body?.data ?? body;
  if (!d?.puzzle || !Array.isArray(d.puzzle.tiles)) throw new Error('Unexpected response from the server.');
  const me = d.me ?? {};
  const s = d.streak;
  return {
    number: num(d.number, 1),
    date: d.date,
    resetsAt: d.resets_at ? Date.parse(d.resets_at) : null,
    // Shaped like a round, so the game's components can show it.
    round: {
      id: 'daily',
      number: 1,
      mode: MODES[d.puzzle.mode] ?? 'word',
      category: d.puzzle.category,
      prompt: d.puzzle.prompt ?? null,
      slots: num(d.puzzle.slots),
      tiles: d.puzzle.tiles.map(toTile),
    },
    me: {
      triesUsed: num(me.tries_used),
      triesMax: num(me.tries_max, 3),
      triesLeft: num(me.tries_left),
      solved: Boolean(me.solved),
      finished: Boolean(me.finished),
      xpEarned: num(me.xp_earned),
      eligible: Boolean(me.eligible),
      message: typeof me.message === 'string' ? me.message : null,
    },
    // null for guests and signed-out players.
    streak: s
      ? {
          current: num(s.current),
          best: num(s.best),
          freezes: num(s.freezes),
          freezesMax: num(s.freezes_max, 1),
          // Coins for one more freeze (null: not for sale), and the next streak that pays coins.
          freezePrice: s.freeze_price == null ? null : num(s.freeze_price),
          nextMilestone: s.next_milestone ? { days: num(s.next_milestone.days), coins: num(s.next_milestone.coins) } : null,
          playedToday: Boolean(s.played_today),
        }
      : null,
    result: d.result
      ? { answer: toAnswer(d.result.answer, 1), grid: Array.isArray(d.result.grid) ? d.result.grid.map(String) : [] }
      : null,
    // Only in answer responses:
    correct: typeof d.correct === 'boolean' ? d.correct : null,
    xp: d.xp ? toXpEntry(d.xp) : null,
    coinsEarned: num(d.coins_earned),
  };
}

export async function fetchDaily(options = {}) {
  return toDaily(await apiRequest('/api/daily', { ...options, method: 'GET' }));
}

/** 422: not every slot filled (not counted). 409: the day is already over. */
export async function answerDaily(tileIds, options = {}) {
  return toDaily(await apiRequest('/api/daily/answer', { ...options, method: 'POST', body: { tile_ids: tileIds } }));
}
