// Difficulty of a Mix room or solo game (Trivia-BE). A category plays all of
// its puzzles, so difficulty applies to Mix only. Puzzle counts come from
// GET /api/categories; the server checks the real limit (422 on errors.rounds).
export const DIFFICULTIES = [
  { value: 'beginner', label: 'Beginner', hint: 'Picture + picture words, simple text-speak' },
  { value: 'standard', label: 'Standard', hint: 'Classic rebus: letter swaps and drops' },
  { value: 'mixed', label: 'Mixed', hint: 'Both sets together' },
];
export const DEFAULT_DIFFICULTY = 'beginner';
export const DIFFICULTY_LABELS = Object.fromEntries(DIFFICULTIES.map((d) => [d.value, d.label]));
