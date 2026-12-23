import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BossBanner, FeverBadge, heatOf } from './Fever';
import { feverOf, initialRoomState, roomReducer } from './roomReducer';

describe('fever', () => {
  it('heats up with fast solves and the server multiplier', () => {
    expect(heatOf(null)).toBe(0);
    expect(heatOf({ fastStreak: 0, multiplier: 1 })).toBe(0);
    expect(heatOf({ fastStreak: 2, multiplier: 1 })).toBe(1);
    expect(heatOf({ fastStreak: 3, multiplier: 2 })).toBe(2);
    expect(heatOf({ fastStreak: 6, multiplier: 3 })).toBe(3);
  });

  it('labels the heat', () => {
    const { rerender } = render(<FeverBadge fever={{ fastStreak: 1, multiplier: 1 }} />);
    expect(screen.getByText('1 fast in a row')).toBeInTheDocument();
    rerender(<FeverBadge fever={{ fastStreak: 5, multiplier: 3 }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Fever ×3');
    rerender(<FeverBadge fever={null} />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('keeps each player fever from RoundEnded across the next round, and the snapshot as a fallback', () => {
    const room = { code: 'ABC234', status: 'playing', players: [] };
    let state = { ...initialRoomState, phase: 'round', room, round: { number: 1 }, myFever: { fastStreak: 2, multiplier: 1 } };
    expect(feverOf(state, 1)).toEqual({ fastStreak: 2, multiplier: 1 });

    const entries = [{ userId: 1, fever: { fastStreak: 3, multiplier: 2 } }, { userId: 2, fever: null }];
    state = roomReducer(state, { type: 'ROUND_ENDED', round: 1, results: [], xp: { scope: 1, entries } });
    state = roomReducer(state, { type: 'ROUND_STARTED', round: { number: 2 } });
    expect(feverOf(state, 1)).toEqual({ fastStreak: 3, multiplier: 2 });
    expect(feverOf(state, 2)).toBeNull();
  });
});

describe('boss banner', () => {
  it('shows only on boss rounds', () => {
    const { rerender } = render(<BossBanner round={{ isBoss: false }} />);
    expect(screen.queryByText('Boss round')).not.toBeInTheDocument();
    rerender(<BossBanner round={{ isBoss: true }} />);
    expect(screen.getByText('Boss round')).toBeInTheDocument();
  });
});
