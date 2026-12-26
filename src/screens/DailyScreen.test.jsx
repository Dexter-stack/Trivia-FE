import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import DailyScreen from './DailyScreen';
import DailyCard, { untilNext } from '../daily/DailyCard';
import { toDaily } from '../api/daily';
import { shareResult, shareText, whatsappUrl } from '../daily/share';
import { ApiError } from '../api/client';
import { AuthProvider } from '../auth/AuthContext';

const bank = () => within(screen.getByRole('region', { name: 'Tile bank' }));
const findBank = async () => within(await screen.findByRole('region', { name: 'Tile bank' }));

/** A server day: tiles W, 👂 (the answer, in that order) and 🐝. */
function serverDay({ triesUsed = 0, solved = false, finished = false, streak = null, grid = null, correct, xp, eligible = true } = {}) {
  return {
    data: {
      number: 12,
      date: '2026-12-23',
      resets_at: new Date(Date.now() + 5 * 3600_000 + 12 * 60_000).toISOString(),
      puzzle: {
        mode: 'target_word',
        category: 'Everyday Life',
        prompt: 'What you do with clothes',
        slots: 2,
        tiles: [
          { id: 'ear', type: 'emoji', value: '👂' },
          { id: 'w', type: 'letter', value: 'W' },
          { id: 'bee', type: 'emoji', value: '🐝' },
        ],
      },
      me: {
        tries_used: triesUsed, tries_max: 3, tries_left: 3 - triesUsed, solved, finished,
        xp_earned: solved && eligible ? 100 : 0, eligible, message: eligible ? null : 'Sign up to keep your streak and earn stars',
      },
      streak,
      result: finished
        ? { answer: { text: 'WEAR', tile_ids: ['w', 'ear'], explanation: 'W + 👂 EAR = WEAR.', fun_fact: null }, grid }
        : null,
      ...(correct !== undefined && { correct }),
      ...(xp !== undefined && { xp }),
    },
  };
}

const streakOf = (current) => ({ current, best: Math.max(current, 4), freezes: 1, freezes_max: 1, played_today: true });

function renderDaily(api) {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <DailyScreen api={api} />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('daily screen', () => {
  it('plays: a wrong try says how many are left, a solve shows the result, the streak and the grid', async () => {
    const user = userEvent.setup();
    const api = {
      load: vi.fn().mockResolvedValue(toDaily(serverDay())),
      answer: vi
        .fn()
        .mockResolvedValueOnce(toDaily(serverDay({ triesUsed: 1, correct: false })))
        .mockResolvedValueOnce(
          toDaily(serverDay({ triesUsed: 2, solved: true, finished: true, correct: true, streak: streakOf(1), grid: ['⬜⬜', '🟩🟩'] })),
        ),
    };
    renderDaily(api);

    expect(await screen.findByText('Try 1 of 3')).toBeInTheDocument();
    expect(screen.getByText('Daily #12')).toBeInTheDocument();
    await user.click(bank().getByRole('button', { name: '👂' }));
    await user.click(bank().getByRole('button', { name: 'W' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    expect(api.answer).toHaveBeenCalledWith(['ear', 'w']);
    expect(await screen.findByText('Not quite. 2 tries left.')).toBeInTheDocument();
    expect(screen.getByText('Try 2 of 3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await user.click(bank().getByRole('button', { name: 'W' }));
    await user.click(bank().getByRole('button', { name: '👂' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));

    expect(await screen.findByRole('heading', { name: 'Solved in 2/3!' })).toBeInTheDocument();
    expect(screen.getByLabelText('1-day streak')).toHaveTextContent('1-day streak');
    expect(screen.getByLabelText('Your tries')).toHaveTextContent('⬜⬜ 🟩🟩');
    expect(within(screen.getByRole('region', { name: 'The answer' })).getByText('WEAR')).toBeInTheDocument();
    expect(screen.getByText(/New puzzle at midnight \(in 5 h 1[12] min\)/)).toBeInTheDocument();
  });

  it('does not send a try with empty slots', async () => {
    const user = userEvent.setup();
    const api = { load: vi.fn().mockResolvedValue(toDaily(serverDay())), answer: vi.fn() };
    renderDaily(api);
    await user.click((await findBank()).getByRole('button', { name: 'W' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));

    expect(screen.getByRole('status')).toHaveTextContent('Use all 2 tiles.');
    expect(api.answer).not.toHaveBeenCalled();
  });

  it('flashes the answer after the last wrong try, and asks guests to sign up', async () => {
    const user = userEvent.setup();
    const day = (o) => toDaily(serverDay({ eligible: false, ...o }));
    const api = {
      load: vi.fn().mockResolvedValue(day({ triesUsed: 2 })),
      answer: vi.fn().mockResolvedValue(day({ triesUsed: 3, finished: true, correct: false, grid: ['⬜⬜', '⬜⬜', '⬜⬜'] })),
    };
    renderDaily(api);
    await user.click((await findBank()).getByRole('button', { name: '👂' }));
    await user.click(bank().getByRole('button', { name: 'W' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));

    expect(await screen.findByRole('heading', { name: 'Out of tries' })).toBeInTheDocument();
    expect(document.querySelector('.near-miss')).toHaveTextContent('The answer was');
    expect(screen.queryByLabelText(/-day streak/)).not.toBeInTheDocument();
    expect(screen.getByText('Sign up to keep your streak and earn stars')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/signup');
    await waitFor(() => expect(document.querySelector('.near-miss')).toBeNull(), { timeout: 2500 });
  });

  it('reloads the day when the server says it is already over', async () => {
    const user = userEvent.setup();
    const over = toDaily(serverDay({ triesUsed: 1, solved: true, finished: true, streak: streakOf(3), grid: ['🟩🟩'] }));
    const api = {
      load: vi.fn().mockResolvedValueOnce(toDaily(serverDay())).mockResolvedValueOnce(over),
      answer: vi.fn().mockRejectedValue(new ApiError("You've finished today's puzzle.", 409)),
    };
    renderDaily(api);
    await user.click((await findBank()).getByRole('button', { name: 'W' }));
    await user.click(bank().getByRole('button', { name: '👂' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));

    expect(await screen.findByRole('heading', { name: 'Solved in 1/3!' })).toBeInTheDocument();
    expect(api.load).toHaveBeenCalledTimes(2);
  });
});

describe('sharing', () => {
  const day = toDaily(serverDay({ triesUsed: 2, solved: true, finished: true, streak: streakOf(5), grid: ['⬜🟩', '🟩🟩'] }));

  it('builds plain text that pastes cleanly into WhatsApp', () => {
    expect(shareText(day, 'https://rebus.test/daily')).toBe(
      'Rebus Daily #12 🧩 2/3\n⬜🟩\n🟩🟩\n🔥 5-day streak\nhttps://rebus.test/daily',
    );
    const failed = toDaily(serverDay({ triesUsed: 3, finished: true, grid: ['⬜⬜', '⬜⬜', '⬜🟩'] }));
    expect(shareText(failed, 'https://rebus.test/daily')).toBe('Rebus Daily #12 🧩 X/3\n⬜⬜\n⬜⬜\n⬜🟩\nhttps://rebus.test/daily');
    expect(whatsappUrl('a b\n🔥')).toBe('https://wa.me/?text=a%20b%0A%F0%9F%94%A5');
  });

  it('uses the share sheet when there is one, else WhatsApp', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const open = vi.fn();
    expect(await shareResult('hi', { nav: { share }, open })).toBe('shared');
    expect(share).toHaveBeenCalledWith({ text: 'hi' });
    expect(open).not.toHaveBeenCalled();

    expect(await shareResult('hi', { nav: {}, open })).toBe('whatsapp');
    expect(open).toHaveBeenCalledWith('https://wa.me/?text=hi');

    const cancel = vi.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'AbortError' }));
    expect(await shareResult('hi', { nav: { share: cancel }, open })).toBe('cancelled');
    expect(open).toHaveBeenCalledTimes(1);
  });
});

describe('home daily card', () => {
  it('once done: no streak, a countdown to the next puzzle, See result and Share', async () => {
    const user = userEvent.setup();
    const share = vi.fn().mockResolvedValue('shared');
    const load = vi.fn().mockResolvedValue(toDaily(serverDay({ triesUsed: 1, solved: true, finished: true, streak: streakOf(4), grid: ['🟩🟩'] })));
    render(
      <MemoryRouter>
        <DailyCard load={load} share={share} />
      </MemoryRouter>,
    );
    const card = within(await screen.findByRole('region', { name: "Today's puzzle" }));
    expect(card.getByText(/Daily #\d+ done/)).toBeInTheDocument();
    expect(card.getByText(/^Next puzzle in 5h 1[12]m$/)).toBeInTheDocument();
    expect(card.queryByText(/🔥/)).not.toBeInTheDocument();
    expect(card.getByRole('link', { name: 'See result' })).toHaveAttribute('href', '/daily');
    expect(card.queryByRole('link', { name: /Play/ })).not.toBeInTheDocument();

    await user.click(card.getByRole('button', { name: 'Share' }));
    expect(share).toHaveBeenCalledWith(expect.stringMatching(/^Rebus Daily #\d+ 🧩 1\/3\n🟩🟩\n/));
  });

  it('asks for the next puzzle once the countdown runs out', async () => {
    const onNextPuzzle = vi.fn();
    const day = { ...toDaily(serverDay({ triesUsed: 3, finished: true })), resetsAt: Date.now() - 1000 };
    render(
      <MemoryRouter>
        <DailyCard day={day} onNextPuzzle={onNextPuzzle} />
      </MemoryRouter>,
    );
    expect(screen.getByText('The next puzzle is ready')).toBeInTheDocument();
    await waitFor(() => expect(onNextPuzzle).toHaveBeenCalledTimes(1));
  });

  it("stands out with Play today's puzzle until today is done, without the streak", () => {
    const day = toDaily(serverDay({ streak: streakOf(2) }));
    render(
      <MemoryRouter>
        <DailyCard day={day} />
      </MemoryRouter>,
    );
    const card = within(screen.getByRole('region', { name: "Today's puzzle" }));
    expect(card.queryByText(/streak/)).not.toBeInTheDocument();
    expect(card.getByRole('link', { name: "Play today's puzzle" })).toHaveAttribute('href', '/daily');
  });

  it('says Keep going after a first try', () => {
    render(
      <MemoryRouter>
        <DailyCard day={toDaily(serverDay({ triesUsed: 1 }))} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Keep going' })).toBeInTheDocument();
  });

  it('formats the time left', () => {
    expect(untilNext(5 * 3600_000 + 12 * 60_000)).toBe('5h 12m');
    expect(untilNext(2 * 3600_000)).toBe('2h');
    expect(untilNext(42 * 60_000)).toBe('42m');
    expect(untilNext(20_000)).toBe('under a minute');
  });

  it('stays hidden when the day cannot load', async () => {
    const load = vi.fn().mockRejectedValue(new Error('offline'));
    render(
      <MemoryRouter>
        <DailyCard load={load} />
      </MemoryRouter>,
    );
    await waitFor(() => expect(load).toHaveBeenCalled());
    expect(screen.queryByRole('region', { name: "Today's puzzle" })).not.toBeInTheDocument();
  });
});
