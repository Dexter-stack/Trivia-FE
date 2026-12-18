import { describe, expect, it } from 'vitest';
import { checkAnswer } from './checkAnswer';
import { POINTS_PER_ROUND } from './scoring';

describe('checkAnswer', () => {
  it('accepts the right tiles in order and awards 60 points', async () => {
    await expect(checkAnswer('r01', ['t1', 't2', 't3', 't4'])).resolves.toEqual({
      correct: true,
      points: POINTS_PER_ROUND,
      answer: 'RIBBON',
    });
    expect(POINTS_PER_ROUND).toBe(60);
  });

  it('rejects the wrong order', async () => {
    const result = await checkAnswer('r01', ['t2', 't1', 't3', 't4']);
    expect(result).toEqual({ correct: false, points: 0, answer: null });
  });

  it('rejects an answer with a decoy tile', async () => {
    expect((await checkAnswer('r03', ['t1', 't2', 't4'])).correct).toBe(false);
  });

  it('accepts tiles that read the same in either order ("The"/"the")', async () => {
    // r09: The early bird catches the worm, with t1 = "The" and t5 = "the"
    const result = await checkAnswer('r09', ['t5', 't2', 't3', 't4', 't1', 't6']);
    expect(result.correct).toBe(true);
  });

  it('throws for an unknown round', async () => {
    await expect(checkAnswer('nope', [])).rejects.toThrow();
  });
});
