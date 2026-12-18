// Rebus rule parsing and tile resolution.
//
// Rule strings on object tiles:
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

export function applyRule(word, rule) {
  const upper = word.toUpperCase();
  const parsed = parseRule(rule);
  if (!parsed) return upper;

  if (parsed.type === 'swap') {
    if (!upper.includes(parsed.from)) {
      throw new Error(`Rule "${rule}" does not apply to "${word}"`);
    }
    return upper.replaceAll(parsed.from, parsed.to);
  }

  if (parsed.front + parsed.back >= upper.length) {
    throw new Error(`Rule "${rule}" removes all of "${word}"`);
  }
  return upper.slice(parsed.front, upper.length - parsed.back);
}

/** The text a single tile contributes to the answer. */
export function tileText(tile) {
  if (tile.type === 'object') return applyRule(tile.word, tile.rule);
  return String(tile.display);
}

/** Joins tiles in order: one word in "word" mode, space-separated in "sentence" mode. */
export function resolveSequence(round, tileIds) {
  const parts = tileIds.map((id) => {
    const tile = round.tiles.find((t) => t.id === id);
    if (!tile) throw new Error(`Unknown tile "${id}" in round ${round.id}`);
    return tileText(tile);
  });
  return parts.join(round.mode === 'word' ? '' : ' ');
}

/** Case and punctuation insensitive form used for comparing answers. */
export function normalize(text) {
  return text
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
