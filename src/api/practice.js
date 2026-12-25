// Offline practice packs (Trivia-BE PracticeController). Open to everyone.
// THE ONLY RESPONSE THAT CARRIES SOLUTIONS: practice puzzles are a separate
// pool, never used in rooms, solo, the daily puzzle or challenges.
//
//   GET /api/practice             -> { packs: [{ category, puzzles, version }], min_puzzles }
//   GET /api/practice/{category}  -> { data: { category, version, puzzles: [...] } }
import { apiRequest } from './client';

const MODES = { target_word: 'word', complete_sentence: 'sentence' };

/** The packs the server offers: [{ category, puzzles, version }]. */
export async function fetchPracticePacks(options = {}) {
  const body = await apiRequest('/api/practice', { token: null, ...options }); // public: no token needed
  if (!Array.isArray(body?.packs)) throw new Error('Unexpected response from the server.');
  return body.packs.map((p) => ({ category: String(p.category), puzzles: Number(p.puzzles) || 0, version: String(p.version) }));
}

/** Server pack -> the shape saved on the device (tiles keep their server type and value, for checking). */
export function toPack(body) {
  const d = body?.data ?? body;
  if (!d || typeof d.category !== 'string' || !Array.isArray(d.puzzles) || d.puzzles.length === 0) {
    throw new Error('Unexpected response from the server.');
  }
  return {
    category: d.category,
    version: String(d.version),
    puzzles: d.puzzles.map((p) => ({
      slug: String(p.slug),
      mode: MODES[p.mode] ?? 'word',
      category: p.category,
      prompt: p.prompt ?? null,
      tiles: (p.tiles ?? []).map((t) => ({ id: String(t.id), type: String(t.type), value: String(t.value) })),
      solution: (p.solution ?? []).map(String),
      answer: String(p.answer ?? ''),
      explanation: p.explanation ?? null,
      funFact: p.fun_fact ?? null,
      hint: { text: String(p.hint?.text ?? ''), rules: Array.isArray(p.hint?.rules) ? p.hint.rules : [] },
    })),
  };
}

export async function fetchPracticePack(category, options = {}) {
  return toPack(await apiRequest(`/api/practice/${encodeURIComponent(category)}`, { token: null, ...options }));
}
