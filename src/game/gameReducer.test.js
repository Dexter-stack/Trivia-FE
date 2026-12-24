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

  it('keeps the reveal and XP from a correct server result, and clears them on the next round', () => {
    const reveal = { round: 1, text: 'A' };
    const xp = { eligible: true, earned: 100 };
    let s = run(start(), { type: 'PLACE', id: 't1' }, { type: 'CHECK_START' }, { ...win, result: { ...win.result, reveal, xp } });
    expect(s).toMatchObject({ reveal, xp });
    s = gameReducer(s, { type: 'NEXT', bank: ['t1'] });
    expect(s).toMatchObject({ reveal: null, xp: null, hint: null });
  });

  it('gives up: reveals the answer with no points, locks the board, then moves on', () => {
    const reveal = { round: 1, text: 'A' };
    let s = run(start(), { type: 'PLACE', id: 't1' }, { type: 'GIVE_UP_START' });
    expect(s.status).toBe('givingUp');
    expect(gameReducer(s, { type: 'CHECK_START' })).toBe(s);

    s = gameReducer(s, { type: 'GIVE_UP_RESULT', roundId: 'a', result: { score: 0, reveal } });
    expect(s).toMatchObject({ status: 'revealed', reveal, score: 0, lastPoints: 0 });
    expect(gameReducer(s, { type: 'PLACE', id: 't2' })).toBe(s);

    s = gameReducer(s, { type: 'NEXT', bank: ['t1'] });
    expect(s).toMatchObject({ roundIndex: 1, status: 'playing', reveal: null });
  });

  it('ignores a give-up result for another round and records give-up errors', () => {
    const s = run(start(), { type: 'GIVE_UP_START' });
    expect(gameReducer(s, { type: 'GIVE_UP_RESULT', roundId: 'b', result: {} })).toBe(s);
    expect(gameReducer(s, { type: 'GIVE_UP_ERROR', message: 'offline' })).toMatchObject({ status: 'error', error: 'offline' });
  });

  it('tracks the hint for the current round only', () => {
    let s = gameReducer(start(), { type: 'HINT_START', roundId: 'a' });
    expect(s.hint).toEqual({ roundId: 'a', status: 'loading', text: null, error: null });
    expect(gameReducer(s, { type: 'HINT_RESULT', roundId: 'b', hint: { text: 'x' } })).toBe(s);
    s = gameReducer(s, { type: 'HINT_RESULT', roundId: 'a', hint: { text: 'A clue' } });
    expect(s.hint).toMatchObject({ status: 'ready', text: 'A clue' });
    s = gameReducer(s, { type: 'HINT_ERROR', roundId: 'a', message: 'offline' });
    expect(s.hint).toMatchObject({ status: 'error', error: 'offline' });
  });
});

describe('lifelines', () => {
  const rounds = [{ id: 'r1', slots: 2, tiles: [] }, { id: 'r2', slots: 1, tiles: [] }];
  const start = () => createInitialState(rounds, ['a', 'b', 'c', 'd']);

  it('pins the first tile in slot 1, where Remove and Clear leave it', () => {
    let s = gameReducer(start(), { type: 'PLACE', id: 'c' });
    s = gameReducer(s, { type: 'PLACE', id: 'd' });
    s = gameReducer(s, { type: 'LIFELINE_FIRST_TILE', roundId: 'r1', tileId: 'a' });
    expect(s.answer).toEqual(['a', 'c']); // trimmed to the 2 slots
    expect(s.pinned).toBe('a');

    expect(gameReducer(s, { type: 'REMOVE', id: 'a' }).answer).toEqual(['a', 'c']);
    expect(gameReducer(s, { type: 'CLEAR' }).answer).toEqual(['a']);
  });

  it('takes eliminated decoys out of the answer and stops them being placed', () => {
    let s = gameReducer(start(), { type: 'PLACE', id: 'd' });
    s = gameReducer(s, { type: 'LIFELINE_ELIMINATE', roundId: 'r1', eliminated: ['d'] });
    expect(s.answer).toEqual([]);
    expect(s.eliminated).toEqual(['d']);
    expect(gameReducer(s, { type: 'PLACE', id: 'd' }).answer).toEqual([]);
  });

  it('ignore another round, and start fresh on the next one', () => {
    const s = gameReducer(start(), { type: 'LIFELINE_FIRST_TILE', roundId: 'r2', tileId: 'a' });
    expect(s.pinned).toBeNull();

    let t = gameReducer(start(), { type: 'LIFELINE_ELIMINATE', roundId: 'r1', eliminated: ['d'] });
    t = { ...t, status: 'correct' };
    t = gameReducer(t, { type: 'NEXT', bank: ['x'] });
    expect([t.pinned, t.eliminated]).toEqual([null, []]);
  });
});
