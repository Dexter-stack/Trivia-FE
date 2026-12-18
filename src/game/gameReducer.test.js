import { describe, expect, it } from 'vitest';
import { createInitialState, gameReducer } from './gameReducer';

const rounds = [
  { id: 'a', mode: 'word', category: 'A', tiles: [{ id: 't1' }, { id: 't2' }] },
  { id: 'b', mode: 'word', category: 'B', tiles: [{ id: 't1' }] },
];
const start = () => createInitialState(rounds, ['t2', 't1']);
const run = (state, ...actions) => actions.reduce(gameReducer, state);
const win = { type: 'CHECK_RESULT', roundId: 'a', result: { correct: true, points: 60, answer: 'A' } };

describe('gameReducer', () => {
  it('places, ignores duplicates, removes and clears tiles', () => {
    let s = run(start(), { type: 'PLACE', id: 't1' }, { type: 'PLACE', id: 't1' }, { type: 'PLACE', id: 't2' });
    expect(s.answer).toEqual(['t1', 't2']);
    s = gameReducer(s, { type: 'REMOVE', id: 't1' });
    expect(s.answer).toEqual(['t2']);
    expect(gameReducer(s, { type: 'CLEAR' }).answer).toEqual([]);
  });

  it('does not check an empty answer', () => {
    expect(gameReducer(start(), { type: 'CHECK_START' }).status).toBe('playing');
  });

  it('adds points on a correct answer and locks the board', () => {
    const s = run(start(), { type: 'PLACE', id: 't1' }, { type: 'CHECK_START' }, win);
    expect(s.status).toBe('correct');
    expect(s.score).toBe(60);
    expect(s.solvedAnswer).toBe('A');
    expect(gameReducer(s, { type: 'PLACE', id: 't2' })).toBe(s);
  });

  it('marks a wrong answer and unlocks on the next edit', () => {
    let s = run(start(), { type: 'PLACE', id: 't1' }, { type: 'CHECK_START' }, {
      type: 'CHECK_RESULT',
      roundId: 'a',
      result: { correct: false, points: 0, answer: null },
    });
    expect(s.status).toBe('wrong');
    expect(s.score).toBe(0);
    s = gameReducer(s, { type: 'CLEAR' });
    expect(s.status).toBe('playing');
  });

  it('uses the server total score when one is reported', () => {
    const s = run(start(), { type: 'PLACE', id: 't1' }, { type: 'CHECK_START' }, {
      type: 'CHECK_RESULT',
      roundId: 'a',
      result: { correct: true, points: 84, answer: null, score: 312 },
    });
    expect(s).toMatchObject({ status: 'correct', score: 312, lastPoints: 84 });
  });

  it('ignores a result for a different round', () => {
    const s = run(start(), { type: 'PLACE', id: 't1' }, { type: 'CHECK_START' });
    expect(gameReducer(s, { ...win, roundId: 'b' })).toBe(s);
  });

  it('records check errors', () => {
    const s = run(start(), { type: 'PLACE', id: 't1' }, { type: 'CHECK_START' }, { type: 'CHECK_ERROR', message: 'offline' });
    expect(s).toMatchObject({ status: 'error', error: 'offline' });
  });

  it('moves to the next round, then finishes after the last one', () => {
    let s = run(start(), { type: 'PLACE', id: 't1' }, { type: 'CHECK_START' }, win, { type: 'NEXT', bank: ['t1'] });
    expect(s).toMatchObject({ roundIndex: 1, bank: ['t1'], answer: [], status: 'playing', score: 60 });
    s = run(s, { type: 'PLACE', id: 't1' }, { type: 'CHECK_START' }, { ...win, roundId: 'b' }, { type: 'NEXT', bank: [] });
    expect(s).toMatchObject({ status: 'finished', score: 120 });
  });

  it('restarts with a fresh state', () => {
    const s = run(start(), { type: 'PLACE', id: 't1' }, { type: 'CHECK_START' }, win, { type: 'RESTART', bank: ['t1', 't2'] });
    expect(s).toMatchObject({ roundIndex: 0, score: 0, answer: [], status: 'playing', bank: ['t1', 't2'] });
  });
});
