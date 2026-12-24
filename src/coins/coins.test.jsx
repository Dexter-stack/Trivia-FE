import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BuyFreeze from './BuyFreeze';
import { ApiError } from '../api/client';

describe('BuyFreeze', () => {
  const streak = { current: 4, best: 4, freezes: 1, freezesMax: 2, freezePrice: 100 };

  it('buys a freeze while below the most allowed', async () => {
    const buy = vi.fn().mockResolvedValue({ coins: 20, freezes: 2, freezesMax: 2 });
    const onBought = vi.fn();
    render(<BuyFreeze streak={streak} coins={120} buy={buy} onBought={onBought} />);

    await userEvent.click(screen.getByRole('button', { name: /Buy a freeze for 100 coins/ }));

    expect(buy).toHaveBeenCalledWith(100);
    expect(onBought).toHaveBeenCalledWith({ coins: 20, freezes: 2, freezesMax: 2 });
    expect(screen.getByRole('status')).toHaveTextContent('Freeze bought');
  });

  it('is disabled when short of coins, and hidden at the maximum', () => {
    const { rerender } = render(<BuyFreeze streak={streak} coins={50} buy={vi.fn()} onBought={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Buy a freeze/ })).toBeDisabled();

    rerender(<BuyFreeze streak={{ ...streak, freezes: 2 }} coins={500} buy={vi.fn()} onBought={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Buy a freeze/ })).not.toBeInTheDocument();
  });

  it('says why a purchase was refused', async () => {
    const buy = vi.fn().mockRejectedValue(new ApiError('x', 422, undefined, 'not_enough_coins'));
    render(<BuyFreeze streak={streak} coins={null} buy={buy} onBought={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Buy a freeze/ }));
    expect(screen.getByRole('status')).toHaveTextContent('Not enough coins yet.');
  });
});
