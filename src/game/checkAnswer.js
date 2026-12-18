// Local answer check, for single-player and local dev only.
// Multiplayer uses createServerCheck (serverCheck.js), which has the same
// signature and result shape, so the game cannot tell them apart.
import data from '../data/rounds.json';
import { normalize, resolveSequence } from './rules';
import { POINTS_PER_ROUND } from './scoring';

/**
 * @typedef {object} CheckResult
 * @property {boolean} correct
 * @property {number} points          points earned by this attempt
 * @property {string|null} answer     solved text to show, if the checker reveals it
 * @property {number} [score]         authoritative total score (server only)
 */

/**
 * @param {string} roundId
 * @param {string[]} tileIds  tile ids in the order the player placed them
 * @returns {Promise<CheckResult>}
 */
export async function checkAnswer(roundId, tileIds) {
  const round = data.rounds.find((r) => r.id === roundId);
  if (!round) throw new Error(`Unknown round "${roundId}"`);

  const given = normalize(resolveSequence(round, tileIds));
  const expected = normalize(resolveSequence(round, round.solution));
  const correct = given === expected;

  return {
    correct,
    points: correct ? POINTS_PER_ROUND : 0,
    answer: correct ? round.answer : null,
  };
}
