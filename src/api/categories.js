// GET /api/categories (Trivia-BE CategoryController): the category picker's cards.
import { apiRequest } from './client';

const count = (n) => Math.max(0, Number(n) || 0);

/**
 * @returns {{ categories: { name: string, puzzles: number, beginner: number, standard: number, playable: boolean }[],
 *   mix: { puzzles: number, beginner: number, standard: number }, minPuzzles: number }}
 */
export function toCategories(body) {
  const list = Array.isArray(body?.categories) ? body.categories : [];
  return {
    categories: list
      .filter((c) => typeof c?.name === 'string' && c.name !== '')
      .map((c) => ({
        name: c.name,
        puzzles: count(c.puzzles),
        beginner: count(c.beginner),
        standard: count(c.standard),
        playable: c.playable === true,
      })),
    mix: { puzzles: count(body?.mix?.puzzles), beginner: count(body?.mix?.beginner), standard: count(body?.mix?.standard) },
    minPuzzles: count(body?.min_puzzles) || 15,
  };
}

export async function fetchCategories(options = {}) {
  return toCategories(await apiRequest('/api/categories', { ...options, method: 'GET' }));
}
