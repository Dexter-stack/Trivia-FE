import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { AuthProvider } from '../auth/AuthContext';
import HomeScreen from '../screens/HomeScreen';
import { setToken } from '../api/token';
import * as authApi from '../api/auth';
import { toDaily } from '../api/daily';
import { toXpProfile } from '../xp/xp';

vi.mock('../api/auth', () => ({ login: vi.fn(), fetchMe: vi.fn(), logout: vi.fn() }));

const XP = { eligible: true, total_xp: 1250, level: 4, xp_into_level: 350, xp_for_next_level: 700, rank_title: 'Learner', next_rank: { title: 'Sharp', level: 6, xp: 2500 } };
// What the auth API returns: the profile already mapped.
const ACCOUNT = { id: 1, name: 'Ada Lovelace', xp: toXpProfile(XP) };
const WALLET = { coins: 40, dailyLogin: { amount: 10, claimedToday: false }, prices: { firstTile: 30, eliminate: 15, streakFreeze: 100 } };

function day({ finished = false, streak = 3 } = {}) {
  return toDaily({
    data: {
      number: 7,
      date: '2026-12-24',
      puzzle: { mode: 'target_word', category: 'X', slots: 1, tiles: [{ id: 'a', type: 'emoji', value: '🌞' }] },
      me: { tries_used: finished ? 1 : 0, tries_max: 3, tries_left: finished ? 2 : 3, solved: finished, finished, eligible: true },
      streak: { current: streak, best: streak, freezes: 1, freezes_max: 2, played_today: finished },
      result: null,
    },
  });
}

function fakeApi({ wallet = WALLET, today = day() } = {}) {
  return {
    daily: vi.fn().mockResolvedValue(today),
    wallet: vi.fn().mockResolvedValue(wallet),
    claim: vi.fn().mockResolvedValue({ ...wallet, coins: wallet.coins + 10, earned: 10, dailyLogin: { amount: 10, claimedToday: true } }),
  };
}

async function renderHome(api, me = ACCOUNT) {
  authApi.fetchMe.mockResolvedValue(me);
  render(
    <MemoryRouter>
      <AuthProvider>
        <HomeScreen api={api} />
      </AuthProvider>
    </MemoryRouter>,
  );
  await screen.findByText(/^Hi, /);
}

beforeEach(() => setToken('tok'));
afterEach(() => setToken(null));

describe('home', () => {
  it('greets by first name and shows the slim stats row', async () => {
    await renderHome(fakeApi());

    expect(screen.getByText('Hi, Ada')).toBeInTheDocument();
    const stats = within(screen.getByRole('region', { name: 'Your stats' }));
    expect(stats.getByText('Lv 4')).toBeInTheDocument();
    expect(stats.getByText('Learner')).toBeInTheDocument();
    expect(await stats.findByRole('button', { name: /40 coins/ })).toBeInTheDocument();
    expect(await stats.findByLabelText('3-day streak')).toBeInTheDocument();
    expect(stats.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '350');
    // The level bar says how many stars are left.
    expect(stats.getByText('350 ⭐ to level 5')).toBeInTheDocument();
    // Play solo first (with its subtitle), then Host and Join side by side.
    const play = within(screen.getByRole('navigation', { name: 'Play' }));
    expect(play.getByRole('link', { name: 'Play solo, solve at your own pace' })).toHaveAttribute('href', '/solo');
    expect(play.getByRole('button', { name: 'Host a match' })).toBeInTheDocument();
    expect(play.getByRole('button', { name: 'Join with code' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument(); // it lives in settings
    // Sound is in Settings, not in Home's header.
    expect(screen.queryByRole('button', { name: 'Mute sound' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
  });

  it('collects today\'s coins from the row, then hides the button', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    await renderHome(api);

    const stats = within(screen.getByRole('region', { name: 'Your stats' }));
    await user.click(await stats.findByRole('button', { name: 'Collect 10 coins' }));
    expect(api.claim).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('button', { name: /50 coins/ })).toBeInTheDocument();
    expect(stats.queryByRole('button', { name: /Collect/ })).not.toBeInTheDocument();
  });

  it('opens the level sheet and the coins sheet, and closes them with Escape', async () => {
    const user = userEvent.setup();
    await renderHome(fakeApi());

    const levelChip = screen.getByRole('button', { name: /^Level 4, Learner/ });
    await user.click(levelChip);
    const level = within(screen.getByRole('dialog', { name: 'Level 4 · Learner' }));
    expect(level.getByText('350')).toBeInTheDocument(); // stars to level 5
    expect(level.getByText('1,250')).toBeInTheDocument();
    expect(level.getByText('Sharp')).toBeInTheDocument();
    expect(level.getByRole('link', { name: 'Star leaderboard' })).toHaveAttribute('href', '/leaderboard?board=weekly');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(levelChip).toHaveFocus();

    await user.click(await screen.findByRole('button', { name: /40 coins/ }));
    const coins = within(screen.getByRole('dialog', { name: 'Coins' }));
    expect(coins.getByText(/First tile in solo/)).toBeInTheDocument();
    expect(coins.getByText(/A streak freeze/)).toBeInTheDocument();
    expect(coins.getByText('Coins never change your stars or your rank.')).toBeInTheDocument();
    await user.click(coins.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps focus inside a sheet', async () => {
    const user = userEvent.setup();
    await renderHome(fakeApi());
    await user.click(screen.getByRole('button', { name: /^Level 4/ }));
    const dialog = screen.getByRole('dialog');

    for (let i = 0; i < 4; i++) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement);
    }
  });

  it("shows Play today's puzzle while the daily is not done", async () => {
    await renderHome(fakeApi());
    const card = within(await screen.findByRole('region', { name: "Today's puzzle" }));
    expect(card.getByRole('link', { name: "Play today's puzzle" })).toHaveAttribute('href', '/daily');
  });

  it('shows See result and Share once the daily is done, and loads the next one when it comes out', async () => {
    const api = fakeApi({ today: { ...day({ finished: true }), resetsAt: Date.now() - 1000 } });
    api.daily.mockResolvedValueOnce({ ...day({ finished: true }), resetsAt: Date.now() - 1000 }).mockResolvedValue(day());
    await renderHome(api);
    expect(await screen.findByRole('link', { name: "Play today's puzzle" })).toBeInTheDocument();
    expect(api.daily).toHaveBeenCalledTimes(2);
  });

  it('keeps the streak in the stats row, off the done daily card', async () => {
    await renderHome(fakeApi({ today: day({ finished: true }) }));
    const card = within(await screen.findByRole('region', { name: "Today's puzzle" }));
    expect(card.getByRole('link', { name: 'See result' })).toBeInTheDocument();
    expect(card.getByRole('button', { name: 'Share' })).toBeInTheDocument();
    expect(card.queryByText(/🔥/)).not.toBeInTheDocument();
    expect(await screen.findByLabelText('3-day streak')).toBeInTheDocument();
  });

  it('hides account stats for guests, and never asks for coins', async () => {
    const api = fakeApi();
    await renderHome(api, { id: 12, name: 'Sam', is_guest: true });

    expect(screen.queryByRole('region', { name: 'Your stats' })).not.toBeInTheDocument();
    expect(screen.getByText(/to save your stars, coins and streak/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Join with code' })).toHaveAttribute('href', '/join');
    expect(screen.getByRole('link', { name: /Sign up to get a weekly rank/ })).toHaveAttribute('href', '/signup');
    expect(api.wallet).not.toHaveBeenCalled();
  });
});
