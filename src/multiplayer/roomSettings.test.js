import { describe, expect, it } from 'vitest';
import { isRankedChoice, poolLabel, poolSize } from './roomSettings';
import { toCategories } from '../api/categories';

const data = toCategories({
  categories: [
    { name: 'Football', puzzles: 20, beginner: 6, standard: 14, playable: true },
    { name: '', puzzles: 3 },
  ],
  mix: { puzzles: 30, beginner: 12, standard: 18 },
  min_puzzles: 15,
});

describe('room settings', () => {
  it('is ranked only with the default rounds and seconds', () => {
    expect(isRankedChoice(10, 30)).toBe(true);
    expect(isRankedChoice(5, 30)).toBe(false);
    expect(isRankedChoice(10, 45)).toBe(false);
  });

  it('sizes the pool: a category at every difficulty, Mix at its difficulty', () => {
    expect(poolSize(data, 'Football', 'beginner')).toBe(20);
    expect(poolSize(data, null, 'beginner')).toBe(12);
    expect(poolSize(data, null, 'standard')).toBe(18);
    expect(poolSize(data, null, 'mixed')).toBe(30);
    expect(poolSize(data, 'Cricket', 'mixed')).toBe(0);
    expect(poolSize(null, null, 'mixed')).toBe(Infinity);
  });

  it('labels the pool', () => {
    expect(poolLabel('Football', 'Beginner')).toBe('Football');
    expect(poolLabel(null, 'Beginner')).toBe('Mix · Beginner');
    expect(poolLabel(null, null)).toBe('Mix');
  });

  it('maps the categories response, dropping nameless rows', () => {
    expect(data.categories).toEqual([{ name: 'Football', puzzles: 20, beginner: 6, standard: 14, playable: true }]);
    expect(data.minPuzzles).toBe(15);
    expect(toCategories(null)).toEqual({ categories: [], mix: { puzzles: 0, beginner: 0, standard: 0 }, minPuzzles: 15 });
  });
});
