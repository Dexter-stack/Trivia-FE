// Offline practice: answers are checked ON THE DEVICE, because a practice
// pack (src/api/practice.js) carries its solutions. This is the only place
// the app holds a solution. Practice puzzles are a separate pool on the
// server and never count for stars, points on boards, coins or streaks, so
// knowing their answers wins nothing.
import { POINTS_PER_ROUND } from '../game/scoring';

/**
 * Same rule as the server's AnswerChecker: the submitted ids are resolved
 * to tiles and compared with the solution by type and value, position by
 * position, so two identical tiles (e.g. two "U"s) work in either order.
 * A wrong length or an unknown id is wrong.
 * @param {{ tiles: {id: string, type: string, value: string}[], solution: string[] }} puzzle
 * @param {string[]} tileIds
 */
export function isCorrect(puzzle, tileIds) {
  const { tiles, solution } = puzzle;
  if (!Array.isArray(tileIds) || tileIds.length !== solution.length) return false;
  const byId = new Map(tiles.map((t) => [t.id, t]));
  return solution.every((expectedId, i) => {
    const given = byId.get(tileIds[i]);
    const expected = byId.get(expectedId);
    return given != null && expected != null && given.type === expected.type && given.value === expected.value;
  });
}

/** The reveal panel's shape (as toAnswer gives it) for a practice puzzle. */
export function revealOf(puzzle, roundNumber) {
  return {
    round: roundNumber,
    text: puzzle.answer,
    tileIds: [...puzzle.solution],
    explanation: puzzle.explanation ?? null,
    funFact: puzzle.funFact ?? null,
  };
}

/**
 * useGame's check, hint and give-up for a practice game, all local.
 * Rounds are numbered from 1; a round's id is its number as a string.
 * @param {object[]} puzzles  the game's practice puzzles, in round order
 */
export function createPracticeHandlers(puzzles) {
  const at = (roundId) => {
    const n = Number(roundId);
    return { n, puzzle: puzzles[n - 1] };
  };
  return {
    check: async (roundId, tileIds) => {
      const { n, puzzle } = at(roundId);
      const correct = isCorrect(puzzle, tileIds);
      return {
        correct,
        points: correct ? POINTS_PER_ROUND : 0,
        answer: null,
        reveal: correct ? revealOf(puzzle, n) : null,
        xp: null, // practice never pays stars
      };
    },
    hint: async (roundId) => ({ ...at(roundId).puzzle.hint }),
    giveUp: async (roundId) => {
      const { n, puzzle } = at(roundId);
      return { reveal: revealOf(puzzle, n) };
    },
  };
}
