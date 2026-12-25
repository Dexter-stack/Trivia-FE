import { describe, expect, it } from 'vitest';
import { compareScores, formatDuration, scoreLine } from './score';

describe('challenge scores', () => {
  it('reads times the way players say them', () => {
    expect(formatDuration(160_000)).toBe('2m 40s');
    expect(formatDuration(60_000)).toBe('1m');
    expect(formatDuration(45_400)).toBe('45s');
    expect(formatDuration(0)).toBe('0s');
    expect(formatDuration(null)).toBeNull();
    expect(scoreLine(12, 15, 160_000)).toBe('12/15 in 2m 40s');
    expect(scoreLine(12, 15, null)).toBe('12/15');
  });

  it('ranks by solved, then the lower time (timed) or more points (older)', () => {
    const fast = { solved: 3, points: 100, timeMs: 10_000 };
    const slow = { solved: 3, points: 200, timeMs: 20_000 };
    expect(compareScores(true, fast, slow)).toBeGreaterThan(0);
    expect(compareScores(false, fast, slow)).toBeLessThan(0);
    expect(compareScores(true, fast, { ...fast })).toBe(0);
    expect(compareScores(true, { solved: 4, timeMs: 99_000 }, fast)).toBeGreaterThan(0);
  });
});
