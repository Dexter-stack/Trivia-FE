// Room settings the host picks (Trivia-BE CreateRoomRequest, config/game.php).
// The server checks every choice; these only shape the form.
export const ROUND_CHOICES = [5, 10, 15];
export const SECONDS_CHOICES = [15, 30, 45];
export const DEFAULT_ROUNDS = 10;
export const DEFAULT_SECONDS = 30;
export const ROOM_NAME_MAX = 40;

export const FRIENDLY_LABEL = "Friendly game: doesn't count for boards";

/** Decision 6: only the default rounds and seconds are ranked; a category alone stays ranked. */
export const isRankedChoice = (rounds, seconds) => rounds === DEFAULT_ROUNDS && seconds === DEFAULT_SECONDS;

/**
 * How many puzzles a room could deal: a category's own (every difficulty),
 * or Mix's at the chosen difficulty. Infinity when the counts aren't known.
 */
export function poolSize(data, category, difficulty) {
  if (!data) return Infinity;
  if (category != null) return data.categories.find((c) => c.name === category)?.puzzles ?? 0;
  if (difficulty === 'beginner') return data.mix.beginner;
  if (difficulty === 'standard') return data.mix.standard;
  return data.mix.puzzles;
}

/** "Football", or "Mix · Beginner" when no category was chosen. */
export function poolLabel(category, difficultyLabel) {
  if (category) return category;
  return difficultyLabel ? `Mix · ${difficultyLabel}` : 'Mix';
}
