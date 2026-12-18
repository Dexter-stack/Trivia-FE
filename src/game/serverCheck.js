// Server answer check for multiplayer rooms.
//
// Contract (Trivia-BE, AnswerController@store):
//   POST /api/rooms/{code}/answer      Authorization: Bearer <token>
//   body     { "tile_ids": ["t1", "t4", ...] }
//   200      { "data": { "round": 3, "correct": true, "points": 84, "score": 312 } }
//   409/422/429/401  { "message": "..." }
// The server picks the room's current round itself and never returns the solution.
import { ApiError, apiRequest } from '../api/client';

/**
 * Builds a check function with the same signature as the local checkAnswer.
 * @param {string} roomCode
 * @param {object} [options]  passed through to apiRequest (token, baseUrl, fetchImpl...)
 */
export function createServerCheck(roomCode, options = {}) {
  const path = `/api/rooms/${encodeURIComponent(roomCode)}/answer`;

  // roundId is unused: the server answers for the room's current round.
  return async function serverCheck(_roundId, tileIds) {
    let body;
    try {
      body = await apiRequest(path, { ...options, method: 'POST', body: { tile_ids: tileIds } });
    } catch (err) {
      // 409: already solved this round (e.g. solved, then reloaded the page).
      if (err instanceof ApiError && err.status === 409) {
        return { correct: true, points: 0, answer: null, alreadySolved: true };
      }
      throw err;
    }
    const result = body?.data;
    if (typeof result?.correct !== 'boolean') {
      throw new Error('Unexpected response from the server.');
    }
    return {
      correct: result.correct,
      points: Number(result.points) || 0,
      answer: null,
      score: typeof result.score === 'number' ? result.score : undefined,
      round: result.round,
    };
  };
}
