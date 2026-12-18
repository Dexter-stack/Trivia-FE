import { describe, expect, it } from 'vitest';
import { applyRule, normalize, parseRule, resolveSequence } from './rules';

describe('parseRule', () => {
  it('returns null when there is no rule', () => {
    expect(parseRule(undefined)).toBeNull();
  });
  it('parses a letter swap', () => {
    expect(parseRule('X=N')).toEqual({ type: 'swap', from: 'X', to: 'N' });
  });
  it('parses drops before and after', () => {
    expect(parseRule("'*")).toEqual({ type: 'drop', front: 1, back: 0 });
    expect(parseRule("*''")).toEqual({ type: 'drop', front: 0, back: 2 });
  });
  it('rejects unknown rules', () => {
    expect(() => parseRule('*')).toThrow();
    expect(() => parseRule('hello')).toThrow();
  });
});

describe('applyRule', () => {
  it('swaps a letter: BOX with X=N gives BON', () => {
    expect(applyRule('BOX', 'X=N')).toBe('BON');
  });
  it("one apostrophe before drops the first letter: 'EAR gives AR", () => {
    expect(applyRule('EAR', "'*")).toBe('AR');
  });
  it('one apostrophe after drops the last letter', () => {
    expect(applyRule('BEAR', "*'")).toBe('BEA');
  });
  it("two apostrophes after drop the last two: WEB'' gives W", () => {
    expect(applyRule('WEB', "*''")).toBe('W');
  });
  it('two apostrophes before drop the first two', () => {
    expect(applyRule('TRACTOR', "''*")).toBe('ACTOR');
  });
  it('throws when a swap letter is missing or a drop removes everything', () => {
    expect(() => applyRule('CAT', 'X=N')).toThrow();
    expect(() => applyRule('EAR', "*'''")).toThrow();
  });
});

describe('resolveSequence', () => {
  const round = {
    id: 'x',
    mode: 'word',
    tiles: [
      { id: 'a', type: 'object', word: 'WEB', rule: "*''" },
      { id: 'b', type: 'object', word: 'EAR' },
    ],
  };
  it('joins word-mode tiles into one word', () => {
    expect(resolveSequence(round, ['a', 'b'])).toBe('WEAR');
  });
  it('joins sentence-mode tiles with spaces', () => {
    expect(resolveSequence({ ...round, mode: 'sentence' }, ['b', 'a'])).toBe('EAR W');
  });
  it('throws on an unknown tile', () => {
    expect(() => resolveSequence(round, ['zzz'])).toThrow();
  });
});

describe('normalize', () => {
  it('ignores case, punctuation and extra spaces', () => {
    expect(normalize('  Earth takes 365 days to orbit the Sun. ')).toBe(
      'EARTH TAKES 365 DAYS TO ORBIT THE SUN',
    );
  });
});
