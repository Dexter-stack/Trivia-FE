import { describe, expect, it } from 'vitest';
import { parseRule } from './rules';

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
