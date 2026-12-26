import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { AuthProvider } from '../auth/AuthContext';
import { ApiError } from '../api/client';
import { setToken } from '../api/token';
import AdminBrandsScreen, { logoProblem } from './AdminBrandsScreen';
import AdminSponsoredGamesScreen from './AdminSponsoredGamesScreen';
import AdminSponsoredScreen from './AdminSponsoredScreen';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), googleSignIn: vi.fn(), fetchMe: vi.fn(), logout: vi.fn() }));

// The preview's object URL: jsdom can't read a test file's bytes.
beforeAll(() => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});
afterEach(() => setToken(null));

function renderAt(path, pattern, element) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route path={pattern} element={element} />
          <Route path="/admin/sponsored/:id" element={element} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

const brand = { id: 3, name: 'Acme Data', logo_url: null, colour: '#123ABC', website: 'https://acme.example', contact: 'Tunde, marketing', games: 1 };
const meta = { types: ['open_window'], categories: ['Animals & Nature', 'Everyday Life'], seconds: [15, 30, 45, 60], puzzles_min: 5, puzzles_max: 30, room_max_players: 20, timezone: 'Africa/Lagos' };
const game = (extra = {}) => ({
  id: 8,
  code: 'ACME234567',
  title: 'Acme Quiz Night',
  type: 'open_window',
  status: 'draft',
  locked: false,
  brand,
  message: null,
  rules: null,
  puzzle_source: 'category',
  category: null,
  puzzles: 10,
  seconds: 30,
  starts_at: '2027-01-10T17:00:00.000Z',
  ends_at: '2027-01-12T17:00:00.000Z',
  player_limit: null,
  visibility: 'public',
  has_prize: false,
  prize: null,
  prize_winners: null,
  prize_contact: null,
  cancelled_reason: null,
  results_final: false,
  url: 'https://play.example.com/sponsored/ACME234567',
  players: 0,
  puzzle_list: [],
  ...extra,
});
const report = { players: 4, finished: 3, completion_rate: 0.75, shares: 2, link_clicks: 5, page_opens: 40, not_counted: 1, top: [{ rank: 1, user_id: 4, name: 'Tobi', solved: 9, time_ms: 200_000 }], results_final: false };

function fakeApi(extra = {}) {
  return {
    brands: vi.fn().mockResolvedValue({ items: [brand] }),
    createBrand: vi.fn().mockResolvedValue({ ...brand, id: 4 }),
    updateBrand: vi.fn().mockResolvedValue(brand),
    uploadBrandLogo: vi.fn().mockResolvedValue(brand),
    removeBrandLogo: vi.fn(),
    sponsoredGames: vi.fn().mockResolvedValue({ items: [], meta }),
    sponsoredGame: vi.fn().mockResolvedValue(game()),
    createSponsoredGame: vi.fn().mockResolvedValue(game()),
    updateSponsoredGame: vi.fn().mockResolvedValue(game()),
    duplicateSponsoredGame: vi.fn(),
    reshuffleSponsoredGame: vi.fn().mockResolvedValue(game()),
    scheduleSponsoredGame: vi.fn().mockResolvedValue(game({ status: 'scheduled' })),
    cancelSponsoredGame: vi.fn().mockResolvedValue(game({ status: 'cancelled', locked: true, cancelled_reason: 'Brand pulled out' })),
    sponsoredReport: vi.fn().mockResolvedValue(report),
    downloadSponsoredCsv: vi.fn().mockResolvedValue(undefined),
    searchPuzzles: vi.fn().mockResolvedValue([{ id: 31, answer: 'TEST ONE', category: 'Everyday Life' }, { id: 32, answer: 'TEST TWO', category: 'Everyday Life' }]),
    ...extra,
  };
}

describe('admin brands', () => {
  it('turns away SVG and files over 6 MB before uploading', () => {
    expect(logoProblem(new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }))).toMatch(/no SVG/);
    expect(logoProblem({ type: 'image/png', size: 6 * 1024 * 1024 + 1 })).toMatch(/6 MB/);
    expect(logoProblem({ type: 'image/jpeg', size: 5 * 1024 * 1024 })).toBeNull();
    expect(logoProblem(new File(['x'], 'logo.webp', { type: 'image/webp' }))).toBeNull();
  });

  it('adds a brand with a logo preview, then uploads the logo', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const api = fakeApi();
    renderAt('/admin/brands', '/admin/brands', <AdminBrandsScreen api={api} />);
    expect(await screen.findByText('Acme Data')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '+ New brand' }));
    await user.type(screen.getByLabelText('Name'), 'Zed Foods');
    await user.type(screen.getByLabelText('Brand colour'), '#ff0000');
    await user.type(screen.getByLabelText('Contact (admins only, never shown to players)'), 'ops desk');

    await user.upload(screen.getByLabelText('Logo file'), new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }));
    expect(screen.getByText(/no SVG/)).toBeInTheDocument();
    expect(screen.queryByAltText('Logo preview')).not.toBeInTheDocument();

    const png = new File(['png'], 'logo.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText('Logo file'), png);
    expect(screen.getByAltText('Logo preview')).toBeInTheDocument();
    expect(screen.getByText('Preview: uploads when you save')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save brand' }));
    expect(api.createBrand).toHaveBeenCalledWith({ name: 'Zed Foods', colour: '#FF0000', website: null, contact: 'ops desk' });
    expect(api.uploadBrandLogo).toHaveBeenCalledWith(4, png);
  });
});

describe('admin sponsored games', () => {
  it('lists the games', async () => {
    const api = fakeApi({
      sponsoredGames: vi.fn().mockResolvedValue({ items: [{ id: 8, code: 'ACME234567', title: 'Acme Quiz Night', brand: 'Acme Data', type: 'open_window', visibility: 'invite', status: 'live', starts_at: '2027-01-10T17:00:00Z', ends_at: '2027-01-12T17:00:00Z', players: 12 }], meta }),
    });
    renderAt('/admin/sponsored', '/admin/sponsored', <AdminSponsoredGamesScreen api={api} />);
    const row = await screen.findByRole('link', { name: /Acme Quiz Night/ });
    expect(within(row).getByText(/Acme Data · .* · 12 players · invite only/)).toBeInTheDocument();
    expect(within(row).getByText('Live')).toBeInTheDocument();
  });

  it('creates a draft in Nigeria time, with the prize off by default and its fields hidden', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    renderAt('/admin/sponsored/new', '/admin/sponsored/new', <AdminSponsoredScreen api={api} />);

    await user.selectOptions(await screen.findByLabelText('Brand'), '3');
    await user.type(screen.getByLabelText('Title'), 'Acme Quiz Night');
    await user.type(screen.getByLabelText('Starts (Nigeria time)'), '2027-01-10T18:00');
    await user.type(screen.getByLabelText('Ends (Nigeria time)'), '2027-01-12T18:00');
    expect(screen.getByRole('switch', { name: 'This game has a prize' })).not.toBeChecked();
    expect(screen.queryByLabelText('Prize description')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Live: everyone starts together \(up to 20 players\)/)).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    expect(api.createSponsoredGame).toHaveBeenCalledWith({
      title: 'Acme Quiz Night',
      message: null,
      rules: null,
      brand_id: 3,
      type: 'open_window',
      puzzle_source: 'category',
      category: null,
      puzzles: 10,
      seconds: 30,
      starts_at: '2027-01-10T18:00',
      ends_at: '2027-01-12T18:00',
      player_limit: null,
      visibility: 'public',
      has_prize: false,
    });
  });

  it('turns the prize on (all three fields), and hand-picks puzzles in order', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    renderAt('/admin/sponsored/8', '/admin/sponsored/:id', <AdminSponsoredScreen api={api} />);

    await user.click(await screen.findByRole('switch', { name: 'This game has a prize' }));
    await user.type(screen.getByLabelText('Prize description'), 'Airtime');
    await user.clear(screen.getByLabelText('How many winners'));
    await user.type(screen.getByLabelText('How many winners'), '5');
    await user.type(screen.getByLabelText('How winners will be contacted'), 'In the app');

    await user.click(screen.getByLabelText('Hand-picked'));
    await user.type(screen.getByLabelText('Find a puzzle'), 'test');
    await user.click(screen.getByRole('button', { name: 'Find' }));
    expect(api.searchPuzzles).toHaveBeenCalledWith('test');
    const found = within(await screen.findByRole('list', { name: 'Matching puzzles' }));
    await user.click(found.getAllByRole('button', { name: 'Add' })[0]);
    await user.click(found.getAllByRole('button', { name: 'Add' })[0]);
    await user.click(screen.getByRole('button', { name: 'Move TEST TWO up' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(api.updateSponsoredGame).toHaveBeenCalledWith(
      8,
      expect.objectContaining({ puzzle_source: 'picked', category: null, puzzles: 2, puzzle_ids: [32, 31], has_prize: true, prize: 'Airtime', prize_winners: 5, prize_contact: 'In the app' }),
    );
  });

  it('shows the prize rules from the server', async () => {
    const user = userEvent.setup();
    const api = fakeApi({ updateSponsoredGame: vi.fn().mockRejectedValue(new ApiError('Describe the prize.', 422, { prize: ['Describe the prize.'] })) });
    renderAt('/admin/sponsored/8', '/admin/sponsored/:id', <AdminSponsoredScreen api={api} />);
    await user.click(await screen.findByRole('switch', { name: 'This game has a prize' }));
    // Skip the browser's required check to see the server's answer.
    screen.getByLabelText('Prize description').removeAttribute('required');
    screen.getByLabelText('How winners will be contacted').removeAttribute('required');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findAllByText('Describe the prize.')).not.toHaveLength(0);
  });

  it('once live, locks everything but the title, message and rules, and sends only those', async () => {
    const user = userEvent.setup();
    const live = game({ status: 'live', locked: true, players: 4, has_prize: true, prize: 'Airtime', prize_winners: 5, prize_contact: 'In the app' });
    const api = fakeApi({ sponsoredGame: vi.fn().mockResolvedValue(live), updateSponsoredGame: vi.fn().mockResolvedValue(live) });
    renderAt('/admin/sponsored/8', '/admin/sponsored/:id', <AdminSponsoredScreen api={api} />);

    expect(await screen.findByText(/It has started: puzzles, timing, the player limit, the brand and the prize are locked/)).toBeInTheDocument();
    expect(screen.getByLabelText('Brand')).toBeDisabled();
    expect(screen.getByLabelText('Rounds')).toBeDisabled();
    expect(screen.getByLabelText('Starts (Nigeria time)')).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'This game has a prize' })).toBeDisabled();
    expect(screen.getByLabelText('Prize description')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Reshuffle puzzles' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toBeEnabled();

    await user.type(screen.getByLabelText('Short message (optional)'), 'Good luck!');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.updateSponsoredGame).toHaveBeenCalledWith(8, { title: 'Acme Quiz Night', message: 'Good luck!', rules: null });
  });

  it('shows the brand report and exports the CSV', async () => {
    const user = userEvent.setup();
    const api = fakeApi({ sponsoredGame: vi.fn().mockResolvedValue(game({ status: 'live', locked: true, players: 4 })) });
    renderAt('/admin/sponsored/8', '/admin/sponsored/:id', <AdminSponsoredScreen api={api} />);

    const r = within(await screen.findByRole('region', { name: 'Brand report' }));
    expect(await r.findByText('75%')).toBeInTheDocument();
    expect(r.getByText('link clicks').closest('li')).toHaveTextContent('5');
    expect(r.getByText('page opens').closest('li')).toHaveTextContent('40');
    expect(r.getByText('Tobi')).toBeInTheDocument();
    expect(r.getByText(/no emails or phone numbers/)).toBeInTheDocument();
    await user.click(r.getByRole('button', { name: 'Export CSV' }));
    expect(api.downloadSponsoredCsv).toHaveBeenCalledWith(8, 'ACME234567');
  });

  it('makes a live game with an optional start time and no end time', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    renderAt('/admin/sponsored/new', '/admin/sponsored/new', <AdminSponsoredScreen api={api} />);

    await user.selectOptions(await screen.findByLabelText('Brand'), '3');
    await user.type(screen.getByLabelText('Title'), 'Acme Live');
    await user.click(screen.getByLabelText(/Live: everyone starts together/));
    expect(screen.queryByLabelText('Ends (Nigeria time)')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Starts (Nigeria time, optional)')).not.toBeRequired();
    expect(screen.getByText(/Leave the start empty to start it yourself/)).toBeInTheDocument();
    expect(screen.getByLabelText('Player limit (optional)')).toHaveAttribute('max', '20');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    const sent = api.createSponsoredGame.mock.calls[0][0];
    expect(sent).toMatchObject({ type: 'live', starts_at: null });
    expect(sent).not.toHaveProperty('ends_at');
  });

  it('starts a scheduled live game now after a confirm, and links to the host view', async () => {
    const user = userEvent.setup();
    const scheduledLive = game({ type: 'live', status: 'scheduled', ends_at: null, starts_at: null, room_code: 'ROOM42', room_players: 3, seats: 20, started_at: null });
    const api = fakeApi({
      sponsoredGame: vi.fn().mockResolvedValue(scheduledLive),
      startSponsoredGame: vi.fn().mockResolvedValue({ ...scheduledLive, status: 'live', locked: true, started_at: '2027-01-10T17:00:00Z' }),
    });
    renderAt('/admin/sponsored/8', '/admin/sponsored/:id', <AdminSponsoredScreen api={api} />);

    expect(await screen.findByText(/3 of 20 in the lobby\. No start time: start it when you're ready\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open host view' })).toHaveAttribute('href', '/room/ROOM42');
    // The type can't change once scheduled.
    expect(screen.getByLabelText(/Live: everyone starts together/)).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Start now' }));
    const sheet = within(await screen.findByRole('dialog'));
    expect(sheet.getByText(/3 players are in the lobby/)).toBeInTheDocument();
    await user.click(sheet.getByRole('button', { name: 'Start now' }));
    expect(api.startSponsoredGame).toHaveBeenCalledWith(8);
  });

  it('says when nobody had joined at the start time', async () => {
    const api = fakeApi({
      sponsoredGame: vi.fn().mockResolvedValue(game({ type: 'live', status: 'scheduled', ends_at: null, room_code: 'ROOM42', room_players: 0, seats: 20, start_missed: true })),
    });
    renderAt('/admin/sponsored/8', '/admin/sponsored/:id', <AdminSponsoredScreen api={api} />);
    expect(await screen.findByText(/Nobody had joined at the start time, so it's waiting for you/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start now' })).toBeDisabled();
  });

  it('schedules a draft, and asks for a reason before cancelling', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    renderAt('/admin/sponsored/8', '/admin/sponsored/:id', <AdminSponsoredScreen api={api} />);

    await user.click(await screen.findByRole('button', { name: 'Schedule' }));
    expect(api.scheduleSponsoredGame).toHaveBeenCalledWith(8);
    await user.click(await screen.findByRole('button', { name: 'Cancel…' }));
    const sheet = within(await screen.findByRole('dialog'));
    expect(sheet.getByRole('button', { name: 'Cancel game' })).toBeDisabled();
    await user.type(sheet.getByLabelText('Reason (players see it)'), 'Brand pulled out');
    await user.click(sheet.getByRole('button', { name: 'Cancel game' }));
    expect(api.cancelSponsoredGame).toHaveBeenCalledWith(8, 'Brand pulled out');
  });
});
