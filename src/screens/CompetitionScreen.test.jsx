import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import CompetitionScreen from './CompetitionScreen';
import CompetitionsScreen from './CompetitionsScreen';
import { AuthProvider } from '../auth/AuthContext';
import { toCompetition } from '../api/competitions';
import { toChallengeRound, toOutcome } from '../api/challenges';
import { setToken } from '../api/token';
import { ApiError } from '../api/client';
import { competitionShareText, countdown, needsText } from '../competition/competitionFormat';
import { fetchMe } from '../api/auth';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), googleSignIn: vi.fn(), fetchMe: vi.fn(), logout: vi.fn() }));

const HOUR = 3_600_000;
const groups = [
  { id: 1, type: 'university', name: 'Unilag', full_name: 'Unilag' },
  { id: 2, type: 'university', name: 'UI', full_name: 'UI' },
];

function serverCompetition({ me = null, status = 'live', focus = null, ...rest } = {}) {
  const now = Date.now();
  return {
    data: {
      code: 'CUP123',
      name: 'Campus Cup',
      type: 'university',
      status,
      starts_at: new Date(now - HOUR).toISOString(),
      ends_at: new Date(now + 2 * HOUR).toISOString(),
      server_time: new Date(now).toISOString(),
      prize: '₦50,000 for the winning school',
      sponsor: { name: 'Acme', logo_url: null },
      winner: null,
      url: 'https://play.example.com/competitions/CUP123',
      categories: ['Test'],
      puzzles: 2,
      seconds: 30,
      top_n: 10,
      min_players: 5,
      results_final: false,
      cancelled_reason: null,
      groups,
      table: [
        { group: groups[0], rank: 1, score: 950, time_ms: 80_000, players: 6, qualified: true, needs: 0 },
        { group: groups[1], rank: null, score: 300, time_ms: 40_000, players: 2, qualified: false, needs: 3 },
      ],
      focus,
      me,
      ...rest,
    },
  };
}

const meEntry = (over = {}) => ({
  is_guest: false,
  group: null,
  locked: false,
  disqualified: false,
  counted: true,
  not_counted: null,
  score: null,
  play: null,
  invite_url: null,
  badge: null,
  ...over,
});

function serverRound(number) {
  const now = Date.now();
  return {
    number,
    is_boss: false,
    starts_at: new Date(now).toISOString(),
    ends_at: new Date(now + 30_000).toISOString(),
    server_time: new Date(now).toISOString(),
    puzzle: {
      mode: 'target_word',
      category: 'Test',
      prompt: null,
      slots: 2,
      tiles: [
        { id: 'w', type: 'letter', value: 'W' },
        { id: 'ear', type: 'emoji', value: '👂' },
        { id: 'bee', type: 'emoji', value: '🐝' },
      ],
    },
  };
}

const answer = { text: 'WEAR', tile_ids: ['w', 'ear'], explanation: 'W + EAR.', fun_fact: null };
const c = (over) => toCompetition(serverCompetition(over));

function renderAt(api, path = '/competitions/CUP123') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route path="/competitions/:code" element={<CompetitionScreen api={api} />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

function signIn(user = { id: 7, name: 'Ada', is_admin: false, is_guest: false }) {
  setToken('token');
  fetchMe.mockResolvedValue(user);
}

beforeEach(() => fetchMe.mockReset());
afterEach(() => setToken(null));

describe('competition page', () => {
  it('shows the details, a countdown and the table, and asks signed-out visitors to log in', async () => {
    const api = { load: vi.fn().mockResolvedValue(c()) };
    renderAt(api);

    expect(await screen.findByRole('heading', { name: 'Campus Cup' })).toBeInTheDocument();
    expect(screen.getByText('Live')).toBeInTheDocument();
    expect(screen.getByRole('timer')).toHaveTextContent(/^Ends in (1h 5\d|2h 00)m$/);
    expect(screen.getByText('🎁 ₦50,000 for the winning school')).toBeInTheDocument();
    expect(screen.getByText('Sponsored by Acme')).toBeInTheDocument();
    expect(screen.getByText(/Each group's top 10 scores count; a group needs 5 players to win/)).toBeInTheDocument();

    const table = within(screen.getByRole('region', { name: 'Group table' }));
    expect(table.getByText('needs 3 more players')).toBeInTheDocument();
    expect(table.getByText('6 players')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(api.load).toHaveBeenCalledWith('CUP123', { group: null });
  });

  it('preselects the invite link\'s group and shows its top players', async () => {
    signIn();
    const focus = { group: groups[1], rank: null, score: 300, time_ms: 40_000, players: 2, qualified: false, needs: 3, top: [{ rank: 1, user_id: 4, name: 'Tobi', points: 180, solved: 2, time_ms: 20_000 }] };
    const api = { load: vi.fn().mockResolvedValue(c({ me: meEntry(), focus })), choose: vi.fn().mockResolvedValue(c({ me: meEntry({ group: groups[1] }) })) };
    const user = userEvent.setup();
    renderAt(api, '/competitions/CUP123?group=2');

    const top = within(await screen.findByRole('region', { name: 'Top players: UI' }));
    expect(top.getByText('Tobi')).toBeInTheDocument();
    expect(top.getByText(/needs 3 more players/)).toBeInTheDocument();
    expect(api.load).toHaveBeenCalledWith('CUP123', { group: 2 });

    expect(screen.getByLabelText('Choose your group')).toHaveValue('2');
    await user.click(screen.getByRole('button', { name: 'Play for this group' }));
    expect(api.choose).toHaveBeenCalledWith('CUP123', 2);
    expect(await screen.findByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('plays the puzzles once on the server clock, then shows the score and the share text', async () => {
    signIn();
    const user = userEvent.setup();
    const entered = c({ me: meEntry({ group: groups[0], play: { score: 0, solved: 0, finished: false, rounds_played: 0, next_round: 1, current: null } }) });
    const done = c({
      me: meEntry({
        group: groups[0],
        locked: true,
        score: { points: 95, solved: 1, time_ms: 35_000, finished: true },
        play: { score: 95, solved: 1, finished: true, rounds_played: 2, next_round: null, current: null },
        invite_url: 'https://play.example.com/competitions/CUP123?group=1',
      }),
    });
    const api = {
      load: vi.fn().mockResolvedValueOnce(c({ me: meEntry({ group: groups[0] }) })).mockResolvedValue(done),
      enter: vi.fn().mockResolvedValue(entered),
      start: vi.fn((code, n) => Promise.resolve(toChallengeRound(serverRound(n)))),
      check: vi.fn().mockResolvedValue(toOutcome({ data: { correct: true, points: 95, time_up: false, round_over: true, score: 95, solved: 1, finished: false, answer } }, 1)),
      end: vi.fn().mockResolvedValue(toOutcome({ data: { correct: false, points: 0, time_up: false, round_over: true, score: 95, solved: 1, finished: true, answer } }, 2)),
    };
    renderAt(api);

    expect(await screen.findByText(/Your group locks when you start/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start' }));
    expect(api.start).toHaveBeenCalledWith('CUP123', 1);
    expect(await screen.findByText('Round 1 of 2')).toBeInTheDocument();

    const bank = within(await screen.findByRole('region', { name: 'Tile bank' }));
    await user.click(bank.getByRole('button', { name: 'W' }));
    await user.click(bank.getByRole('button', { name: '👂' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    expect(api.check).toHaveBeenCalledWith('CUP123', 1, ['w', 'ear']);
    expect(await screen.findByRole('heading', { name: 'Solved! +95' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Report puzzle/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next round' }));

    expect(await screen.findByText('Round 2 of 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Give up' }));
    await user.click(await screen.findByRole('button', { name: 'See how you did' }));

    expect(await screen.findByText(/locked/)).toBeInTheDocument();
    expect(screen.getByText('95 points', { selector: 'b' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Start|Keep going/ })).not.toBeInTheDocument();
    expect(screen.getByText(competitionShareText({ name: 'Campus Cup', group: 'Unilag', points: 95, rank: 1, url: 'https://play.example.com/competitions/CUP123?group=1' }))).toBeInTheDocument();
  });

  it('goes back to the details with the server\'s reason when a puzzle can\'t start', async () => {
    signIn();
    const user = userEvent.setup();
    const entered = c({ me: meEntry({ group: groups[0], locked: true, play: { score: 60, solved: 1, finished: false, rounds_played: 1, next_round: 2, current: null } }) });
    const api = {
      load: vi.fn().mockResolvedValue(entered),
      enter: vi.fn().mockResolvedValue(entered),
      start: vi.fn().mockRejectedValue(new ApiError('This challenge has ended.', 410)),
    };
    renderAt(api);

    await user.click(await screen.findByRole('button', { name: 'Keep going' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This challenge has ended.');
  });

  it('tells admins, test accounts and disqualified players their score doesn\'t count', async () => {
    signIn({ id: 1, name: 'Boss', is_admin: true, is_guest: false });
    renderAt({ load: vi.fn().mockResolvedValue(c({ me: meEntry({ counted: false, not_counted: 'admin' }) })) });
    expect(await screen.findByRole('note')).toHaveTextContent("You're an admin: you can play, but your score isn't counted.");
  });

  it('asks guests to sign up, and shows the winner and badge when it has ended', async () => {
    signIn({ id: 3, name: 'Guesty', is_admin: false, is_guest: true });
    const { unmount } = renderAt({ load: vi.fn().mockResolvedValue(c({ me: meEntry({ is_guest: true }) })) });
    expect(await screen.findByRole('link', { name: 'Sign up to play' })).toBeInTheDocument();
    unmount();

    signIn();
    renderAt({
      load: vi.fn().mockResolvedValue(
        c({ status: 'ended', results_final: true, winner: groups[0], me: meEntry({ group: groups[0], locked: true, badge: { kind: 'competition_winner', label: '🏆 Campus Cup: Unilag', competition: 'CUP123' } }) }),
      ),
    });
    expect(await screen.findByText(/won!/)).toHaveTextContent('🏆 Unilag won!');
    expect(screen.getByText('You earned a badge: 🏆 Campus Cup: Unilag')).toBeInTheDocument();
  });
});

describe('competitions list', () => {
  it('lists live, upcoming and ended competitions', async () => {
    const now = Date.now();
    const load = vi.fn().mockResolvedValue([
      { code: 'A', name: 'Naija States Cup', type: 'state', status: 'live', startsAt: now - HOUR, endsAt: now + HOUR, players: 40, prize: null, winner: null, myGroup: { id: 1, name: 'Lagos' } },
      { code: 'B', name: 'Campus Cup', type: 'university', status: 'scheduled', startsAt: now + HOUR, endsAt: now + 3 * HOUR, players: 0, prize: 'Data bundles', winner: null, myGroup: null },
    ]);
    render(
      <MemoryRouter>
        <CompetitionsScreen load={load} />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('link', { name: /Naija States Cup/ })).toHaveAttribute('href', '/competitions/A');
    expect(screen.getByText('You play for Lagos')).toBeInTheDocument();
    expect(screen.getByText('🎁 Data bundles')).toBeInTheDocument();
    expect(screen.getByText('Upcoming')).toBeInTheDocument();
  });
});

describe('competition helpers', () => {
  it('formats countdowns, needs and the share text', () => {
    expect(countdown(2 * 86_400_000 + 4 * HOUR)).toBe('2d 4h');
    expect(countdown(3 * HOUR + 5 * 60_000)).toBe('3h 05m');
    expect(countdown(249_000)).toBe('4:09');
    expect(needsText(1)).toBe('needs 1 more player');
    expect(competitionShareText({ name: 'Cup', group: 'UI', points: 120, rank: 2, url: 'u' })).toBe("🏆 Cup: I scored 120 points for UI. We're #2. Play for us: u");
    expect(competitionShareText({ name: 'Cup', group: 'UI', points: 0, rank: null, url: 'u' })).toBe('🏆 Cup: I scored 0 points for UI. Play for us: u');
  });
});
