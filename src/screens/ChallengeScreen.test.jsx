import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import ChallengeScreen from './ChallengeScreen';
import ChallengeButton from '../challenge/ChallengeButton';
import { AuthProvider } from '../auth/AuthContext';
import { toChallenge, toChallengeRound, toOutcome, toResults } from '../api/challenges';
import { challengeText, passOnText } from '../challenge/share';
import { getToken, setToken } from '../api/token';
import { ApiError } from '../api/client';

const findBank = async () => within(await screen.findByRole('region', { name: 'Tile bank' }));

function serverChallenge({ me = null, ...rest } = {}) {
  return {
    data: {
      code: 'K7P2QX',
      url: 'https://play.example.com/c/K7P2QX',
      source: 'solo',
      sender: { name: 'Ada', solved: 2, points: 150 },
      category: null,
      difficulty: 'mixed',
      rounds_total: 2,
      round_seconds: 30,
      is_ranked: false,
      plays_count: 1,
      expired: false,
      full: false,
      me,
      ...rest,
    },
  };
}

function serverRound(number) {
  const now = Date.now();
  return {
    number,
    is_boss: number === 2,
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
const guestXp = { eligible: false, xp_earned: 0, breakdown: null, message: 'Sign up to save your score and earn stars' };

function fakeApi(overrides = {}) {
  return {
    load: vi.fn().mockResolvedValue(toChallenge(serverChallenge())),
    results: vi.fn().mockResolvedValue(
      toResults({
        data: {
          rounds_total: 2,
          rows: [
            { rank: 1, name: 'Dayo', solved: 2, points: 190, is_guest: true, is_sender: false, is_you: true },
            { rank: 2, name: 'Ada', solved: 2, points: 150, is_guest: false, is_sender: true, is_you: false },
          ],
        },
      }),
    ),
    join: vi.fn().mockResolvedValue({
      token: 'guest-token',
      user: { id: 9, name: 'Dayo', is_guest: true },
      challenge: toChallenge(serverChallenge({ me: { is_sender: false, play: { name: 'Dayo', score: 0, solved: 0, finished: false, rounds_played: 0, next_round: 1, current: null } } })),
    }),
    enter: vi.fn(),
    start: vi.fn((code, n) => Promise.resolve(toChallengeRound(serverRound(n)))),
    check: vi.fn(),
    end: vi.fn(),
    ...overrides,
  };
}

function renderChallenge(api) {
  return render(
    <MemoryRouter initialEntries={['/c/K7P2QX']}>
      <AuthProvider>
        <Routes>
          <Route path="/c/:code" element={<ChallengeScreen api={api} />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

afterEach(() => setToken(null));

describe('challenge screen', () => {
  it('lets a friend play with just a name: rounds, the answer, then the table', async () => {
    const user = userEvent.setup();
    const api = fakeApi({
      check: vi
        .fn()
        .mockResolvedValueOnce(toOutcome({ data: { correct: false, points: 0, time_up: false, round_over: false, score: 0, solved: 0, finished: false } }, 1))
        .mockResolvedValueOnce(
          toOutcome({ data: { correct: true, points: 95, time_up: false, round_over: true, score: 95, solved: 1, finished: false, answer, xp: guestXp } }, 1),
        ),
      end: vi.fn().mockResolvedValue(
        toOutcome({ data: { correct: false, points: 0, time_up: false, round_over: true, score: 95, solved: 1, finished: true, answer } }, 2),
      ),
    });
    renderChallenge(api);

    expect(await screen.findByRole('heading', { name: 'Ada got 2/2. Beat that!' })).toBeInTheDocument();
    expect(screen.getByText('2 puzzles, 30 seconds each')).toBeInTheDocument();
    expect(screen.getByText(/doesn't count for the boards/)).toBeInTheDocument();

    const play = screen.getByRole('button', { name: 'Start' });
    expect(play).toBeDisabled();
    await user.type(screen.getByLabelText('Your name'), 'Dayo');
    await user.click(play);

    expect(api.join).toHaveBeenCalledWith('K7P2QX', 'Dayo');
    expect(getToken()).toBe('guest-token');
    expect(api.start).toHaveBeenCalledWith('K7P2QX', 1);
    expect(await screen.findByText('Round 1 of 2')).toBeInTheDocument();

    const bank = await findBank();
    await user.click(bank.getByRole('button', { name: 'W' }));
    await user.click(bank.getByRole('button', { name: '🐝' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    expect(api.check).toHaveBeenLastCalledWith('K7P2QX', 1, ['w', 'bee']);

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await user.click(bank.getByRole('button', { name: 'W' }));
    await user.click(bank.getByRole('button', { name: '👂' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));

    expect(await screen.findByRole('heading', { name: 'Solved! +95' })).toBeInTheDocument();
    expect(screen.getByText('WEAR')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next round' }));

    expect(api.start).toHaveBeenLastCalledWith('K7P2QX', 2);
    expect(await screen.findByText('Round 2 of 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Give up' }));
    expect(api.end).toHaveBeenCalledWith('K7P2QX', 2);
    expect(await screen.findByRole('heading', { name: 'Skipped' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'See how you did' }));
    expect(await screen.findByRole('heading', { name: 'You beat Ada!' })).toBeInTheDocument();
    const table = within(screen.getByRole('region', { name: 'Everyone who played' }));
    expect(table.getByText(/Dayo/)).toHaveTextContent('Dayo (you) guest');
    expect(table.getByText(/sent it/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Save your score' })).toBeInTheDocument();
    expect(screen.getByText(/I got 2\/2 on Ada's challenge\. Your turn!/)).toBeInTheDocument();
  });

  it('ends the round when time runs out and shows the answer', async () => {
    const user = userEvent.setup();
    const late = { ...serverRound(1), ends_at: new Date(Date.now() + 300).toISOString() };
    const api = fakeApi({
      start: vi.fn().mockResolvedValue(toChallengeRound(late)),
      end: vi.fn().mockResolvedValue(
        toOutcome({ data: { correct: false, points: 0, time_up: true, round_over: true, score: 0, solved: 0, finished: false, answer } }, 1),
      ),
    });
    renderChallenge(api);

    await user.type(await screen.findByLabelText('Your name'), 'Dayo');
    await user.click(screen.getByRole('button', { name: 'Start' }));

    expect(await screen.findByRole('heading', { name: "Time's up!" }, { timeout: 3000 })).toBeInTheDocument();
    expect(api.end).toHaveBeenCalledWith('K7P2QX', 1);
    expect(screen.getByRole('region', { name: 'The answer' })).toHaveTextContent('WEAR');
  });

  it('says when a challenge has ended or can\'t be found', async () => {
    renderChallenge(fakeApi({ load: vi.fn().mockResolvedValue(toChallenge(serverChallenge({ expired: true }))) }));
    expect(await screen.findByText('This challenge has ended.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
  });

  it('shows a missing challenge as an error', async () => {
    renderChallenge(fakeApi({ load: vi.fn().mockRejectedValue(new ApiError("We couldn't find that challenge. Check the link.", 404)) }));
    expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't find that challenge");
  });

  it('shows a taken name under the form', async () => {
    const user = userEvent.setup();
    const api = fakeApi({
      join: vi.fn().mockRejectedValue(new ApiError('Invalid', 422, { name: ['Someone in this challenge already uses that name. Please pick another.'] })),
    });
    renderChallenge(api);
    await user.type(await screen.findByLabelText('Your name'), 'Ada');
    await user.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already uses that name');
  });
});

describe('timed challenges', () => {
  const timed = (extra = {}) =>
    serverChallenge({ timed: true, rounds_total: 15, sender: { name: 'Ada', solved: 12, points: 900, time_ms: 160_000 }, ...extra });

  it('shows the limits and waits for Start before any clock runs', async () => {
    const user = userEvent.setup();
    const api = fakeApi({
      load: vi.fn().mockResolvedValue(toChallenge(timed({ boss_seconds: 20 }))),
      join: vi.fn().mockResolvedValue({
        token: 'guest-token',
        user: { id: 9, name: 'Dayo', is_guest: true },
        challenge: toChallenge(timed({ me: { is_sender: false, play: { name: 'Dayo', score: 0, solved: 0, finished: false, next_round: 1, current: null } } })),
      }),
    });
    renderChallenge(api);

    expect(await screen.findByRole('heading', { name: 'Ada got 12/15 in 2m 40s. Beat that!' })).toBeInTheDocument();
    expect(screen.getByText('15 puzzles, 30 seconds each (boss rounds 20 seconds)')).toBeInTheDocument();
    expect(screen.getByText(/a tie goes to the faster total time/)).toBeInTheDocument();
    expect(api.start).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Your name'), 'Dayo');
    await user.click(screen.getByRole('button', { name: 'Start' }));
    expect(api.start).toHaveBeenCalledWith('K7P2QX', 1);
    expect(await screen.findByText('Round 1 of 15')).toBeInTheDocument();
  });

  it('goes straight back into an open puzzle on reload, on the same clock', async () => {
    setToken('guest-token');
    const open = { ...serverRound(3), ends_at: new Date(Date.now() + 12_000).toISOString() };
    const api = fakeApi({
      load: vi.fn().mockResolvedValue(
        toChallenge(timed({ me: { is_sender: false, play: { name: 'Dayo', score: 60, solved: 1, finished: false, next_round: null, current: open } } })),
      ),
    });
    renderChallenge(api);

    expect(await screen.findByText('Round 3 of 15')).toBeInTheDocument();
    expect(api.start).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Keep going' })).not.toBeInTheDocument();
    expect(screen.getByRole('timer')).toHaveTextContent(/1[12]/);
  });

  it('ranks by solved then time, with times in the table and the pass-on text', async () => {
    setToken('guest-token');
    const finished = { name: 'Dayo', score: 800, solved: 12, time_ms: 150_000, finished: true, next_round: null, current: null };
    const api = fakeApi({
      load: vi.fn().mockResolvedValue(toChallenge(timed({ me: { is_sender: false, play: finished } }))),
      results: vi.fn().mockResolvedValue(
        toResults({
          data: {
            rounds_total: 15,
            timed: true,
            rows: [
              { rank: 1, name: 'Dayo', solved: 12, points: 800, time_ms: 150_000, is_guest: true, is_sender: false, is_you: true },
              { rank: 2, name: 'Ada', solved: 12, points: 900, time_ms: 160_000, is_guest: false, is_sender: true, is_you: false },
            ],
          },
        }),
      ),
    });
    renderChallenge(api);

    // Fewer points than Ada, but faster: Dayo wins.
    expect(await screen.findByRole('heading', { name: 'You beat Ada!' })).toBeInTheDocument();
    expect(screen.getByText('You 12/15 in 2m 30s · Ada 12/15 in 2m 40s')).toBeInTheDocument();
    const table = within(await screen.findByRole('region', { name: 'Everyone who played' }));
    expect(table.getByText('12/15 · 2m 30s')).toBeInTheDocument();
    expect(table.getByText('12/15 · 2m 40s')).toBeInTheDocument();
    expect(screen.getByText(/I got 12\/15 in 2m 30s on Ada's challenge/)).toBeInTheDocument();
  });

  it('calls equal solved and time a tie', async () => {
    setToken('guest-token');
    const finished = { name: 'Dayo', score: 700, solved: 12, time_ms: 160_000, finished: true, current: null };
    renderChallenge(fakeApi({ load: vi.fn().mockResolvedValue(toChallenge(timed({ me: { is_sender: false, play: finished } }))),
      results: vi.fn().mockResolvedValue(toResults({ data: { rounds_total: 15, timed: true, rows: [
        { rank: 1, name: 'Ada', solved: 12, points: 900, time_ms: 160_000, is_sender: true },
        { rank: 1, name: 'Dayo', solved: 12, points: 700, time_ms: 160_000, is_you: true },
      ] } })) }));
    expect(await screen.findByRole('heading', { name: 'You tied with Ada!' })).toBeInTheDocument();
  });

  it('puts the time in the share text, and leaves older challenges as they were', () => {
    expect(challengeText(toChallenge(timed()))).toBe('Rebus challenge 🧩 I got 12/15 in 2m 40s. Beat me!\nhttps://play.example.com/c/K7P2QX');
    expect(passOnText(toChallenge(timed()), 9, 65_000)).toBe(
      "Rebus challenge 🧩 I got 9/15 in 1m 5s on Ada's challenge. Your turn!\nhttps://play.example.com/c/K7P2QX",
    );
    // An old link: no time even if one turns up.
    expect(passOnText(toChallenge(serverChallenge()), 1, 65_000)).toBe(
      "Rebus challenge 🧩 I got 1/2 on Ada's challenge. Your turn!\nhttps://play.example.com/c/K7P2QX",
    );
    expect(toChallenge(serverChallenge({ sender: { name: 'Ada', solved: 2, points: 150, time_ms: 9 } })).sender.timeMs).toBeNull();
  });

  it('explains a solo sender\'s lower score: only solves inside the limit count', async () => {
    const user = userEvent.setup();
    const create = vi.fn().mockResolvedValue(toChallenge(timed({ source: 'solo', rounds_total: 10, sender: { name: 'Ada', solved: 7, points: 420, time_ms: 200_000 } })));
    render(<ChallengeButton source={{ soloGameId: 'g1' }} create={create} gameSolved={9} />);
    await user.click(screen.getByRole('button', { name: 'Challenge a friend' }));

    expect(await screen.findByRole('note')).toHaveTextContent('7 of your 9 solves were inside 30 seconds, so your challenge score is 7/10.');
    expect(screen.getByText(/I got 7\/10 in 3m 20s/)).toBeInTheDocument();
  });
});

describe('challenge links', () => {
  it('words the share text so it pastes cleanly', () => {
    const challenge = toChallenge(serverChallenge());
    expect(challengeText(challenge)).toBe('Rebus challenge 🧩 I got 2/2. Beat me!\nhttps://play.example.com/c/K7P2QX');
    expect(passOnText(challenge, 1)).toBe("Rebus challenge 🧩 I got 1/2 on Ada's challenge. Your turn!\nhttps://play.example.com/c/K7P2QX");
  });

  it('makes the link after a game, asking a signed-out player for a name', async () => {
    const user = userEvent.setup();
    const create = vi.fn().mockResolvedValue(toChallenge(serverChallenge()));
    render(<ChallengeButton source={{ soloGameId: 'g1' }} askName create={create} />);

    await user.type(screen.getByLabelText('Your name'), 'Ada');
    await user.click(screen.getByRole('button', { name: 'Challenge a friend' }));

    expect(create).toHaveBeenCalledWith({ soloGameId: 'g1', name: 'Ada' });
    expect(await screen.findByText(/Beat me!/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send to friends' })).toBeInTheDocument();
  });
});
