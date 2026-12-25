import { describe, expect, it } from 'vitest';
import { createPracticeHandlers, isCorrect } from './check';
import { removePack, savePack, savedPack, savedPacks } from './store';
import { toPack } from '../api/practice';

// A made-up practice puzzle (never a real one): ZOO from Z + two O tiles.
const puzzle = {
  slug: 'demo',
  mode: 'word',
  category: 'Demo',
  prompt: null,
  tiles: [
    { id: 'a', type: 'letter', value: 'Z' },
    { id: 'b', type: 'letter', value: 'O' },
    { id: 'c', type: 'letter', value: 'O' },
    { id: 'd', type: 'emoji', value: '🍞' },
    { id: 'e', type: 'word', value: 'O' },
  ],
  solution: ['a', 'b', 'c'],
  answer: 'ZOO',
  explanation: 'Z + O + O = ZOO.',
  funFact: null,
  hint: { text: 'Three letters.', rules: [] },
};

describe('the offline check (same rule as the server)', () => {
  it('accepts the solution, and identical tiles in either order', () => {
    expect(isCorrect(puzzle, ['a', 'b', 'c'])).toBe(true);
    expect(isCorrect(puzzle, ['a', 'c', 'b'])).toBe(true);
  });

  it('refuses a wrong order, a wrong length, an unknown id and the same value with another type', () => {
    expect(isCorrect(puzzle, ['b', 'a', 'c'])).toBe(false);
    expect(isCorrect(puzzle, ['a', 'b'])).toBe(false);
    expect(isCorrect(puzzle, ['a', 'b', 'zz'])).toBe(false);
    expect(isCorrect(puzzle, ['a', 'b', 'e'])).toBe(false); // word "O" is not letter "O"
    expect(isCorrect(puzzle, null)).toBe(false);
  });

  it('checks, hints and gives up locally, and never pays stars', async () => {
    const h = createPracticeHandlers([puzzle]);

    expect(await h.check('1', ['a', 'b', 'd'])).toMatchObject({ correct: false, points: 0, reveal: null, xp: null });
    const right = await h.check('1', ['a', 'b', 'c']);
    expect(right).toMatchObject({ correct: true, points: 60, xp: null });
    expect(right.reveal).toEqual({ round: 1, text: 'ZOO', tileIds: ['a', 'b', 'c'], explanation: 'Z + O + O = ZOO.', funFact: null });
    expect(await h.hint('1')).toEqual({ text: 'Three letters.', rules: [] });
    expect((await h.giveUp('1')).reveal.text).toBe('ZOO');
  });
});

describe('saved packs', () => {
  it('saves, lists by name, replaces and removes packs', () => {
    savePack({ category: 'Zebra', version: 'v1', puzzles: [puzzle] });
    savePack({ category: 'Apple', version: 'v1', puzzles: [puzzle] });
    savePack({ category: 'Zebra', version: 'v2', puzzles: [puzzle, puzzle] });

    expect(savedPacks().map((p) => [p.category, p.version])).toEqual([
      ['Apple', 'v1'],
      ['Zebra', 'v2'],
    ]);
    expect(savedPack('Zebra').puzzles).toHaveLength(2);
    expect(savedPack('Zebra').savedAt).toEqual(expect.any(String));

    removePack('Zebra');
    expect(savedPacks().map((p) => p.category)).toEqual(['Apple']);
  });

  it('treats unreadable storage as no packs', () => {
    localStorage.setItem('rebus.practice.v1', '{not json');
    expect(savedPacks()).toEqual([]);
  });
});

describe('the pack from the server', () => {
  it('keeps the tiles as the server sends them, for checking', () => {
    const pack = toPack({
      data: {
        category: 'Demo',
        version: 'abc',
        puzzles: [
          {
            slug: 'demo', mode: 'target_word', difficulty: 'beginner', category: 'Demo', prompt: 'Clue',
            tiles: [{ id: 't1', type: 'emoji', value: '🍞' }], solution: ['t1'], answer: 'BREAD',
            explanation: 'Why.', fun_fact: 'Fact.', hint: { text: 'Hint.', rules: ['letter_swap'] },
          },
        ],
      },
    });

    expect(pack).toEqual({
      category: 'Demo',
      version: 'abc',
      puzzles: [
        {
          slug: 'demo', mode: 'word', category: 'Demo', prompt: 'Clue',
          tiles: [{ id: 't1', type: 'emoji', value: '🍞' }], solution: ['t1'], answer: 'BREAD',
          explanation: 'Why.', funFact: 'Fact.', hint: { text: 'Hint.', rules: ['letter_swap'] },
        },
      ],
    });
    expect(() => toPack({ data: { category: 'Demo', puzzles: [] } })).toThrow();
  });
});
