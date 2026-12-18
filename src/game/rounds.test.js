import { describe, expect, it } from 'vitest';
import data from '../data/rounds.json';
import { normalize, parseRule, resolveSequence } from './rules';
import { getRounds } from './rounds';

const { rounds } = data;

describe('rounds.json', () => {
  it('has at least 12 rounds with unique ids', () => {
    expect(rounds.length).toBeGreaterThanOrEqual(12);
    expect(new Set(rounds.map((r) => r.id)).size).toBe(rounds.length);
  });

  it('mixes both modes, every tile type, and both rule kinds', () => {
    const tiles = rounds.flatMap((r) => r.tiles);
    expect(new Set(rounds.map((r) => r.mode))).toEqual(new Set(['word', 'sentence']));
    expect(new Set(tiles.map((t) => t.type))).toEqual(new Set(['object', 'letter', 'number', 'word']));
    const ruleTypes = new Set(tiles.filter((t) => t.rule).map((t) => parseRule(t.rule).type));
    expect(ruleTypes).toEqual(new Set(['swap', 'drop']));
  });

  it.each(rounds.map((r) => [r.id, r]))('%s is well formed and solves to its answer', (_id, round) => {
    expect(['word', 'sentence']).toContain(round.mode);
    expect(round.category).toBeTruthy();

    const ids = round.tiles.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const tile of round.tiles) {
      expect(tile.hint, `${round.id}/${tile.id} hint`).toBeTruthy();
      if (tile.type === 'object') expect(tile.word, `${round.id}/${tile.id} word`).toBeTruthy();
    }

    // Every round has at least one decoy tile, so the bank is a real puzzle.
    expect(round.solution.length).toBeLessThan(round.tiles.length);
    expect(normalize(resolveSequence(round, round.solution))).toBe(normalize(round.answer));
  });
});

describe('getRounds', () => {
  it('hides solutions and answers from the UI', () => {
    for (const round of getRounds()) {
      expect(round).not.toHaveProperty('solution');
      expect(round).not.toHaveProperty('answer');
    }
  });
});
