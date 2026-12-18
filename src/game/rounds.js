import data from '../data/rounds.json';

/**
 * Rounds as the UI sees them: no solution and no answer text.
 * Only checkAnswer reads those, which keeps the UI ready for server-side checking.
 */
export function getRounds() {
  // eslint-disable-next-line no-unused-vars
  // `slots` (tile count) lets the answer area show the right number of spaces.
  return data.rounds.map(({ solution, answer, ...round }) => ({ ...round, slots: solution.length }));
}
