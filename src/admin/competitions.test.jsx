import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { AuthProvider } from '../auth/AuthContext';
import { ApiError } from '../api/client';
import { setToken } from '../api/token';
import AdminCompetitionsScreen from './AdminCompetitionsScreen';
import AdminCompetitionScreen, { toLagosInput } from './AdminCompetitionScreen';
import AdminGroupsScreen from './AdminGroupsScreen';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), googleSignIn: vi.fn(), fetchMe: vi.fn(), logout: vi.fn() }));

afterEach(() => setToken(null));

function renderAt(path, pattern, element) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route path={pattern} element={element} />
          <Route path="/admin/competitions/:id" element={element} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

const meta = {
  types: ['state', 'university', 'faculty', 'department', 'custom'],
  categories: ['Animals & Nature', 'Everyday Life'],
  seconds: [15, 30, 45, 60],
  puzzles_min: 5,
  puzzles_max: 30,
  top_n_default: 10,
  min_players_default: 5,
  timezone: 'Africa/Lagos',
};
const unis = [
  { id: 11, type: 'university', name: 'Unilag', full_name: 'Unilag', parent: null, players: 3, children: 2, fixed: false },
  { id: 12, type: 'university', name: 'UI', full_name: 'UI', parent: null, players: 0, children: 0, fixed: false },
];

const competition = (extra = {}) => ({
  id: 5,
  code: 'CUP123',
  name: 'Campus Cup',
  type: 'university',
  status: 'draft',
  locked: false,
  categories: [],
  puzzles: 10,
  seconds: 30,
  starts_at: '2027-01-10T17:00:00.000Z',
  ends_at: '2027-01-10T19:00:00.000Z',
  top_n: 10,
  min_players: 5,
  has_prize: false,
  prize: null,
  prize_winners: null,
  prize_contact: null,
  sponsor_name: null,
  sponsor_logo_url: null,
  cancelled_reason: null,
  results_final: false,
  winner: null,
  url: 'https://play.example.com/competitions/CUP123',
  groups: [unis[0], unis[1]],
  entries: 0,
  players: 0,
  puzzle_list: [{ number: 1, id: 3, answer: 'SUNFLOWER', category: 'Animals & Nature', difficulty: 'beginner' }],
  ...extra,
});

function fakeApi(extra = {}) {
  return {
    competitions: vi.fn().mockResolvedValue({ items: [], meta }),
    competition: vi.fn().mockResolvedValue(competition()),
    groups: vi.fn().mockResolvedValue({ items: unis, page: 1, lastPage: 1, total: 2 }),
    createCompetition: vi.fn().mockResolvedValue(competition()),
    updateCompetition: vi.fn().mockResolvedValue(competition()),
    scheduleCompetition: vi.fn().mockResolvedValue(competition({ status: 'scheduled' })),
    reshuffleCompetition: vi.fn().mockResolvedValue(competition()),
    duplicateCompetition: vi.fn(),
    cancelCompetition: vi.fn().mockResolvedValue(competition({ status: 'cancelled', cancelled_reason: 'Venue problem' })),
    entries: vi.fn().mockResolvedValue({ rows: [], groups: [] }),
    disqualify: vi.fn(),
    reinstate: vi.fn(),
    downloadResults: vi.fn().mockResolvedValue(undefined),
    uploadLogo: vi.fn(),
    removeLogo: vi.fn(),
    ...extra,
  };
}

describe('admin competitions', () => {
  it('lists competitions with their status', async () => {
    const api = fakeApi({
      competitions: vi.fn().mockResolvedValue({
        items: [{ id: 5, code: 'CUP123', name: 'Campus Cup', type: 'university', status: 'live', starts_at: '2027-01-10T17:00:00Z', ends_at: '2027-01-10T19:00:00Z', groups: 4, entries: 12 }],
        meta,
      }),
    });
    renderAt('/admin/competitions', '/admin/competitions', <AdminCompetitionsScreen api={api} />);
    const row = await screen.findByRole('link', { name: /Campus Cup/ });
    expect(row).toHaveAttribute('href', '/admin/competitions/5');
    expect(within(row).getByText('Live')).toBeInTheDocument();
    expect(within(row).getByText(/4 groups · 12 players/)).toBeInTheDocument();
  });

  it('creates a draft with groups, times in Nigeria time and the scoring rules', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    renderAt('/admin/competitions/new', '/admin/competitions/new', <AdminCompetitionScreen api={api} />);

    await user.type(await screen.findByLabelText('Name'), 'Campus Cup');
    await user.selectOptions(screen.getByLabelText('Groups compete as'), 'university');
    await user.click(await screen.findByLabelText('Unilag'));
    await user.click(screen.getByLabelText('UI'));
    await user.click(screen.getByLabelText('Animals & Nature'));
    await user.clear(screen.getByLabelText('Top scorers counted'));
    await user.type(screen.getByLabelText('Top scorers counted'), '3');
    await user.type(screen.getByLabelText('Starts (Nigeria time)'), '2027-01-10T18:00');
    await user.type(screen.getByLabelText('Ends (Nigeria time)'), '2027-01-10T20:00');
    // The prize is off by default, with its fields hidden.
    const prizeSwitch = screen.getByRole('switch', { name: 'This game has a prize' });
    expect(prizeSwitch).not.toBeChecked();
    expect(screen.queryByLabelText('Prize description')).not.toBeInTheDocument();
    await user.click(prizeSwitch);
    await user.type(screen.getByLabelText('Prize description'), 'Data');
    await user.clear(screen.getByLabelText('How many winners'));
    await user.type(screen.getByLabelText('How many winners'), '3');
    await user.type(screen.getByLabelText('How winners will be contacted'), 'By email');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    expect(api.createCompetition).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Campus Cup',
        type: 'university',
        group_ids: [11, 12],
        categories: ['Animals & Nature'],
        top_n: 3,
        min_players: 5,
        seconds: 30,
        starts_at: '2027-01-10T18:00',
        ends_at: '2027-01-10T20:00',
        has_prize: true,
        prize: 'Data',
        prize_winners: 3,
        prize_contact: 'By email',
        sponsor_name: null,
      }),
    );
    expect(api.groups).toHaveBeenCalledWith({ type: 'university', perPage: 500 });
  });

  it('shows the server\'s field errors', async () => {
    const user = userEvent.setup();
    const api = fakeApi({
      createCompetition: vi.fn().mockRejectedValue(new ApiError('Only 4 live puzzles.', 422, { puzzles: ['Only 4 live puzzles in those categories: pick fewer puzzles or more categories.'] })),
    });
    renderAt('/admin/competitions/new', '/admin/competitions/new', <AdminCompetitionScreen api={api} />);
    await user.type(await screen.findByLabelText('Name'), 'Cup');
    await user.type(screen.getByLabelText('Starts (Nigeria time)'), '2027-01-10T18:00');
    await user.type(screen.getByLabelText('Ends (Nigeria time)'), '2027-01-10T20:00');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText(/pick fewer puzzles or more categories/)).toBeInTheDocument();
  });

  it('sends no prize when the switch is off', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    renderAt('/admin/competitions/new', '/admin/competitions/new', <AdminCompetitionScreen api={api} />);
    await user.type(await screen.findByLabelText('Name'), 'Cup');
    await user.type(screen.getByLabelText('Starts (Nigeria time)'), '2027-01-10T18:00');
    await user.type(screen.getByLabelText('Ends (Nigeria time)'), '2027-01-10T20:00');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    const sent = api.createCompetition.mock.calls[0][0];
    expect(sent.has_prize).toBe(false);
    expect(sent).not.toHaveProperty('prize');
  });

  it('locks puzzles, rules and the prize once live: only the name and sponsor are sent', async () => {
    const user = userEvent.setup();
    const live = competition({ status: 'live', locked: true, players: 4, entries: 6, has_prize: true, prize: 'Data', prize_winners: 3, prize_contact: 'By email' });
    const api = fakeApi({ competition: vi.fn().mockResolvedValue(live), updateCompetition: vi.fn().mockResolvedValue(live) });
    renderAt('/admin/competitions/5', '/admin/competitions/:id', <AdminCompetitionScreen api={api} />);

    expect(await screen.findByText(/It has started: puzzles, groups, times and scoring rules are locked/)).toBeInTheDocument();
    expect(screen.getByLabelText('Puzzles')).toBeDisabled();
    expect(screen.getByLabelText('Top scorers counted')).toBeDisabled();
    expect(screen.getByLabelText('Starts (Nigeria time)')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Reshuffle puzzles' })).not.toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'This game has a prize' })).toBeDisabled();
    expect(screen.getByLabelText('Prize description')).toBeDisabled();
    expect(screen.getByText(/The prize can't be added, changed or removed once the game has started/)).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Name'));
    await user.type(screen.getByLabelText('Name'), 'Campus Cup Finals');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.updateCompetition).toHaveBeenCalledWith(5, { name: 'Campus Cup Finals', sponsor_name: null });
  });

  it('schedules a draft, and asks for a reason before cancelling', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    renderAt('/admin/competitions/5', '/admin/competitions/:id', <AdminCompetitionScreen api={api} />);

    await user.click(await screen.findByRole('button', { name: 'Schedule' }));
    expect(api.scheduleCompetition).toHaveBeenCalledWith(5);
    expect(await screen.findByText(/Scheduled: players can see it/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel…' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Cancel this competition?' }));
    expect(sheet.getByRole('button', { name: 'Cancel competition' })).toBeDisabled();
    await user.type(sheet.getByLabelText('Reason (players see it)'), 'Venue problem');
    await user.click(sheet.getByRole('button', { name: 'Cancel competition' }));
    expect(api.cancelCompetition).toHaveBeenCalledWith(5, 'Venue problem');
  });

  it('disqualifies a player only with a reason, and exports the results', async () => {
    const user = userEvent.setup();
    const row = { entry_id: 9, user_id: 40, name: 'Cheat', group: { id: 11, name: 'Unilag' }, started: true, points: 300, solved: 3, time_ms: 40_000, finished: true, counted: true, not_counted: null, disqualified: false, disqualified_reason: null };
    const api = fakeApi({
      competition: vi.fn().mockResolvedValue(competition({ status: 'live', locked: true })),
      entries: vi.fn().mockResolvedValue({ rows: [row], groups: [] }),
      disqualify: vi.fn().mockResolvedValue({ rows: [{ ...row, counted: false, not_counted: 'disqualified', disqualified: true, disqualified_reason: 'Shared answers' }], groups: [] }),
    });
    renderAt('/admin/competitions/5', '/admin/competitions/:id', <AdminCompetitionScreen api={api} />);

    expect(await screen.findByText(/Unilag · 300 pts · 3 solved/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Disqualify…' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Disqualify Cheat?' }));
    expect(sheet.getByRole('button', { name: 'Disqualify' })).toBeDisabled();
    await user.type(sheet.getByLabelText('Reason (admins only)'), 'Shared answers');
    await user.click(sheet.getByRole('button', { name: 'Disqualify' }));
    expect(api.disqualify).toHaveBeenCalledWith(5, 9, 'Shared answers');
    expect(await screen.findByText('Disqualified: Shared answers')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reinstate' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(api.downloadResults).toHaveBeenCalledWith(5, 'CUP123');
  });

  it('turns an ISO time into a Nigeria-time field value', () => {
    expect(toLagosInput('2027-01-10T17:00:00Z')).toBe('2027-01-10T18:00');
    expect(toLagosInput(null)).toBe('');
  });
});

describe('admin groups', () => {
  const groupsApi = (extra = {}) => ({
    groups: vi.fn(({ type }) =>
      Promise.resolve({
        items: type === 'university' ? unis : type === 'faculty' ? [{ id: 21, type: 'faculty', name: 'Science', full_name: 'Science, Unilag', parent: { id: 11, name: 'Unilag' }, players: 0, children: 0, fixed: false }] : [],
        page: 1,
        lastPage: 1,
        total: 2,
      }),
    ),
    createGroup: vi.fn().mockResolvedValue({ id: 30, type: 'faculty', name: 'Arts', full_name: 'Arts, Unilag' }),
    updateGroup: vi.fn(),
    mergeGroup: vi.fn().mockResolvedValue({ id: 11, type: 'university', name: 'Unilag', full_name: 'Unilag' }),
    importGroups: vi.fn(),
    ...extra,
  });

  it('adds a faculty inside a university', async () => {
    const user = userEvent.setup();
    const api = groupsApi();
    renderAt('/admin/groups', '/admin/groups', <AdminGroupsScreen api={api} />);

    expect(await screen.findByText('Unilag')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '+ Add' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Add a group' }));
    await user.selectOptions(sheet.getByLabelText('Type'), 'faculty');
    await user.selectOptions(await sheet.findByLabelText('In which university?'), '11');
    await user.type(sheet.getByLabelText('Name'), 'Arts');
    await user.click(sheet.getByRole('button', { name: 'Save' }));
    expect(api.createGroup).toHaveBeenCalledWith({ type: 'faculty', name: 'Arts', parent_id: 11 });
    expect(await screen.findByText('Added Arts, Unilag.')).toBeInTheDocument();
  });

  it('merges a duplicate only after picking the group to keep', async () => {
    const user = userEvent.setup();
    const api = groupsApi();
    renderAt('/admin/groups', '/admin/groups', <AdminGroupsScreen api={api} />);

    await user.click(await screen.findByRole('button', { name: 'Merge UI' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Merge UI?' }));
    expect(sheet.getByRole('button', { name: 'Merge' })).toBeDisabled();
    await user.selectOptions(sheet.getByLabelText('Keep this group'), '11');
    await user.click(sheet.getByRole('button', { name: 'Merge into Unilag' }));
    expect(api.mergeGroup).toHaveBeenCalledWith(12, '11');
  });

  it('checks a CSV first, shows the problems, and imports only a clean file', async () => {
    const user = userEvent.setup();
    const api = groupsApi({
      importGroups: vi
        .fn()
        .mockResolvedValueOnce({ created: 1, skipped: 0, errors: [{ line: 3, message: 'Unknown type "planet".' }], rows: [], saved: false })
        .mockResolvedValueOnce({ created: 1, skipped: 0, errors: [], rows: [], saved: false })
        .mockResolvedValueOnce({ created: 1, skipped: 0, errors: [], rows: [], saved: true }),
    });
    renderAt('/admin/groups', '/admin/groups', <AdminGroupsScreen api={api} />);

    await user.click(await screen.findByRole('button', { name: 'Import CSV' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Import groups from CSV' }));
    const box = sheet.getByLabelText('Or paste it');
    await user.type(box, 'type,name{enter}custom,Team A{enter}planet,Mars');
    await user.click(sheet.getByRole('button', { name: 'Check' }));
    expect(api.importGroups).toHaveBeenLastCalledWith('type,name\ncustom,Team A\nplanet,Mars', true);
    expect(await sheet.findByText('Line 3: Unknown type "planet".')).toBeInTheDocument();
    expect(sheet.getByRole('button', { name: /^Import/ })).toBeDisabled();

    await user.clear(box);
    await user.type(box, 'type,name{enter}custom,Team A');
    await user.click(sheet.getByRole('button', { name: 'Check' }));
    await user.click(await sheet.findByRole('button', { name: 'Import 1' }));
    expect(api.importGroups).toHaveBeenLastCalledWith('type,name\ncustom,Team A', false);
    expect(await screen.findByText('Imported 1 group.')).toBeInTheDocument();
  });
});
