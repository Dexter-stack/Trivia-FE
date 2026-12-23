// Server answer checks: multiplayer rooms (createServerCheck) and
// single-player (createSoloCheck). Both have the same signature and result
// shape, so useGame cannot tell them apart. Neither ever receives a solution
// for an open puzzle.
//
// Rooms (Trivia-BE, AnswerController@store):
//   POST /api/rooms/{code}/answer      Authorization: Bearer <token>
//   body     { "tile_ids": ["t1", "t4", ...] }
//   200      { "data": { "round": 3, "correct": true, "points": 84, "score": 312 } }
//   409/422/429/401  { "message": "..." }
// The server picks the room's current round itself and never returns the solution.
import { ApiError, apiRequest } from '../api/client';
import { soloRoundPath } from '../api/solo';
import { toAnswer } from '../multiplayer/adapters';
import { toXpEntry } from '../xp/xp';

/**
 * Check for a multiplayer room: check(roundId, tileIds) -> CheckResult (see useGame).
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

/**
 * Check for a single-player game (see src/api/solo.js). A round id is the
 * round number. A correct result also carries `reveal` (the answer, its
 * explanation and fun fact) and `xp` (an XP entry for XpCard).
 * @param {string} gameId
 * @param {object} [options]  passed through to apiRequest
 */
export function createSoloCheck(gameId, options = {}) {
  return async function soloCheck(roundId, tileIds) {
    const number = Number(roundId);
    let body;
    try {
      body = await apiRequest(soloRoundPath(gameId, number, 'check'), {
        ...options,
        method: 'POST',
        body: { tile_ids: tileIds },
      });
    } catch (err) {
      // 409: already solved (a double tap that lost the race).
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
      // The reveal panel shows the answer; the banner doesn't repeat it.
      answer: null,
      score: typeof result.score === 'number' ? result.score : undefined,
      wrongChecks: Number(result.wrong_checks) || 0,
      reveal: result.correct ? toAnswer(result.answer, number) : null,
      xp: result.correct && result.xp ? toXpEntry(result.xp) : null,
    };
  };
}
