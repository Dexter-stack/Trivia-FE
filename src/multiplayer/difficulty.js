// Room difficulty, chosen by the admin when creating a room (Trivia-BE).
// max = puzzles at that difficulty; the server checks the real limit (422 on errors.rounds).
export const DIFFICULTIES = [
  { value: 'beginner', label: 'Beginner', hint: 'Picture + picture words, simple text-speak', max: 15 },
  { value: 'standard', label: 'Standard', hint: 'Classic rebus: letter swaps and drops', max: 15 },
  { value: 'mixed', label: 'Mixed', hint: 'Both sets together', max: 30 },
];
export const DEFAULT_DIFFICULTY = 'beginner';
export const DIFFICULTY_LABELS = Object.fromEntries(DIFFICULTIES.map((d) => [d.value, d.label]));
export const maxRoundsFor = (value) => DIFFICULTIES.find((d) => d.value === value)?.max ?? 99;
