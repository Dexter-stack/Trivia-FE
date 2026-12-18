import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import Countdown from './Countdown';

afterEach(() => vi.useRealTimers());

describe('Countdown', () => {
  it('counts down to the server deadline, corrected by the clock offset, then fires once', () => {
    vi.useFakeTimers();
    const now = Date.now();
    const onTimeUp = vi.fn();
    // Server clock is 2s ahead of the device: 5s by the server = 3s left here.
    const round = { startsAt: now - 1000, endsAt: now + 5000, clockOffset: 2000 };
    render(<Countdown round={round} onTimeUp={onTimeUp} />);

    expect(screen.getByRole('timer')).toHaveTextContent('3');
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByRole('timer')).toHaveTextContent('2');
    expect(onTimeUp).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByRole('timer')).toHaveTextContent('0');
    expect(onTimeUp).toHaveBeenCalledTimes(1);
  });
});
