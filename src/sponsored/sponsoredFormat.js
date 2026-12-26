// Small helpers for the sponsored game screens (no React).

export { localTime, winnersText } from '../competition/competitionFormat';

/** The WhatsApp/Copy text: our game's name, the brand, the score and the link. */
export function sponsoredShareText({ title, brand, solved, puzzles, rank, url, ended = false }) {
  const by = brand ? ` (sponsored by ${brand})` : '';
  if (solved == null) return `🧩 Play ${title}${by} on Rebus Puzzle Game: ${url}`;
  if (ended) return `🧩 ${title}${by}: I solved ${solved}/${puzzles} on Rebus Puzzle Game${rank ? ` and finished #${rank}` : ''}. Play more at ${url}`;
  const standing = rank ? ` I'm #${rank}.` : '';
  return `🧩 ${title}${by}: I solved ${solved}/${puzzles} on Rebus Puzzle Game.${standing} Can you beat me? ${url}`;
}
