import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/renderApp';
import { setToken } from '../api/token';
import { ApiError } from '../api/client';
import * as authApi from '../api/auth';
import * as leaderboardApi from '../api/leaderboard';

vi.mock('../api/auth', () => ({ login: vi.fn(), fetchMe: vi.fn(), logout: vi.fn() }));
vi.mock('../api/leaderboard', () => ({ fetchLeaderboard: vi.fn(), fetchXpLeaderboard: vi.fn(), saveMyState: vi.fn() }));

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
    const me = { ...entry(2, 1, 'Ann', 1200, 1, 3), next: { id: 2, name: 'Bob', score: 1500, gap: 301 } };
    leaderboardApi.fetchLeaderboard.mockResolvedValue({
      entries: [entry(1, 2, 'Bob', 1500, 2, 3), me, entry(2, 3, 'Chioma', 1200)],
      me,
    });
    leaderboardApi.fetchXpLeaderboard.mockResolvedValue({ period: 'weekly', resetsAt: null, entries: [], me: null });
    renderApp('/');
    await user.click(await screen.findByRole('link', { name: /Leaderboard/ }));

    expect(await screen.findByRole('heading', { name: 'Leaderboard' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Points' }));
    expect(screen.getByRole('tab', { name: 'Points' })).toHaveAttribute('aria-selected', 'true');
    const rows = within(await screen.findByRole('region', { name: 'Top players' })).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Bob2 wins · 3 matches1,500');
    expect(rows[1]).toHaveTextContent('Ann (you)');
    expect(rows[1]).toHaveClass('is-me');
    expect(rows[2]).toHaveTextContent('Chioma0 wins · 1 match1,200'); // ties share a rank
    // In the list: my row is highlighted and carries the gap; no big rank card.
    expect(rows[1]).toHaveAttribute('aria-current', 'true');
    expect(within(rows[1]).getByText('301 points to pass Bob')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Your rank' })).not.toBeInTheDocument();
  });

  it('shows the rank card only when my row is not in the list', async () => {
    const me = { ...entry(51, 1, 'Ann', 90, 0, 1), next: { id: 9, name: 'Dayo', score: 100, gap: 11 } };
    leaderboardApi.fetchLeaderboard.mockResolvedValue({ entries: [entry(1, 2, 'Bob', 1500, 2, 3)], me });
    renderApp('/leaderboard?board=points');

    const mine = within(await screen.findByRole('region', { name: 'Your rank' }));
    expect(mine.getByText("You're 51st")).toBeInTheDocument();
    expect(mine.getByLabelText('Total points 90')).toBeInTheDocument();
    expect(mine.getByText('11 points to pass Dayo')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Top players' })).queryByText(/\(you\)/)).not.toBeInTheDocument();
  });

  it('shows an empty board and an unranked player', async () => {
    leaderboardApi.fetchLeaderboard.mockResolvedValue({ entries: [], me: null });
    renderApp('/leaderboard?board=points');
    expect(await screen.findByText('No finished matches yet. Play one to get on the board!')).toBeInTheDocument();
    expect(screen.getByText('Not ranked yet')).toBeInTheDocument();
  });

  it('shows an error with a retry', async () => {
    const user = userEvent.setup();
    leaderboardApi.fetchLeaderboard
      .mockRejectedValueOnce(new ApiError('Too many requests.', 429))
      .mockResolvedValueOnce({ entries: [entry(1, 1, 'Ann', 300)], me: entry(1, 1, 'Ann', 300) });
    renderApp('/leaderboard?board=points');
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many requests.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Ann (you)')).toBeInTheDocument();
  });

  it('shows guests the sign-up prompt on 403 account_required', async () => {
    authApi.fetchMe.mockResolvedValue({ id: 12, name: 'Sam', is_guest: true });
    leaderboardApi.fetchLeaderboard.mockRejectedValue(new ApiError('Sign up to use this feature.', 403, undefined, 'account_required'));
    renderApp('/leaderboard?board=points');
    const prompt = within(await screen.findByRole('region', { name: 'Save your score' }));
    expect(prompt.getByRole('heading', { name: 'Sign up to get on the leaderboard' })).toBeInTheDocument();
    expect(prompt.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/signup');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('opens on the weekly XP board, with levels, my rank and the reset time', async () => {
    const xpRow = (rank, id, name, xp, level) => ({ rank, id, name, xp, level, inScope: true, next: null });
    leaderboardApi.fetchXpLeaderboard.mockResolvedValue({
      period: 'weekly',
      resetsAt: Date.parse('2026-12-27T23:00:00Z'),
      entries: [xpRow(1, 2, 'Bob', 900, 4), xpRow(2, 1, 'Ann', 640, 3)],
      me: { ...xpRow(2, 1, 'Ann', 640, 3), next: { id: 2, name: 'Bob', score: 900, gap: 261 } },
    });
    renderApp('/leaderboard');

    expect(await screen.findByRole('tab', { name: 'This week' })).toHaveAttribute('aria-selected', 'true');
    const rows = within(await screen.findByRole('region', { name: 'Top players' })).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('BobLevel 4⭐ 900');
    expect(rows[1]).toHaveTextContent('Ann (you)Level 3261 stars to pass Bob⭐ 640');
    expect(rows[1]).toHaveClass('is-me');
    expect(screen.queryByRole('region', { name: 'Your rank' })).not.toBeInTheDocument();
    expect(screen.getByText(/Stars earned this week · resets/)).toBeInTheDocument();
    expect(leaderboardApi.fetchXpLeaderboard).toHaveBeenCalledWith('weekly', { state: null });
    expect(leaderboardApi.fetchLeaderboard).not.toHaveBeenCalled();
  });

  it('switches to the all-time XP board, and shows me unranked until I have XP', async () => {
    const user = userEvent.setup();
    leaderboardApi.fetchXpLeaderboard.mockImplementation(async (period) => ({
      period,
      resetsAt: null,
      entries: period === 'weekly' ? [] : [{ rank: 1, id: 2, name: 'Bob', xp: 5000, level: 8 }],
      me: { rank: null, id: 1, name: 'Ann', xp: 0, level: 1 },
    }));
    renderApp('/leaderboard');
    expect(await screen.findByText('Nobody has earned stars this week yet. Play a match to top the board!')).toBeInTheDocument();
    expect(screen.getByText('Not ranked yet')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'All time' }));
    expect(await screen.findByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('Earn stars to get on the board.')).toBeInTheDocument();
    expect(leaderboardApi.fetchXpLeaderboard).toHaveBeenLastCalledWith('all-time', { state: null });
  });

  it('asks guests to sign up to save their XP', async () => {
    authApi.fetchMe.mockResolvedValue({ id: 12, name: 'Sam', is_guest: true });
    leaderboardApi.fetchXpLeaderboard.mockRejectedValue(new ApiError('Sign up to use this feature.', 403, undefined, 'account_required'));
    renderApp('/leaderboard');
    const prompt = within(await screen.findByRole('region', { name: 'Save your score' }));
    expect(prompt.getByRole('heading', { name: 'Sign up to save your stars' })).toBeInTheDocument();
  });

  it('shows today\'s board, and says when you are on top', async () => {
    const user = userEvent.setup();
    leaderboardApi.fetchXpLeaderboard.mockResolvedValue({
      period: 'today',
      resetsAt: Date.parse('2026-12-24T23:00:00Z'),
      entries: [{ rank: 1, id: 1, name: 'Ann', xp: 150, level: 2 }],
      me: { rank: 1, id: 1, name: 'Ann', xp: 150, level: 2, inScope: true, next: null },
    });
    renderApp('/leaderboard');
    await user.click(await screen.findByRole('tab', { name: 'Today' }));

    expect(await screen.findByText("You're on top!")).toBeInTheDocument();
    expect(screen.getByText(/Stars earned today · resets/)).toBeInTheDocument();
    expect(leaderboardApi.fetchXpLeaderboard).toHaveBeenLastCalledWith('today', { state: null });
  });

  it('asks for a state once, saves it, then shows that state\'s board', async () => {
    const user = userEvent.setup();
    leaderboardApi.fetchXpLeaderboard.mockImplementation(async (period, filter) => ({
      period,
      resetsAt: null,
      entries: filter?.state === 'lagos' ? [{ rank: 1, id: 1, name: 'Ann', xp: 90, level: 2 }] : [],
      me: { rank: filter?.state === 'lagos' ? 1 : null, id: 1, name: 'Ann', xp: 90, level: 2, inScope: true, next: null },
    }));
    leaderboardApi.saveMyState.mockResolvedValue({ id: 1, name: 'Ann', state: 'lagos' });
    renderApp('/leaderboard');

    await user.click(await screen.findByRole('button', { name: 'My state' }));
    expect(screen.getByText('Pick a state to see its board.')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Pick your state'), 'lagos');
    expect(await screen.findByText('Ann (you)')).toBeInTheDocument();
    expect(leaderboardApi.fetchXpLeaderboard).toHaveBeenLastCalledWith('weekly', { state: 'lagos' });

    await user.click(screen.getByRole('button', { name: 'Set Lagos as my state' }));
    expect(leaderboardApi.saveMyState).toHaveBeenCalledWith('lagos');
    expect(await screen.findByText('Your state: Lagos')).toBeInTheDocument();
  });

  it('shows the friends board, and a challenge button when only I am on it', async () => {
    const user = userEvent.setup();
    leaderboardApi.fetchXpLeaderboard.mockResolvedValue({
      period: 'weekly',
      resetsAt: null,
      entries: [{ rank: 1, id: 1, name: 'Ann', xp: 40, level: 1 }],
      me: { rank: 1, id: 1, name: 'Ann', xp: 40, level: 1, inScope: true, next: null },
    });
    renderApp('/leaderboard');
    await user.click(await screen.findByRole('button', { name: 'Friends' }));

    expect(await screen.findByText('Play a room or a challenge with someone to see them here.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Challenge a friend' })).toHaveAttribute('href', '/solo');
    expect(screen.getByText('Ann (you)')).toBeInTheDocument();
    expect(leaderboardApi.fetchXpLeaderboard).toHaveBeenLastCalledWith('weekly', { friends: true });
    expect(screen.getByRole('button', { name: 'Friends' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('takes "Challenge a friend" to solo, which says how the link is made', async () => {
    const user = userEvent.setup();
    leaderboardApi.fetchXpLeaderboard.mockResolvedValue({ period: 'weekly', resetsAt: null, entries: [], me: { rank: null, id: 1, name: 'Ann', xp: 0, level: 1, inScope: true, next: null } });
    renderApp('/leaderboard?scope=friends');

    await user.click(await screen.findByRole('link', { name: 'Challenge a friend' }));
    expect(await screen.findByText('Finish a game, then send your challenge link.')).toBeInTheDocument();
  });
});
