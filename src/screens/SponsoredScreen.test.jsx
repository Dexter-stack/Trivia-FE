import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import SponsoredScreen from './SponsoredScreen';
import { AuthProvider } from '../auth/AuthContext';
import { toSponsored } from '../api/sponsored';
import { toChallengeRound, toOutcome } from '../api/challenges';
import { setToken } from '../api/token';
import { fetchMe } from '../api/auth';
import { localTime, sponsoredShareText } from '../sponsored/sponsoredFormat';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), googleSignIn: vi.fn(), fetchMe: vi.fn(), logout: vi.fn() }));

const HOUR = 3_600_000;

function serverGame({ status = 'live', me = null, ...rest } = {}) {
  const now = Date.now();
  return {
    data: {
      code: 'ACME234567',
      title: 'Acme Quiz Night',
      type: 'open_window',
      status,
      message: 'Thanks for playing with Acme!',
      rules: null,
      starts_at: new Date(now + (status === 'scheduled' ? 2 * HOUR : -HOUR)).toISOString(),
      ends_at: new Date(now + (status === 'ended' ? -1000 : 3 * HOUR)).toISOString(),
      server_time: new Date(now).toISOString(),
      puzzles: 2,
      seconds: 30,
      prize: null,
      prize_winners: null,
      prize_contact: null,
      brand: { name: 'Acme Data', logo_url: 'https://api.example.com/storage/brands/acme.png', colour: '#123ABC', has_website: true },
      players: 3,
      player_limit: null,
      full: false,
      url: 'https://play.example.com/sponsored/ACME234567',
      results_final: status === 'ended',
      cancelled_reason: null,
      board: [],
      me,
      ...rest,
    },
  };
}

const meEntry = (over = {}) => ({ is_guest: false, entered: false, counted: true, not_counted: null, score: null, play: null, ...over });
const g = (over) => toSponsored(serverGame(over));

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
      ],
    },
  };
}
const answer = { text: 'WEAR', tile_ids: ['w', 'ear'], explanation: 'W + EAR.', fun_fact: null };

function renderAt(api) {
  return render(
    <MemoryRouter initialEntries={['/sponsored/ACME234567']}>
      <AuthProvider>
        <Routes>
          <Route path="/sponsored/:code" element={<SponsoredScreen api={{ opened: vi.fn(), ...api }} />} />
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

describe('sponsored game page', () => {
  it('shows our game name, Sponsored by, a countdown and local times before the start, and nothing about prizes when there is none', async () => {
    const opened = vi.fn();
    renderAt({ load: vi.fn().mockResolvedValue(g({ status: 'scheduled' })), opened });

    expect(await screen.findByRole('heading', { name: 'Acme Quiz Night' })).toBeInTheDocument();
    expect(screen.getByText('[ REBUS PUZZLE GAME ]')).toBeInTheDocument();
    const head = within(screen.getByRole('region', { name: 'Game' }));
    expect(head.getByText('Sponsored by')).toBeInTheDocument();
    expect(head.getByText('Acme Data')).toBeInTheDocument();
    expect(screen.getByRole('timer', { name: /^Starts in (1h 5\d|2h 00)m$/ })).toBeInTheDocument();
    const game = g({ status: 'scheduled' });
    expect(screen.getByText(`${localTime(game.startsAt)} to ${localTime(game.endsAt)}`, { exact: false })).toBeInTheDocument();
    expect(screen.getByText('(your time)')).toBeInTheDocument();
    expect(screen.queryByText(/prize/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Visit Acme Data ↗' })).toHaveAttribute('href', expect.stringMatching(/\/api\/sponsored\/ACME234567\/visit$/));
    expect(screen.getByRole('link', { name: 'Visit Acme Data ↗' })).toHaveAttribute('rel', 'noopener noreferrer sponsored');
    expect(opened).toHaveBeenCalledWith('ACME234567');
  });

  it('shows the prize with its winners and contact when there is one', async () => {
    renderAt({ load: vi.fn().mockResolvedValue(g({ prize: '₦5,000 airtime', prize_winners: 3, prize_contact: 'By email within 3 days' })) });
    const prize = within(await screen.findByLabelText('Prize'));
    expect(prize.getByText('₦5,000 airtime')).toBeInTheDocument();
    expect(prize.getByText('3 winners · By email within 3 days')).toBeInTheDocument();
  });

  it('asks signed-out visitors to log in, and guests to sign up', async () => {
    renderAt({ load: vi.fn().mockResolvedValue(g()) });
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
  });

  it('guests get "Sign up to play"', async () => {
    signIn({ id: 9, name: 'Guest', is_guest: true });
    renderAt({ load: vi.fn().mockResolvedValue(g({ me: meEntry({ is_guest: true }) })) });
    expect(await screen.findByRole('link', { name: 'Sign up to play' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
  });

  it('says when the game is full', async () => {
    signIn();
    renderAt({ load: vi.fn().mockResolvedValue(g({ full: true, player_limit: 3, me: meEntry() })) });
    expect(await screen.findByText('This game is full.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
  });

  it('plays once with a small Sponsored by strip in the rounds, then shows the score and the share text', async () => {
    signIn();
    const user = userEvent.setup();
    const done = g({
      me: meEntry({ entered: true, score: { rank: 1, solved: 1, time_ms: 35_000, finished: true }, play: { score: 95, solved: 1, finished: true, rounds_played: 2, next_round: null, current: null } }),
      board: [{ rank: 1, user_id: 7, name: 'Ada', solved: 1, time_ms: 35_000, finished: true }],
    });
    const api = {
      load: vi.fn().mockResolvedValueOnce(g({ me: meEntry() })).mockResolvedValue(done),
      enter: vi.fn().mockResolvedValue(g({ me: meEntry({ entered: true, play: { score: 0, solved: 0, finished: false, rounds_played: 0, next_round: 1, current: null } }) })),
      start: vi.fn((code, n) => Promise.resolve(toChallengeRound(serverRound(n)))),
      check: vi.fn().mockResolvedValue(toOutcome({ data: { correct: true, points: 95, time_up: false, round_over: true, score: 95, solved: 1, finished: false, answer } }, 1)),
      end: vi.fn().mockResolvedValue(toOutcome({ data: { correct: false, points: 0, time_up: false, round_over: true, score: 95, solved: 1, finished: true, answer } }, 2)),
    };
    renderAt(api);

    await user.click(await screen.findByRole('button', { name: 'Start' }));
    expect(api.enter).toHaveBeenCalledWith('ACME234567');
    expect(await screen.findByText('Round 1 of 2')).toBeInTheDocument();
    // The strip is one small line, outside the puzzle and the tile bank.
    const strip = screen.getByText('Sponsored by').closest('.sponsored-by');
    expect(strip).toHaveClass('sponsored-by--strip');
    expect(within(screen.getByRole('region', { name: 'Tile bank' })).queryByText('Sponsored by')).not.toBeInTheDocument();

    const bank = within(screen.getByRole('region', { name: 'Tile bank' }));
    await user.click(bank.getByRole('button', { name: 'W' }));
    await user.click(bank.getByRole('button', { name: '👂' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    expect(api.check).toHaveBeenCalledWith('ACME234567', 1, ['w', 'ear']);
    expect(await screen.findByRole('heading', { name: 'Solved! +95' })).toBeInTheDocument();
    expect(screen.getByText('Sponsored by')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next round' }));

    expect(await screen.findByText('Round 2 of 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Give up' }));
    await user.click(await screen.findByRole('button', { name: 'See how you did' }));

    expect(await screen.findByText(/1\/2 solved in 35s/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Start|Keep going/ })).not.toBeInTheDocument();
    expect(screen.getByText(sponsoredShareText({ title: 'Acme Quiz Night', brand: 'Acme Data', solved: 1, puzzles: 2, rank: 1, url: 'https://play.example.com/sponsored/ACME234567' }))).toBeInTheDocument();
    const board = within(screen.getByRole('region', { name: 'Top players' }));
    expect(board.getByText('Ada').closest('li')).toHaveClass('is-mine');
  });

  it('after the end: the final board and a celebration, with no prize text when there is none', async () => {
    renderAt({
      load: vi.fn().mockResolvedValue(
        g({
          status: 'ended',
          board: [
            { rank: 1, user_id: 4, name: 'Tobi', solved: 2, time_ms: 40_000, finished: true },
            { rank: 2, user_id: 5, name: 'Kemi', solved: 2, time_ms: 52_000, finished: true },
          ],
        }),
      ),
    });
    const finale = within(await screen.findByRole('status', { name: 'Final results' }));
    expect(finale.getByText('🎉 Well played, everyone!')).toBeInTheDocument();
    expect(finale.getByText('Tobi')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Final board' })).toBeInTheDocument();
    expect(screen.queryByText(/prize/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument();
  });

  it('shows the prize on the results when there is one', async () => {
    renderAt({ load: vi.fn().mockResolvedValue(g({ status: 'ended', prize: 'Data bundles', prize_winners: 1, board: [{ rank: 1, user_id: 4, name: 'Tobi', solved: 2, time_ms: 40_000, finished: true }] })) });
    const finale = within(await screen.findByRole('status', { name: 'Final results' }));
    expect(finale.getByText('Data bundles')).toBeInTheDocument();
  });
});

describe('sponsored client', () => {
  it('drops a brand colour that is not #RRGGBB and never has a prize object without a prize', () => {
    const game = g({ brand: { name: 'X', colour: 'red;background:url(x)' } });
    expect(game.brand.colour).toBeNull();
    expect(game.prize).toBeNull();
  });

  it('formats times in the player\'s own zone', () => {
    const ms = Date.parse('2027-01-10T17:00:00Z');
    expect(localTime(ms, 'Africa/Lagos')).toBe('Sun 10 Jan, 6:00 pm');
    expect(localTime(ms, 'Europe/London')).toBe('Sun 10 Jan, 5:00 pm');
    expect(localTime(NaN)).toBe('');
  });
});
