// Admin puzzle management (Trivia-BE Admin\PuzzleController). Admins only:
// everyone else gets 403. Puzzles are retired with active=false (no delete).
//
// Puzzle: { id, slug, mode: target_word|complete_sentence, difficulty: beginner|standard,
//   category, prompt|null, answer, explanation, fun_fact|null,
//   hint: { text, rules? }, answer_tiles: [{type, value}] (in order),
//   decoys: [{type, value}], active, is_draft, source: seed|admin, edited_at,
//   tiles: [{id, type, value}], stats: { attempts, solved, solve_rate, avg_ms, flag: hard|easy|null },
//   open_reports }
// A draft (is_draft) is seeded for review and never played; it is published from PuzzleSeeder.
import { apiRequest } from './client';

const unwrap = (body) => body?.data ?? body;

/** @returns {{ puzzles: object[], page: number, lastPage: number, total: number }} */
export async function listPuzzles({ difficulty, active, draft, search, category, status, flag, page = 1, perPage = 25 } = {}) {
  const q = new URLSearchParams({
    page: String(page),
    per_page: String(perPage),
  });
  if (difficulty) q.set('difficulty', difficulty);
  if (active === true || active === false) q.set('active', active ? '1' : '0');
  if (draft === true || draft === false) q.set('draft', draft ? '1' : '0');
  if (search?.trim()) q.set('search', search.trim());
  if (category) q.set('category', category);
  if (status) q.set('status', status); // draft | live | off | practice
  if (flag) q.set('flag', flag); // hard | easy
  const body = await apiRequest(`/api/admin/puzzles?${q}`);
  const meta = body?.meta ?? {};
  return {
    puzzles: body?.data ?? [],
    page: meta.current_page ?? page,
    lastPage: meta.last_page ?? 1,
    total: meta.total ?? (body?.data ?? []).length,
  };
}

export const getPuzzle = async (id) => unwrap(await apiRequest(`/api/admin/puzzles/${encodeURIComponent(id)}`));

export const createPuzzle = async (puzzle) =>
  unwrap(await apiRequest('/api/admin/puzzles', { method: 'POST', body: puzzle }));

/** Send only the fields that changed; answer_tiles and decoys always together. 409 if a round is using its tiles. */
export const updatePuzzle = async (id, changes) =>
  unwrap(
    await apiRequest(`/api/admin/puzzles/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: changes,
    }),
  );
