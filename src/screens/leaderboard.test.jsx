import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/renderApp';
import { setToken } from '../api/token';
import { ApiError } from '../api/client';
import * as authApi from '../api/auth';
import * as leaderboardApi from '../api/leaderboard';

vi.mock('../api/auth', () => ({ login: vi.fn(), fetchMe: vi.fn(), logout: vi.fn() }));
vi.mock('../api/leaderboard', () => ({ fetchLeaderboard: vi.fn() }));

const entry = (rank, id, name, totalPoints, wins = 0, matchesPlayed = 1) => ({
  rank, id, name, totalPoints, wins, matchesPlayed, bestScore: totalPoints,
});

beforeEach(() => {
  vi.clearAllMocks();
  setToken('tok');
  authApi.fetchMe.mockResolvedValue({ id: 1, name: 'Ann' });
});
afterEach(() => setToken(null));

describe('leaderboard screen', () => {
  it('opens from home and lists ranked players, highlighting me', async () => {
    const user = userEvent.setup();
    const me = entry(2, 1, 'Ann', 1200, 1, 3);
    leaderboardApi.fetchLeaderboard.mockResolvedValue({
      entries: [entry(1, 2, 'Bob', 1500, 2, 3), me, entry(2, 3, 'Chioma', 1200)],
      me,
    });
    renderApp('/');
    await user.click(await screen.findByRole('link', { name: /Leaderboard/ }));

    expect(await screen.findByRole('heading', { name: 'Leaderboard' })).toBeInTheDocument();
    const rows = within(await screen.findByRole('region', { name: 'Top players' })).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Bob2 wins · 3 matches1,500');
    expect(rows[1]).toHaveTextContent('Ann (you)');
    expect(rows[1]).toHaveClass('is-me');
    expect(rows[2]).toHaveTextContent('Chioma0 wins · 1 match1,200'); // ties share a rank
    const mine = within(screen.getByRole('region', { name: 'Your rank' }));
    expect(mine.getByText("You're 2nd")).toBeInTheDocument();
    expect(mine.getByLabelText('Total points 1200')).toBeInTheDocument();
  });

  it('shows an empty board and an unranked player', async () => {
    leaderboardApi.fetchLeaderboard.mockResolvedValue({ entries: [], me: null });
    renderApp('/leaderboard');
    expect(await screen.findByText('No finished matches yet. Play one to get on the board!')).toBeInTheDocument();
    expect(screen.getByText('Not ranked yet')).toBeInTheDocument();
  });

  it('shows an error with a retry', async () => {
    const user = userEvent.setup();
    leaderboardApi.fetchLeaderboard
      .mockRejectedValueOnce(new ApiError('Too many requests.', 429))
      .mockResolvedValueOnce({ entries: [entry(1, 1, 'Ann', 300)], me: entry(1, 1, 'Ann', 300) });
    renderApp('/leaderboard');
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many requests.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText("You're 1st")).toBeInTheDocument();
  });

  it('shows guests the sign-up prompt on 403 account_required', async () => {
    authApi.fetchMe.mockResolvedValue({ id: 12, name: 'Sam', is_guest: true });
    leaderboardApi.fetchLeaderboard.mockRejectedValue(new ApiError('Sign up to use this feature.', 403, undefined, 'account_required'));
    renderApp('/leaderboard');
    const prompt = within(await screen.findByRole('region', { name: 'Save your score' }));
    expect(prompt.getByRole('heading', { name: 'Sign up to get on the leaderboard' })).toBeInTheDocument();
    expect(prompt.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/signup');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });
});
