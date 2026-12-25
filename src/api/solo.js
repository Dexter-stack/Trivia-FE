// Single-player on the server (Trivia-BE SoloController). Signing in is
// optional: the saved token (account or guest) is sent if there is one, and
// only accounts earn XP. The client never holds a solution: a game comes with
// tiles only, and the answer arrives with a correct check or a give-up.
//
//   POST /api/solo                                {difficulty?}  -> 201 { data: game }
//   POST /api/solo/{id}/rounds/{n}/check          {tile_ids}     -> { data: { correct, points, score, wrong_checks, xp?, answer? } }
//   POST /api/solo/{id}/rounds/{n}/shown                         -> { data: { shown_at } }  (times a challenge made from the game)
//   POST /api/solo/{id}/rounds/{n}/hint                          -> { data: { hint: { text, rules } } }
//   POST /api/solo/{id}/rounds/{n}/give-up                       -> { data: { score, answer } }
import { apiRequest } from './client';
import { toAnswer, toTile } from '../multiplayer/adapters';

const MODES = { target_word: 'word', complete_sentence: 'sentence' };

export const soloRoundPath = (gameId, number, action) =>
  `/api/solo/${encodeURIComponent(gameId)}/rounds/${Number(number)}/${action}`;

/**
 * Server game -> client game. A round's id is its number as a string: the
 * solo check turns it back into the number for the URL.
 */
export function toSoloGame(body) {
  const g = body?.data ?? body;
  if (!g || typeof g.id !== 'string' || !Array.isArray(g.rounds) || g.rounds.length === 0) {
    throw new Error('Unexpected response from the server.');
  }
  return {
    id: g.id,
    category: g.category ?? null,
    score: Number(g.score) || 0,
    maxScore: Number(g.max_score) || 0,
    rounds: g.rounds.map((r) => ({
      id: String(r.number),
      number: Number(r.number),
      mode: MODES[r.mode] ?? 'word',
      category: r.category,
      prompt: r.prompt ?? null,
      slots: Number(r.slots) || 0,
      tiles: (r.tiles ?? []).map(toTile),
    })),
  };
}

/** category: a playable category, or null for Mix (every category, at `difficulty`). */
export async function startSolo({ difficulty, category } = {}, options = {}) {
  const payload = category ? { category } : difficulty ? { difficulty } : {};
  const body = await apiRequest('/api/solo', { ...options, method: 'POST', body: payload });
  return toSoloGame(body);
}

/** @returns {Promise<{ text: string, rules: string[] }>} */
export async function getSoloHint(gameId, number, options = {}) {
  const body = await apiRequest(soloRoundPath(gameId, number, 'hint'), { ...options, method: 'POST' });
  const hint = body?.data?.hint;
  if (typeof hint?.text !== 'string') throw new Error('Unexpected response from the server.');
  return { text: hint.text, rules: Array.isArray(hint.rules) ? hint.rules : [] };
}

/** Give up (skip): 0 points, and the answer is revealed. */
export async function giveUpSolo(gameId, number, options = {}) {
  const body = await apiRequest(soloRoundPath(gameId, number, 'give-up'), { ...options, method: 'POST' });
  const data = body?.data;
  if (!data?.answer) throw new Error('Unexpected response from the server.');
  return { score: Number(data.score) || 0, reveal: toAnswer(data.answer, Number(number)) };
}

/**
 * The puzzle is on screen. Solo shows no timer; the server uses this to time
 * the player if they send the game as a challenge. Only the first call counts.
 */
export async function markSoloShown(gameId, number, options = {}) {
  await apiRequest(soloRoundPath(gameId, number, 'shown'), { ...options, method: 'POST' });
}
