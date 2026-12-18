import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import ScoreReveal from './ScoreReveal';
import { setReducedMotion } from '../test/setup';

const players = [
  { id: 1, name: 'Ann', score: 160 },
  { id: 2, name: 'Bob', score: 150 },
];
// This round Ann scored 100 (60 -> 160) and Bob nothing (stays 150): Ann overtakes Bob.
const gained = new Map([
  [1, { userId: 1, correct: true, points: 100 }],
  [2, { userId: 2, correct: false, points: 0 }],
]);
const names = () => within(screen.getByRole('region', { name: 'Live scoreboard' })).getAllByRole('listitem').map((li) => li.textContent);

describe('ScoreReveal', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows the final board straight away with reduced motion', () => {
    render(<ScoreReveal players={players} gained={gained} meId={1} />);
    expect(names()[0]).toMatch(/^1AAnn \(you\)\+100160$/);
    expect(names()[1]).toMatch(/^2BBob\+0150$/);
  });

  it('animates from the old order to the new one, counting scores up', () => {
    setReducedMotion(false);
    render(<ScoreReveal players={players} gained={gained} meId={1} />);
    // Before: totals as they were before this round
    expect(names()[0]).toMatch(/^1BBob/);
    expect(names()[0]).toMatch(/150$/);
    expect(names()[1]).toMatch(/^2AAnn \(you\)\+100 ?60$/);

    act(() => vi.advanceTimersByTime(700));
    expect(names()[0]).toMatch(/^1AAnn/);
    act(() => vi.advanceTimersByTime(1500));
    expect(names()[0]).toMatch(/160$/);
    expect(screen.getByRole('region', { name: 'Live scoreboard' }).querySelector('.is-revealed')).not.toBeNull();
  });

  it("doesn't slide rows when only the board itself moved (e.g. the answer card appeared above it)", () => {
    setReducedMotion(false);
    // Positions: the whole board is 200px lower at reveal time, but rows keep their place in it.
    let shift = 0;
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function () {
      const li = this.tagName === 'LI' ? [...this.parentNode.children].indexOf(this) : 0;
      return { top: shift + li * 50 };
    });
    const animate = vi.fn();
    Element.prototype.animate = animate;
    const same = new Map([
      [1, { userId: 1, correct: true, points: 10 }],
      [2, { userId: 2, correct: true, points: 10 }],
    ]);
    render(<ScoreReveal players={players} gained={same} meId={1} />);
    shift = 200;
    act(() => vi.advanceTimersByTime(700));
    expect(animate).not.toHaveBeenCalled();
    delete Element.prototype.animate;
    rect.mockRestore();
  });
});
