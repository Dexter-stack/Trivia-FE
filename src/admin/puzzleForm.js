// The admin puzzle form: server puzzle <-> form state, and the PATCH diff.
export const TILE_TYPES = ['emoji', 'letter', 'number', 'word'];
export const HINT_RULES = [
  // Examples are never real puzzles (this file ships in a public chunk).
  { value: 'letter_swap', label: 'Letter swap (C=H)' },
  { value: 'apostrophe_before', label: "Drop first letter ('CORN)" },
  { value: 'apostrophe_after', label: "Drop last letter (CORN')" },
  { value: 'apostrophe_before_two', label: "Drop first two (''TRAP)" },
  { value: 'apostrophe_after_two', label: "Drop last two (CORN'')" },
];
export const LIMITS = {
  category: 40,
  prompt: 140,
  answer: 60,
  explanation: 140,
  funFact: 200,
  hint: 200,
  tileValue: 20,
  answerTiles: 12,
  decoys: 6,
};

export const emptyForm = () => ({
  mode: 'target_word',
  difficulty: 'beginner',
  category: '',
  prompt: '',
  answer: '',
  explanation: '',
  funFact: '',
  hintText: '',
  hintRules: [],
  answerTiles: [{ type: 'emoji', value: '' }],
  decoys: [],
  active: true,
});

export function fromPuzzle(p) {
  return {
    mode: p.mode,
    difficulty: p.difficulty,
    category: p.category ?? '',
    prompt: p.prompt ?? '',
    answer: p.answer ?? '',
    explanation: p.explanation ?? '',
    funFact: p.fun_fact ?? '',
    hintText: p.hint?.text ?? '',
    hintRules: p.hint?.rules ?? [],
    answerTiles: (p.answer_tiles ?? []).map(({ type, value }) => ({
      type,
      value: String(value),
    })),
    decoys: (p.decoys ?? []).map(({ type, value }) => ({
      type,
      value: String(value),
    })),
    active: Boolean(p.active),
  };
}

const oneLine = (s) => s.replace(/[\r\n]+/g, ' ').trim();
const tiles = (list) => list.map(({ type, value }) => ({ type, value: value.trim() }));

/** The full request body for create (and the base for the PATCH diff). */
export function toPayload(f) {
  return {
    mode: f.mode,
    difficulty: f.difficulty,
    category: oneLine(f.category),
    prompt: oneLine(f.prompt) || null,
    answer: oneLine(f.answer),
    explanation: oneLine(f.explanation),
    fun_fact: oneLine(f.funFact) || null,
    hint: { text: f.hintText.trim(), rules: f.hintRules },
    answer_tiles: tiles(f.answerTiles),
    decoys: tiles(f.decoys),
    active: f.active,
  };
}

/** PATCH body: only what changed. The server needs answer_tiles and decoys together. */
export function changes(original, next) {
  const before = toPayload(original);
  const after = toPayload(next);
  const same = (k) => JSON.stringify(before[k]) === JSON.stringify(after[k]);
  const out = {};
  for (const key of Object.keys(after)) if (!same(key)) out[key] = after[key];
  if ('answer_tiles' in out || 'decoys' in out) {
    out.answer_tiles = after.answer_tiles;
    out.decoys = after.decoys;
  }
  return out;
}

/** Checks the server would make, so most mistakes show before saving. Keys match Laravel's. */
export function validate(f) {
  const p = toPayload(f);
  const e = {};
  const need = (key, value, label) => {
    if (!value) e[key] = [`Enter ${label}.`];
  };
  need('category', p.category, 'a category');
  need('answer', p.answer, 'the answer');
  need('explanation', p.explanation, 'an explanation');
  need('hint.text', p.hint.text, 'a hint');
  if ([...p.explanation].length > LIMITS.explanation)
    e.explanation = [`Keep the explanation to ${LIMITS.explanation} characters.`];
  if (p.answer_tiles.length < 1) e.answer_tiles = ['Add at least one answer tile.'];
  p.answer_tiles.forEach((t, i) => {
    if (!t.value) e[`answer_tiles.${i}.value`] = ['Enter a value.'];
  });
  p.decoys.forEach((t, i) => {
    if (!t.value) e[`decoys.${i}.value`] = ['Enter a value.'];
  });
  return e;
}
