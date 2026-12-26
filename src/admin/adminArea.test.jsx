import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { AuthProvider } from '../auth/AuthContext';
import { ApiError } from '../api/client';
import { setToken } from '../api/token';
import * as authApi from '../api/auth';
import { renderApp } from '../test/renderApp';
import AdminOverviewScreen from './AdminOverviewScreen';
import AdminDailyScreen from './AdminDailyScreen';
import AdminPlayersScreen from './AdminPlayersScreen';
import AdminPlayerScreen from './AdminPlayerScreen';
import AdminReportsScreen from './AdminReportsScreen';
import AdminLogScreen from './AdminLogScreen';
import PuzzlesScreen from './PuzzlesScreen';
import ReportPuzzle from '../report/ReportPuzzle';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), googleSignIn: vi.fn(), fetchMe: vi.fn(), logout: vi.fn() }));

afterEach(() => setToken(null));

function renderAt(path, pattern, element) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route path={pattern} element={element} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

const overview = (extra = {}) => ({
  range: '7d',
  from: '2026-12-20',
  to: '2026-12-26',
  players: { new: 12, new_accounts: 9, new_guests: 3, active: 40 },
  games: { room: 5, solo: 20, daily: 30, challenge: 5, total: 60 },
  return: { day1: { cohort: 10, returned: 4, rate: 0.4 }, day7: { cohort: 0, returned: 0, rate: null } },
  daily: { started: 40, finished: 30, solved: 25, completion_rate: 0.75 },
  shares: { total: 7, by_kind: { daily: 5, challenge: 2, room: 0 }, challenge_links: 3 },
  guest_signups: 2,
  generated_at: '2026-12-26T10:00:00Z',
  attention: [
    { key: 'drafts', count: 4, label: '4 drafts waiting for approval', link: '/admin/puzzles?status=draft' },
    { key: 'reports', count: 2, label: '2 open reports on 1 puzzle', link: '/admin/reports' },
  ],
  ...extra,
});

const puzzle = (extra = {}) => ({
  id: 7,
  answer: 'CAB',
  category: 'Travel',
  mode: 'target_word',
  difficulty: 'standard',
  prompt: null,
  explanation: 'CAT with T=B.',
  answer_tiles: [{ type: 'emoji', value: '🐱' }, { type: 'letter', value: 'T=B' }],
  tiles: [
    { id: 'b', type: 'letter', value: 'T=B' },
    { id: 'a', type: 'emoji', value: '🐱' },
    { id: 'c', type: 'emoji', value: '🐶' },
  ],
  active: true,
  is_draft: true,
  pool: 'online',
  stats: { attempts: 40, solved: 6, solve_rate: 0.15, avg_ms: 12_400, flag: 'hard' },
  open_reports: 1,
  ...extra,
});

describe('admin overview', () => {
  it('shows what needs attention first, then the numbers, and switches range', async () => {
    const user = userEvent.setup();
    const api = { overview: vi.fn().mockResolvedValue(overview()) };
    renderAt('/admin', '/admin', <AdminOverviewScreen api={api} />);

    const attention = within(await screen.findByRole('region', { name: 'Needs attention' }));
    expect(attention.getByRole('link', { name: '4 drafts waiting for approval' })).toHaveAttribute('href', '/admin/puzzles?status=draft');
    expect(screen.getByText('40%')).toBeInTheDocument(); // day-1 return
    expect(screen.getByText('4 of 10 came back next day')).toBeInTheDocument();
    expect(screen.getByText('no new players to measure yet')).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByText(/admins and test accounts left out/)).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Today' }));
    expect(api.overview).toHaveBeenLastCalledWith('today');
  });
});

describe('admin puzzles', () => {
  it('shows solve rate, time and flags, previews a draft as players see it, and approves or rejects after a confirm', async () => {
    const user = userEvent.setup();
    const api = {
      list: vi.fn().mockResolvedValue({ puzzles: [puzzle()], page: 1, lastPage: 1, total: 1 }),
      categories: vi.fn().mockResolvedValue({ categories: [{ name: 'Travel' }] }),
      approve: vi.fn().mockResolvedValue(puzzle({ is_draft: false })),
      reject: vi.fn().mockResolvedValue(puzzle({ active: false })),
    };
    renderAt('/admin/puzzles?status=draft', '/admin/puzzles', <PuzzlesScreen api={api} />);

    const list = within(await screen.findByRole('list', { name: 'Puzzles' }));
    expect(list.getByText('15% solved · 12.4s avg · 40 tries')).toBeInTheDocument();
    expect(list.getByText('too hard')).toBeInTheDocument();
    expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ status: 'draft' }));

    await user.click(list.getByRole('button', { name: 'Preview CAB' }));
    const preview = within(screen.getByRole('region', { name: 'Player view' }));
    expect(preview.getByText('Target Word')).toBeInTheDocument();
    expect(preview.getByLabelText('2 answer slots')).toBeInTheDocument();
    expect(within(preview.getByLabelText('Tile bank')).getAllByRole('button')).toHaveLength(3);

    await user.click(screen.getByRole('button', { name: 'Reject' }));
    expect(screen.getByRole('heading', { name: 'Reject this draft?' })).toBeInTheDocument();
    expect(api.reject).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    expect(api.approve).toHaveBeenCalledWith(7);
    expect(await screen.findByText('Live: in games now.')).toBeInTheDocument();
  });
});

describe('admin daily', () => {
  const days = [
    { date: '2026-12-26', number: 4, locked: true, puzzle: { ...puzzle(), id: 1, answer: 'TODAY', times_used: 0, live: true, slots: 2 } },
    { date: '2026-12-27', number: 5, locked: false, puzzle: { ...puzzle(), id: 2, answer: 'NEXT', times_used: 2, live: true, slots: 2 } },
    { date: '2026-12-28', number: 6, locked: false, puzzle: { ...puzzle(), id: 3, answer: 'LATER', times_used: 0, live: true, slots: 2 } },
  ];

  it('keeps today fixed, moves and swaps future days, and shows refusals', async () => {
    const user = userEvent.setup();
    const api = {
      daily: vi.fn().mockResolvedValue(days),
      moveDaily: vi.fn().mockResolvedValue(days),
      swapDaily: vi.fn().mockRejectedValueOnce(new ApiError('Invalid', 422, { puzzle_id: ['That puzzle is already the daily on 2027-01-02. Move that day instead.'] })),
      search: vi.fn().mockResolvedValue({ puzzles: [puzzle({ id: 9, answer: 'FRESH', is_draft: false })] }),
    };
    renderAt('/admin/daily', '/admin/daily', <AdminDailyScreen api={api} />);

    const list = within(await screen.findByRole('list', { name: 'Upcoming daily puzzles' }));
    const today = within(list.getAllByRole('listitem')[0]);
    expect(today.getByText('fixed')).toBeInTheDocument();
    expect(today.queryByRole('button', { name: /Swap|Move/ })).not.toBeInTheDocument();
    expect(list.getByText(/used 2× before/)).toBeInTheDocument();
    expect(list.getByRole('button', { name: /Move .*27 Dec up/ })).toBeDisabled(); // can't move onto today

    await user.click(list.getByRole('button', { name: /Move .*27 Dec down/ }));
    expect(api.moveDaily).toHaveBeenCalledWith('2026-12-27', 'down');

    await user.click(list.getByRole('button', { name: /Swap .*28 Dec/ }));
    await user.click(await screen.findByRole('button', { name: /FRESH/ }));
    expect(api.swapDaily).toHaveBeenCalledWith('2026-12-28', 9);
    expect(await screen.findByRole('alert')).toHaveTextContent('already the daily on 2027-01-02');
  });
});

describe('admin players', () => {
  const player = (extra = {}) => ({
    id: 21, name: 'Ada', email: 'ada@example.com', is_guest: false, is_admin: false, is_test: false, suspended: false,
    level: 3, rank_title: 'Learner', stars: 450, coins: 30, joined_at: '2026-12-20T10:00:00Z', last_played: '2026-12-25',
    xp: { level: 3, rank_title: 'Learner', into_level: 50, for_next_level: 300 }, streak: { current: 2, best: 5, freezes: 1 },
    from_guest_at: null, suspended_at: null, suspended_reason: null,
    recent_games: [{ mode: 'solo', at: '2026-12-25T09:00:00Z', label: 'Solo · Mix', result: '7/12 solved' }],
    history: [], ...extra,
  });

  it('searches players', async () => {
    const user = userEvent.setup();
    const api = { players: vi.fn().mockResolvedValue({ items: [player()], page: 1, lastPage: 1, total: 1 }) };
    renderAt('/admin/players', '/admin/players', <AdminPlayersScreen api={api} />);

    expect(await screen.findByRole('link', { name: /Ada/ })).toHaveAttribute('href', '/admin/players/21');
    await user.type(screen.getByLabelText('Search players'), 'ada{Enter}');
    expect(api.players).toHaveBeenLastCalledWith({ search: 'ada', filter: 'all', page: 1 });
  });

  it('shows the profile and recent games, renames, and suspends only after a reason and a confirm', async () => {
    const user = userEvent.setup();
    const api = {
      player: vi.fn().mockResolvedValue(player()),
      updatePlayer: vi.fn().mockResolvedValue(player({ name: 'Adaeze' })),
      suspend: vi.fn().mockResolvedValue(player({ name: 'Adaeze', suspended: true, suspended_at: '2026-12-26T10:00:00Z', suspended_reason: 'Rude names' })),
      unsuspend: vi.fn().mockResolvedValue(player({ name: 'Adaeze' })),
    };
    renderAt('/admin/players/21', '/admin/players/:id', <AdminPlayerScreen api={api} />);

    expect(await screen.findByText('Lv 3 · Learner')).toBeInTheDocument();
    expect(screen.getByText('★ 450')).toBeInTheDocument();
    expect(screen.getByText('7/12 solved')).toBeInTheDocument();
    expect(screen.queryByText(/password/i)).not.toBeInTheDocument();

    const name = screen.getByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'Adaeze');
    await user.click(screen.getByRole('button', { name: 'Rename' }));
    expect(api.updatePlayer).toHaveBeenCalledWith(21, { name: 'Adaeze' });

    await user.click(screen.getByRole('button', { name: 'Suspend…' }));
    expect(screen.getByRole('heading', { name: 'Suspend Adaeze?' })).toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: 'Suspend' });
    expect(confirm).toBeDisabled();
    await user.type(screen.getByLabelText('Reason (for the log)'), 'Rude names');
    await user.click(confirm);
    expect(api.suspend).toHaveBeenCalledWith(21, 'Rude names');
    expect(await screen.findByText(/Suspended .*: Rude names/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Unsuspend' }));
    expect(api.unsuspend).toHaveBeenCalledWith(21);
  });

  it('never offers to suspend an admin', async () => {
    renderAt('/admin/players/3', '/admin/players/:id', <AdminPlayerScreen api={{ player: vi.fn().mockResolvedValue(player({ id: 3, is_admin: true })) }} />);
    expect(await screen.findByRole('button', { name: 'Suspend…' })).toBeDisabled();
    expect(screen.getByText("Admins can't be suspended.")).toBeInTheDocument();
  });
});

describe('admin reports', () => {
  const group = (id, answer) => ({
    puzzle: { id, answer, category: 'Travel', active: true },
    count: 2,
    reasons: { typo: 2 },
    last_at: '2026-12-26T09:00:00Z',
    reports: [
      { id: 1, reason: 'typo', note: 'CAB is spelt wrong', mode: 'solo', by: null, at: '2026-12-26T09:00:00Z' },
      { id: 2, reason: 'typo', note: null, mode: 'room', by: { id: 5, name: 'Ben', is_guest: true }, at: '2026-12-26T08:00:00Z' },
    ],
  });

  it('marks fixed, dismisses, and switches a puzzle off only after a confirm', async () => {
    const user = userEvent.setup();
    const api = {
      reports: vi.fn().mockResolvedValue([group(7, 'CAB'), group(8, 'SUN')]),
      resolveReports: vi.fn().mockResolvedValue({ resolved: 2, active: false }),
    };
    renderAt('/admin/reports', '/admin/reports', <AdminReportsScreen api={api} />);

    const list = within(await screen.findByRole('list', { name: 'Reported puzzles' }));
    expect(list.getAllByText(/“CAB is spelt wrong”/)).toHaveLength(2);
    expect(list.getAllByText(/Ben \(guest\)/)[0]).toBeInTheDocument();
    expect(list.getAllByRole('link', { name: 'Edit puzzle' })[0]).toHaveAttribute('href', '/admin/puzzles/7');

    await user.click(list.getAllByRole('button', { name: 'Mark fixed' })[0]);
    expect(api.resolveReports).toHaveBeenCalledWith(7, 'fixed');
    expect(await screen.findByText('CAB: 2 reports marked fixed.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Switch off…' }));
    expect(screen.getByRole('heading', { name: 'Switch this puzzle off?' })).toBeInTheDocument();
    expect(api.resolveReports).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Switch off' }));
    expect(api.resolveReports).toHaveBeenLastCalledWith(8, 'switch_off');
    expect(await screen.findByText('No open reports. 🎉')).toBeInTheDocument();
  });
});

describe('admin log', () => {
  it('shows who changed what and when', async () => {
    const api = {
      log: vi.fn().mockResolvedValue({
        items: [{ id: 1, admin: { id: 3, name: 'Boss' }, action: 'player.renamed', subject: { type: 'player', id: 21, label: 'Adaeze' }, changes: { name: ['Ada', 'Adaeze'] }, at: '2026-12-26T10:00:00Z' }],
        page: 1,
        lastPage: 1,
        total: 1,
      }),
    };
    renderAt('/admin/log', '/admin/log', <AdminLogScreen api={api} />);
    expect(await screen.findByRole('link', { name: 'Adaeze' })).toHaveAttribute('href', '/admin/players/21');
    expect(screen.getByText(/Ada → Adaeze/)).toBeInTheDocument();
    expect(screen.getByText(/Boss ·/)).toBeInTheDocument();
  });
});

describe('report puzzle', () => {
  it('asks for a reason, sends the round (never a puzzle), and thanks the player', async () => {
    const user = userEvent.setup();
    const send = vi.fn().mockResolvedValue({ alreadyReported: false });
    render(<ReportPuzzle context={{ mode: 'solo', gameId: 'g1', number: 3 }} send={send} />);

    await user.click(screen.getByRole('button', { name: /Report puzzle/ }));
    const submit = screen.getByRole('button', { name: 'Send report' });
    expect(submit).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: "It's confusing" }));
    await user.type(screen.getByLabelText(/Anything else/), 'Two answers fit');
    await user.click(submit);

    expect(send).toHaveBeenCalledWith({ mode: 'solo', gameId: 'g1', number: 3 }, 'confusing', 'Two answers fit');
    expect(await screen.findByText('Thanks! We’ll take a look.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('button', { name: /Reported. Thanks!/ })).toBeDisabled();
  });

  it('says so when the player already reported it', async () => {
    const user = userEvent.setup();
    render(<ReportPuzzle context={{ mode: 'daily', date: '2026-12-26' }} send={vi.fn().mockResolvedValue({ alreadyReported: true })} />);
    await user.click(screen.getByRole('button', { name: /Report puzzle/ }));
    await user.click(screen.getByRole('radio', { name: 'Typo or spelling' }));
    await user.click(screen.getByRole('button', { name: 'Send report' }));
    expect(await screen.findByText(/already reported this puzzle/)).toBeInTheDocument();
  });
});

describe('suspended accounts', () => {
  it('signs a suspended player out with a notice', async () => {
    setToken('tok');
    authApi.fetchMe.mockRejectedValue(new ApiError('This account is suspended.', 403, undefined, 'account_suspended'));
    renderApp('/');
    expect(await screen.findByRole('alert')).toHaveTextContent('This account is suspended.');
    expect(screen.getByRole('heading', { name: /Guess the picture/ })).toBeInTheDocument();
  });
});
