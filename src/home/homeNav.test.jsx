import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { AuthProvider } from '../auth/AuthContext';
import { setToken } from '../api/token';
import * as authApi from '../api/auth';
import WeeklyRankCard from './WeeklyRankCard';
import BottomNav, { isTabScreen } from '../components/BottomNav';
import TopBar from '../components/TopBar';
import ProfileScreen from '../screens/ProfileScreen';
import { toXpProfile } from '../xp/xp';

vi.mock('../api/auth', () => ({ login: vi.fn(), fetchMe: vi.fn(), logout: vi.fn().mockResolvedValue() }));

const XP = toXpProfile({ eligible: true, total_xp: 1250, level: 4, xp_into_level: 350, xp_for_next_level: 700, rank_title: 'Learner', next_rank: { title: 'Sharp', level: 6, xp: 2500 } });
const ACCOUNT = { id: 1, name: 'Ada Lovelace', xp: XP };
const GUEST = { id: 9, name: 'Sam', is_guest: true };

const board = (me) => ({ period: 'weekly', entries: [], me });

function renderAt(path, ui, me = ACCOUNT) {
  authApi.fetchMe.mockResolvedValue(me);
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>{ui}</AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => setToken('tok'));
afterEach(() => {
  setToken(null);
  document.body.className = '';
});

describe('weekly rank card', () => {
  const renderCard = (props) =>
    render(
      <MemoryRouter>
        <WeeklyRankCard {...props} />
      </MemoryRouter>,
    );

  it('shows my rank and the stars to pass the next player, linking to the weekly board', async () => {
    renderCard({ load: vi.fn().mockResolvedValue(board({ rank: 12, xp: 300, next: { user_id: 4, name: 'Tobi', xp: 420, gap: 120 } })) });
    const card = await screen.findByRole('link', { name: '#12 this week. 120 stars to pass Tobi. Open the leaderboard' });
    expect(card).toHaveAttribute('href', '/leaderboard?board=weekly');
  });

  it("says I'm on top when nobody is above me", async () => {
    renderCard({ load: vi.fn().mockResolvedValue(board({ rank: 1, xp: 900, next: null })) });
    expect(await screen.findByText("You're on top!")).toBeInTheDocument();
    expect(screen.getByText('#1 this week')).toBeInTheDocument();
  });

  it('asks for a game when I have no rank yet', async () => {
    renderCard({ load: vi.fn().mockResolvedValue(board({ rank: null, xp: 0, next: null })) });
    expect(await screen.findByRole('link', { name: "Play a game to join this week's board. Open the leaderboard" })).toBeInTheDocument();
  });

  it('stays hidden when the board fails to load', async () => {
    const load = vi.fn().mockRejectedValue(new Error('down'));
    renderCard({ load });
    await waitFor(() => expect(load).toHaveBeenCalled());
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('offers guests a sign-up, without asking for the board', () => {
    const load = vi.fn();
    renderCard({ guest: true, load });
    expect(screen.getByRole('link', { name: /Sign up to get a weekly rank/ })).toHaveAttribute('href', '/signup');
    expect(load).not.toHaveBeenCalled();
  });
});

describe('bottom bar', () => {
  it('knows the tab screens', () => {
    expect(isTabScreen('/')).toBe(true);
    expect(isTabScreen('/', '?pin=ABC123')).toBe(false);
    expect(isTabScreen('/leaderboard')).toBe(true);
    expect(isTabScreen('/profile')).toBe(true);
    for (const path of ['/solo', '/daily', '/room/ABC123', '/c/XYZ', '/competitions', '/practice', '/admin']) {
      expect(isTabScreen(path)).toBe(false);
    }
  });

  it('shows Home, Leaderboard and Profile on a tab screen, marking the current one', async () => {
    renderAt('/leaderboard', <BottomNav />);
    const nav = within(await screen.findByRole('navigation', { name: 'Main' }));
    expect(nav.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    expect(nav.getByRole('link', { name: 'Leaderboard' })).toHaveAttribute('aria-current', 'page');
    expect(nav.getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/profile');
    expect(document.body).toHaveClass('has-tabs');
  });

  it('hides during a game', async () => {
    renderAt('/room/ABC123', <BottomNav />);
    await waitFor(() => expect(authApi.fetchMe).toHaveBeenCalled());
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
    expect(document.body).not.toHaveClass('has-tabs');
  });

  it('shows for guests too', async () => {
    renderAt('/', <BottomNav />, GUEST);
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });

  it('is gone for signed-out visitors on the landing page', async () => {
    setToken(null);
    renderAt('/', <BottomNav />);
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
  });

  it('leaves mute out of the header on tab screens, and keeps it in games', async () => {
    const { unmount } = renderAt('/leaderboard', <TopBar />);
    expect(await screen.findByRole('button', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mute sound' })).not.toBeInTheDocument();
    unmount();
    renderAt('/solo', <TopBar />);
    expect(await screen.findByRole('button', { name: 'Mute sound' })).toBeInTheDocument();
  });
});

describe('profile', () => {
  const api = (overrides = {}) => ({
    wallet: vi.fn().mockResolvedValue({ coins: 40, dailyLogin: { amount: 10, claimedToday: true }, prices: {} }),
    daily: vi.fn().mockResolvedValue({ streak: { current: 3, best: 8 } }),
    badges: vi.fn().mockResolvedValue([{ kind: 'competition_winner', competition: 'UNI24', label: 'Winner: Campus Cup' }]),
    ...overrides,
  });

  it('shows my level, stars, coins, streak, badges and the links', async () => {
    const fake = api();
    renderAt('/profile', <ProfileScreen api={fake} />);
    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '350');
    expect(screen.getByText('Sharp')).toBeInTheDocument();
    const stats = within(screen.getByRole('list', { name: 'Your stats' }));
    expect(stats.getByText('⭐ 1,250')).toBeInTheDocument();
    expect(await stats.findByText('🪙 40')).toBeInTheDocument();
    expect(await stats.findByText('🔥 3')).toBeInTheDocument();
    expect(stats.getByText('best 8')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Winner: Campus Cup' })).toHaveAttribute('href', '/competitions/UNI24');
    const more = within(screen.getByRole('navigation', { name: 'More' }));
    expect(more.getByRole('link', { name: 'Competitions' })).toHaveAttribute('href', '/competitions');
    expect(more.getByRole('link', { name: 'Offline practice' })).toHaveAttribute('href', '/practice');
    expect(more.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('links admins to the admin area', async () => {
    renderAt('/profile', <ProfileScreen api={api()} />, { ...ACCOUNT, is_admin: true });
    expect(await screen.findByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin');
  });

  it('gives guests the sign-up prompt and asks the server for nothing', async () => {
    const fake = api();
    renderAt('/profile', <ProfileScreen api={fake} />, GUEST);
    expect(await screen.findByRole('heading', { name: 'Sam' })).toBeInTheDocument();
    expect(screen.getByText('Playing as a guest')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sign up to save your progress' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Your stats' })).not.toBeInTheDocument();
    expect(fake.wallet).not.toHaveBeenCalled();
    expect(fake.daily).not.toHaveBeenCalled();
    expect(fake.badges).not.toHaveBeenCalled();
  });

  it('logs out to the front page', async () => {
    const user = userEvent.setup();
    renderAt(
      '/profile',
      <Routes>
        <Route path="/profile" element={<ProfileScreen api={api()} />} />
        <Route path="/" element={<p>Front page</p>} />
      </Routes>,
    );
    await user.click(await screen.findByRole('button', { name: 'Log out' }));
    expect(await screen.findByText('Front page')).toBeInTheDocument();
    expect(authApi.logout).toHaveBeenCalled();
  });
});
