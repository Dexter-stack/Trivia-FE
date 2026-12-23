// Rebus rule captions on object tiles (the older client format; server
// puzzles use separate rule tiles like "B=W", see Tile.jsx). Answers are
// checked on the server only.
//
// Rule strings:
//   "X=N"  letter swap: replace every X in the word with N (BOX -> BON)
//   "'*"   one apostrophe before: drop the first letter ('EAR -> AR)
//   "''*"  two apostrophes before: drop the first two letters
//   "*'"   one apostrophe after: drop the last letter
//   "*''"  two apostrophes after: drop the last two letters (WEB'' -> W)

const SWAP = /^([A-Z])=([A-Z])$/;
const DROP = /^('*)\*('*)$/;

export function parseRule(rule) {
  if (!rule) return null;
  const swap = SWAP.exec(rule);
  if (swap) return { type: 'swap', from: swap[1], to: swap[2] };
  const drop = DROP.exec(rule);
  if (drop && (drop[1].length > 0 || drop[2].length > 0)) {
    return { type: 'drop', front: drop[1].length, back: drop[2].length };
  }
  throw new Error(`Unknown rule "${rule}"`);
}
