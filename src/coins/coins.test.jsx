import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CoinCard from './CoinCard';
import BuyFreeze from './BuyFreeze';
import { ApiError } from '../api/client';

const WALLET = { coins: 40, dailyLogin: { amount: 10, claimedToday: false }, prices: { firstTile: 30, eliminate: 15, streakFreeze: 100 } };

describe('CoinCard', () => {
  it('shows the balance and collects today\'s coins once', async () => {
    const api = {
      load: vi.fn().mockResolvedValue(WALLET),
      claim: vi.fn().mockResolvedValue({ ...WALLET, coins: 50, earned: 10, dailyLogin: { amount: 10, claimedToday: true } }),
    };
    const onCoins = vi.fn();
    render(<CoinCard api={api} onCoins={onCoins} />);

    expect(await screen.findByText('40')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Collect 10 coins' }));

    expect(await screen.findByText('Collected today ✓')).toBeInTheDocument();
    expect(screen.getByText('50')).toBeInTheDocument();
    expect(onCoins).toHaveBeenCalledWith(50);
  });

  it('stays hidden when the wallet cannot load', async () => {
    const api = { load: vi.fn().mockRejectedValue(new Error('offline')), claim: vi.fn() };
    const { container } = render(<CoinCard api={api} />);
    await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
  });
});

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
