import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/renderApp';
import { sound } from '../sound/sound';
import { setToken } from '../api/token';
import { ApiError } from '../api/client';
import { toRoom, toRoomState } from '../multiplayer/adapters';
import { createFakeEcho } from '../test/fakeEcho';
import { HOST_ID, events, guestXpEntry, host, player, serverRoom, serverRound, serverState, xpEntry } from '../test/serverFixtures';
import { jsonResponse } from '../test/fakeFetch';
import * as authApi from '../api/auth';
import * as roomsApi from '../api/rooms';
import * as categoriesApi from '../api/categories';
import { resetCategoriesCache } from '../categories/useCategories';

vi.mock('../api/auth', () => ({ login: vi.fn(), fetchMe: vi.fn(), logout: vi.fn() }));
vi.mock('../api/rooms', () => ({
  createRoom: vi.fn(),
  joinRoom: vi.fn(),
  startRoom: vi.fn(),
  fetchRoomState: vi.fn(),
  leaveRoom: vi.fn(),
  joinAsGuest: vi.fn(),
}));

vi.mock('../api/categories', () => ({ fetchCategories: vi.fn() }));

const CATEGORIES = {
  categories: [
    { name: 'Food', puzzles: 8, beginner: 5, standard: 3, playable: false },
    { name: 'Football', puzzles: 20, beginner: 6, standard: 14, playable: true },
  ],
  mix: { puzzles: 28, beginner: 16, standard: 12 },
  minPuzzles: 15,
};

let echo;
let echoError = null;
vi.mock('../realtime/echo', () => ({
  getEcho: () => {
    if (echoError) throw echoError;
    return echo;
  },
  disconnectEcho: () => {},
}));

const CH = 'room.ABC234';
const emit = (event, payload) => act(() => echo.emit(CH, event, payload));

const snapshot = (raw, opts) => toRoomState(serverState(raw, opts));

/** The room as both join (RoomResource) and GET /state (RoomStateService) return it. */
function mockRoom(raw, stateOpts) {
  roomsApi.joinRoom.mockResolvedValue(toRoom(raw));
  roomsApi.fetchRoomState.mockResolvedValue(snapshot(raw, stateOpts));
}

/** The admin host only ever reads /state (never /join). */
function mockHostedRoom(raw, stateOpts) {
  roomsApi.fetchRoomState.mockResolvedValue(snapshot(raw, { meId: HOST_ID, ...stateOpts }));
}

function signIn(me = { id: 1, name: 'Ann' }) {
  setToken('tok');
  authApi.fetchMe.mockResolvedValue(me);
}

beforeEach(() => {
  vi.clearAllMocks();
  resetCategoriesCache();
  categoriesApi.fetchCategories.mockResolvedValue(CATEGORIES);
  echo = createFakeEcho();
  echoError = null;
  vi.stubEnv('VITE_API_URL', 'https://api.test');
});
afterEach(() => {
  vi.restoreAllMocks();
  setToken(null);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** Home's "Host a match" opens the host settings in a sheet. */
async function openHost() {
  await userEvent.click(await screen.findByRole('button', { name: 'Host a match' }));
}

describe('home', () => {
  it('admins create a room with the default settings and host it without joining', async () => {
    const user = userEvent.setup();
    signIn(host);
    const raw = serverRoom({ players: [] });
    roomsApi.createRoom.mockResolvedValue(toRoom(raw));
    mockHostedRoom(raw);
    renderApp('/');
    await openHost();

    expect(await screen.findByRole('radio', { name: '10 rounds' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '30 sec' })).toBeChecked();
    expect(screen.getByRole('radio', { name: /^Mix\s?Every category/ })).toBeChecked();
    expect(screen.getByText('Ranked game: counts for the boards')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create room' }));
    expect(roomsApi.createRoom).toHaveBeenCalledWith({
      category: null, difficulty: 'beginner', rounds: 10, seconds: 30, name: undefined, play: false, // admins run the game without playing
    });

    expect(await screen.findByLabelText('Game PIN A B C 2 3 4')).toBeInTheDocument();
    expect(screen.getByText("You're hosting")).toBeInTheDocument();
    expect(screen.getByText('No players yet. Share the PIN above.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Game' })).toBeDisabled();
    expect(screen.queryByText("Friendly game: doesn't count for boards")).not.toBeInTheDocument();
    expect(roomsApi.joinRoom).not.toHaveBeenCalled();
  });

  it('hosts a friendly 5-round Football room with 45 second rounds', async () => {
    const user = userEvent.setup();
    signIn(host);
    const raw = serverRoom({ players: [], category: 'Football', difficulty: 'mixed', rounds_total: 5, round_seconds: 45, name: 'Office', is_ranked: false });
    roomsApi.createRoom.mockResolvedValue(toRoom(raw));
    mockHostedRoom(raw);
    renderApp('/');
    await openHost();

    await user.click(await screen.findByRole('radio', { name: /Football/ }));
    // A category plays all of its puzzles: no difficulty to pick
    expect(screen.queryByRole('radio', { name: 'Beginner' })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Food/ })).toBeDisabled();
    expect(screen.getByText('Coming soon')).toBeInTheDocument();
    expect(screen.getByText('Ranked game: counts for the boards')).toBeInTheDocument(); // a category alone stays ranked
    await user.click(screen.getByRole('radio', { name: '5 rounds' }));
    await user.click(screen.getByRole('radio', { name: '45 sec' }));
    expect(screen.getByText("Friendly game: doesn't count for boards")).toBeInTheDocument();
    await user.type(screen.getByLabelText('Room name (optional)'), 'Office');
    await user.click(screen.getByRole('button', { name: 'Create room' }));
    expect(roomsApi.createRoom).toHaveBeenCalledWith({
      category: 'Football', difficulty: undefined, rounds: 5, seconds: 45, name: 'Office', play: false,
    });

    // The lobby keeps showing the settings, and the friendly label
    const settings = await screen.findByLabelText('Room settings');
    expect(settings).toHaveTextContent('Office');
    expect(settings).toHaveTextContent('Football · 5 rounds · 45 sec each');
    expect(settings).toHaveTextContent("Friendly game: doesn't count for boards");
  });

  it('turns off round counts the pool cannot fill, and shows server errors', async () => {
    const user = userEvent.setup();
    signIn(host);
    const msg = 'Food is coming soon: it has 8 of the 15 puzzles it needs.';
    roomsApi.createRoom.mockRejectedValue(new ApiError(msg, 422, { category: [msg] }));
    renderApp('/');
    await openHost();

    // Mix at Standard has 12 puzzles: 15 rounds is off, and 15 drops to 10
    await user.click(await screen.findByRole('radio', { name: '15 rounds' }));
    await user.click(screen.getByRole('radio', { name: 'Standard' }));
    expect(screen.getByRole('radio', { name: '15 rounds' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: '10 rounds' })).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Create room' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(msg);
  });

  it('offers Mix only when the categories cannot load', async () => {
    signIn(host);
    categoriesApi.fetchCategories.mockRejectedValue(new Error('offline'));
    renderApp('/');
    await openHost();

    expect(await screen.findByText('Could not load the categories, so Mix it is.')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /^Mix\s?Every category/ })).toBeChecked();
    expect(screen.queryByRole('radio', { name: /Football/ })).not.toBeInTheDocument();
  });

  it('members host too, and play in their own match by default', async () => {
    const user = userEvent.setup();
    signIn();
    const raw = serverRoom({ host_id: 1, players: [player(1, 'Ann')], join_url: 'https://trivia.test/room/ABC234' });
    roomsApi.createRoom.mockResolvedValue(toRoom(raw));
    mockRoom(raw);
    renderApp('/');
    await openHost();

    const play = await screen.findByRole('checkbox', { name: /I'll play too/ });
    expect(play).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Create room' }));
    expect(roomsApi.createRoom).toHaveBeenCalledWith(expect.objectContaining({ rounds: 10, seconds: 30, play: true }));

    // A playing host gets the player lobby, with Start and the share link
    expect(await screen.findByText('Ann (you)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Game' })).toBeEnabled();
    expect(await screen.findByAltText('Scan to join room ABC234')).toBeInTheDocument();
    expect(screen.getByText('trivia.test/room/ABC234')).toBeInTheDocument();
    // The host never calls /join (the server answers 422 for the host)
    expect(roomsApi.joinRoom).not.toHaveBeenCalled();
  });

  it('joins by code (cleaned to upper case) and shows join errors', async () => {
    const user = userEvent.setup();
    signIn();
    roomsApi.joinRoom.mockRejectedValueOnce(new ApiError('This room is full.', 422));
    renderApp('/');

    // "Join with code" opens the code form in a sheet.
    await user.click(await screen.findByRole('button', { name: 'Join with code' }));
    await user.type(screen.getByLabelText('Room code'), 'abc-234');
    expect(screen.getByLabelText('Room code')).toHaveValue('ABC234');
    await user.click(screen.getByRole('button', { name: 'Join room' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This room is full.');
    expect(roomsApi.joinRoom).toHaveBeenCalledWith('ABC234');
  });
});

describe('room', () => {
  it('plays a full match: lobby, live round, intermission, next round, results', async () => {
    const user = userEvent.setup();
    signIn();
    mockRoom(serverRoom());
    const fetchMock = jsonResponse(200, { data: { round: 1, correct: true, points: 92, score: 92 } });
    vi.stubGlobal('fetch', fetchMock);

    renderApp('/room/abc234');

    // Lobby
    expect(await screen.findByLabelText('2 of 20 players')).toBeInTheDocument();
    emit('PlayerJoined', events.playerJoined(player(3, 'Cy')));
    expect(screen.getByLabelText('3 of 20 players')).toBeInTheDocument();

    // Players can't start: the host does, and the match arrives by events
    expect(screen.queryByRole('button', { name: 'Start Game' })).not.toBeInTheDocument();
    emit('MatchStarted', events.matchStarted([player(1, 'Ann'), player(2, 'Bob'), player(3, 'Cy')]));
    emit('RoundStarted', events.roundStarted(1));
    expect(await screen.findByText('Category 1')).toBeInTheDocument();
    expect(screen.getByText('Round 1 of 10')).toBeInTheDocument();
    expect(screen.getByRole('timer')).toHaveTextContent(/^(29|30)$/);
    expect(screen.queryByRole('button', { name: 'Hint' })).not.toBeInTheDocument();

    // Another player solves it
    emit('AnswerResult', events.answerResult(2, 1));
    expect(screen.getByText('1 player has solved it')).toBeInTheDocument();

    // I answer: 🐻 then B=W, checked by the server
    const bank = within(screen.getByRole('region', { name: 'Tile bank' }));
    await user.click(bank.getByRole('button', { name: '🐻' }));
    await user.click(bank.getByRole('button', { name: 'B=W' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    expect(await screen.findByText('Correct! +92')).toBeInTheDocument();
    expect(screen.getByLabelText('Total score 92')).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.test/api/rooms/ABC234/answer');
    expect(JSON.parse(init.body)).toEqual({ tile_ids: ['a1', 'b1'] });
    expect(init.headers.Authorization).toBe('Bearer tok');

    // Round ends: my result, the next-round countdown, and the live scoreboard
    const scoreboard = [player(1, 'Ann', 92), player(2, 'Bob', 80), player(3, 'Cy', 0)];
    emit(
      'RoundEnded',
      events.roundEnded(1, scoreboard, {
        results: [
          { user_id: 1, correct: true, points: 92 },
          { user_id: 2, correct: true, points: 80 },
          { user_id: 3, correct: false, points: 0 },
        ],
      }),
    );
    expect(screen.getByRole('heading', { name: 'Round 1 results' })).toBeInTheDocument();
    expect(screen.getByText('2 of 3 solved')).toBeInTheDocument();
    expect(screen.getByText('Fastest: Ann')).toBeInTheDocument();
    expect(screen.getByText('You got it! +92')).toBeInTheDocument();
    expect(screen.getByText("You're in 1st place")).toBeInTheDocument();
    expect(screen.getByText('Next round starts in')).toHaveTextContent(/Next round starts in[45]$/);
    const board = within(screen.getByRole('region', { name: 'Live scoreboard' }));
    expect(board.getAllByRole('listitem')[0]).toHaveTextContent('Ann (you)+92');

    // Next round arrives with fresh tiles
    emit('RoundStarted', events.roundStarted(2));
    expect(screen.getByText('Category 2')).toBeInTheDocument();
    expect(screen.queryByText('Correct! +92')).not.toBeInTheDocument();

    // Last round ends, then the match
    emit('RoundEnded', events.roundEnded(2, scoreboard, { isLast: true }));
    expect(screen.getByText('Final results in')).toBeInTheDocument();
    emit('MatchEnded', events.matchEnded([player(2, 'Bob', 180), player(1, 'Ann', 92), player(3, 'Cy', 0)], [2]));
    expect(screen.getByRole('heading', { name: 'Bob wins!' })).toBeInTheDocument();
    expect(screen.getByText('10 rounds complete')).toBeInTheDocument();
    expect(screen.getByText('You finished 2nd')).toBeInTheDocument();
    expect(screen.getByText('out of 3 players')).toBeInTheDocument();
    const podium = within(screen.getByRole('region', { name: 'Final results' }));
    expect(podium.getByText('180 pts')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play Again' })).toBeInTheDocument(); // any member can host
    expect(screen.getByRole('link', { name: 'Back to Home' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Leave' })).not.toBeInTheDocument();
  });

  it('players wait for the host (no handoff when a player leaves) and follow the match by events', async () => {
    signIn({ id: 2, name: 'Bob' });
    mockRoom(serverRoom());
    renderApp('/room/ABC234');

    expect(await screen.findByText('Only the host can start. Waiting for the host…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start Game' })).not.toBeInTheDocument();

    emit('PlayerLeft', events.playerLeft(1, { removed: true }));
    expect(screen.getByLabelText('1 of 20 players')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start Game' })).not.toBeInTheDocument();

    emit('MatchStarted', events.matchStarted());
    expect(screen.getByText(/first round is coming/)).toBeInTheDocument();
    emit('RoundStarted', events.roundStarted(1));
    expect(screen.getByText('Category 1')).toBeInTheDocument();
  });

  it('locks the board when the server deadline passes', async () => {
    signIn();
    mockRoom(serverRoom({ status: 'playing', current_round: serverRound(4, { secondsLeft: 0.3 }) }));
    renderApp('/room/ABC234');

    expect(await screen.findByText('Category 4')).toBeInTheDocument();
    expect(await screen.findByText(/Time's up/, {}, { timeout: 2000 })).toBeInTheDocument();
    const bank = within(screen.getByRole('region', { name: 'Tile bank' }));
    expect(bank.getByRole('button', { name: '🐻' })).toBeDisabled();
  });

  it('after a reload, an already-solved round shows as solved instead of an error', async () => {
    const user = userEvent.setup();
    signIn();
    mockRoom(serverRoom({ status: 'playing', current_round: serverRound(3) }));
    vi.stubGlobal('fetch', jsonResponse(409, { message: 'You already answered this round correctly.' }));
    renderApp('/room/ABC234');

    const bank = within(await screen.findByRole('region', { name: 'Tile bank' }));
    await user.click(bank.getByRole('button', { name: '🐻' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    expect(await screen.findByText('You already solved this round ✓')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('reloading after solving opens the round as already solved, board locked', async () => {
    signIn();
    mockRoom(serverRoom({ status: 'playing', current_round: serverRound(3), players: [player(1, 'Ann', 92), player(2, 'Bob')] }), {
      me: { answered_correctly: true, round_points: 92, attempts: 1 },
    });
    renderApp('/room/ABC234');

    expect(await screen.findByText('You already solved this round ✓')).toBeInTheDocument();
    expect(screen.getByText('+92', { exact: false })).toBeInTheDocument();
    expect(screen.getByLabelText('Total score 92')).toBeInTheDocument();
    const bank = within(screen.getByRole('region', { name: 'Tile bank' }));
    expect(bank.getByRole('button', { name: '🐻' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Check Answer' })).toBeDisabled();
  });

  it('reloading during the intermission shows the round results and next-round countdown', async () => {
    signIn();
    mockRoom(
      serverRoom({ status: 'playing', current_round: serverRound(2), players: [player(1, 'Ann', 60), player(2, 'Bob', 90)] }),
      {
        phase: 'intermission',
        nextRoundAt: new Date(Date.now() + 4000).toISOString(),
        roundResults: [
          { user_id: 1, correct: false, points: 0 },
          { user_id: 2, correct: true, points: 90 },
        ],
      },
    );
    renderApp('/room/ABC234');

    // The round's ends_at is still in the future (it ended early): the server's phase wins.
    expect(await screen.findByRole('heading', { name: 'Round 2 results' })).toBeInTheDocument();
    expect(screen.getByText('1 of 2 solved')).toBeInTheDocument();
    expect(screen.getByText('Missed this one')).toBeInTheDocument();
    expect(screen.getByText("You're in 2nd place")).toBeInTheDocument();
    expect(screen.getByText('Next round starts in')).toHaveTextContent(/[34]$/);
    const board = within(screen.getByRole('region', { name: 'Live scoreboard' }));
    expect(board.getAllByRole('listitem')[0]).toHaveTextContent('Bob');
    expect(board.getAllByRole('listitem')[0]).toHaveTextContent('+90');
    expect(board.getAllByRole('listitem')[1]).toHaveTextContent('Ann (you)+0');
    expect(screen.queryByRole('region', { name: 'Tile bank' })).not.toBeInTheDocument();
  });

  it('reloading a finished match shows the final results', async () => {
    signIn();
    mockRoom(serverRoom({ status: 'finished', players: [player(1, 'Ann', 300), player(2, 'Bob', 120)] }), { winnerIds: [1] });
    renderApp('/room/ABC234');
    expect(await screen.findByRole('heading', { name: 'Ann wins!' })).toBeInTheDocument();
    expect(screen.getByText('You finished 1st')).toBeInTheDocument();
  });

  it('falls back to the joined room, with a retry, if the state request fails on load', async () => {
    signIn();
    mockRoom(serverRoom());
    // Members read /state first (are they hosting?), then join and read it again
    roomsApi.fetchRoomState
      .mockRejectedValueOnce(new ApiError('Server error (500).', 500))
      .mockRejectedValueOnce(new ApiError('Server error (500).', 500));
    renderApp('/room/ABC234');
    expect(await screen.findByLabelText('2 of 20 players')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not refresh the room: Server error (500).');
  });

  it('rebuilds from the state endpoint after reconnecting', async () => {
    signIn();
    mockRoom(serverRoom());
    renderApp('/room/ABC234');
    await screen.findByLabelText('2 of 20 players');

    act(() => echo.setConnection('unavailable'));
    expect(screen.getByText('Connection lost. Reconnecting…')).toBeInTheDocument();

    // While offline the match started and moved on to round 2.
    roomsApi.fetchRoomState.mockResolvedValue(
      snapshot(serverRoom({ status: 'playing', current_round: serverRound(2), players: [player(1, 'Ann', 60), player(2, 'Bob')] })),
    );
    act(() => echo.setConnection('connected'));
    expect(await screen.findByText('Category 2')).toBeInTheDocument();
    expect(screen.getByLabelText('Total score 60')).toBeInTheDocument();
    expect(roomsApi.fetchRoomState).toHaveBeenCalledTimes(3); // initial load (before and after join) + reconnect
    expect(roomsApi.fetchRoomState).toHaveBeenLastCalledWith('ABC234');
    expect(roomsApi.joinRoom).toHaveBeenCalledTimes(2); // reconnect re-joins (idempotent) to mark us connected
    expect(screen.queryByText('Connection lost. Reconnecting…')).not.toBeInTheDocument();
  });

  it('shows a failed resync with a retry, keeping the room on screen', async () => {
    const user = userEvent.setup();
    signIn();
    mockRoom(serverRoom());
    renderApp('/room/ABC234');
    await screen.findByLabelText('2 of 20 players');
    roomsApi.fetchRoomState.mockRejectedValueOnce(new ApiError('Could not reach the server. Check your connection.', 0));

    act(() => echo.setConnection('unavailable'));
    act(() => echo.setConnection('connected'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not refresh the room');
    expect(screen.getByLabelText('2 of 20 players')).toBeInTheDocument();

    roomsApi.fetchRoomState.mockResolvedValueOnce(snapshot(serverRoom()));
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('still works without live updates if Reverb is misconfigured', async () => {
    signIn();
    echoError = new Error('You must pass your app key when you instantiate Pusher.');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockRoom(serverRoom());
    renderApp('/room/ABC234');
    expect(await screen.findByText('Live updates are not set up on this site.')).toBeInTheDocument();
    expect(screen.getByLabelText('2 of 20 players')).toBeInTheDocument();
  });

  it('leaves the room and goes home', async () => {
    const user = userEvent.setup();
    signIn();
    mockRoom(serverRoom());
    roomsApi.leaveRoom.mockResolvedValue();
    renderApp('/room/ABC234');
    await screen.findByLabelText('2 of 20 players');

    await user.click(screen.getByRole('button', { name: 'Leave room' }));
    expect(roomsApi.leaveRoom).toHaveBeenCalledWith('ABC234');
    expect(await screen.findByText('Hi, Ann')).toBeInTheDocument();
  });

  it('asks before leaving a running match', async () => {
    const user = userEvent.setup();
    signIn();
    mockRoom(serverRoom({ status: 'playing', current_round: serverRound(1) }));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderApp('/room/ABC234');
    await screen.findByText('Category 1');

    await user.click(screen.getByRole('button', { name: 'Leave' }));
    expect(confirm).toHaveBeenCalled();
    expect(roomsApi.leaveRoom).not.toHaveBeenCalled();
  });

  it('shows "no one scored" when the match ends with no winners', async () => {
    signIn();
    mockRoom(serverRoom({ status: 'playing', current_round: serverRound(1) }));
    renderApp('/room/ABC234');
    await screen.findByText('Category 1');
    emit('MatchEnded', events.matchEnded([player(1, 'Ann'), player(2, 'Bob')], []));
    expect(screen.getByRole('heading', { name: 'No winner this time' })).toBeInTheDocument();
  });

  it('shows an error for a room that cannot be joined', async () => {
    signIn();
    roomsApi.joinRoom.mockRejectedValue(new ApiError('No room found with that code.', 404));
    renderApp('/room/ZZZZZZ');
    expect(await screen.findByRole('alert')).toHaveTextContent('No room found with that code.');
    expect(screen.getByRole('link', { name: 'Back to home' })).toBeInTheDocument();
  });
});

describe('rejoining from home', () => {
  it('remembers an open room and offers Rejoin on home', async () => {
    const user = userEvent.setup();
    signIn();
    mockRoom(serverRoom());
    const { unmount } = renderApp('/room/ABC234');
    expect(await screen.findByLabelText('2 of 20 players')).toBeInTheDocument();
    unmount();

    renderApp('/');
    const card = within(await screen.findByRole('region', { name: 'Your room' }));
    expect(card.getByText('Room ABC234')).toBeInTheDocument();
    expect(card.getByText('Waiting in the lobby')).toBeInTheDocument();
    await user.click(card.getByRole('link', { name: 'Rejoin' }));
    expect(await screen.findByLabelText('2 of 20 players')).toBeInTheDocument();
  });

  it('labels a running match, and Quit match leaves and hides the card', async () => {
    const user = userEvent.setup();
    signIn();
    localStorage.setItem('rebus.room', JSON.stringify({ code: 'ABC234', userId: 1 }));
    roomsApi.fetchRoomState.mockResolvedValue(snapshot(serverRoom({ status: 'playing', current_round: serverRound() })));
    roomsApi.leaveRoom.mockResolvedValue();
    renderApp('/');
    const card = within(await screen.findByRole('region', { name: 'Your room' }));
    expect(card.getByText('Match in progress')).toBeInTheDocument();
    await user.click(card.getByRole('button', { name: 'Quit match' }));
    expect(roomsApi.leaveRoom).toHaveBeenCalledWith('ABC234');
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Your room' })).not.toBeInTheDocument());
    expect(localStorage.getItem('rebus.room')).toBeNull();
  });

  it('forgets rooms that are finished, gone, or belong to another user', async () => {
    signIn();
    localStorage.setItem('rebus.room', JSON.stringify({ code: 'ABC234', userId: 1 }));
    roomsApi.fetchRoomState.mockRejectedValueOnce(new ApiError('No room found with that code.', 404));
    const first = renderApp('/');
    await waitFor(() => expect(localStorage.getItem('rebus.room')).toBeNull());
    expect(screen.queryByRole('region', { name: 'Your room' })).not.toBeInTheDocument();
    first.unmount();

    localStorage.setItem('rebus.room', JSON.stringify({ code: 'ABC234', userId: 2 }));
    renderApp('/');
    expect(await screen.findByText('Hi, Ann')).toBeInTheDocument();
    expect(roomsApi.fetchRoomState).toHaveBeenCalledTimes(1); // another user's room is never looked up
  });

  it('leaving from the lobby forgets the room', async () => {
    const user = userEvent.setup();
    signIn();
    mockRoom(serverRoom());
    roomsApi.leaveRoom.mockResolvedValue();
    renderApp('/room/ABC234');
    await user.click(await screen.findByRole('button', { name: 'Leave room' }));
    expect(await screen.findByText('Hi, Ann')).toBeInTheDocument();
    expect(localStorage.getItem('rebus.room')).toBeNull();
  });
});

describe('admin host', () => {
  it('starts once a player joins, then watches the round without answering', async () => {
    const user = userEvent.setup();
    signIn(host);
    mockHostedRoom(serverRoom({ players: [], difficulty: 'mixed' }));
    roomsApi.startRoom.mockResolvedValue(toRoom(serverRoom({ status: 'playing', difficulty: 'mixed', current_round: serverRound(1) })));
    renderApp('/room/ABC234');

    const start = await screen.findByRole('button', { name: 'Start Game' });
    expect(start).toBeDisabled();
    expect(screen.getByText('Start unlocks once a player joins.')).toBeInTheDocument();
    emit('PlayerJoined', events.playerJoined(player(1, 'Ann')));
    emit('PlayerJoined', events.playerJoined(player(2, 'Bob')));
    expect(start).toBeEnabled();

    await user.click(start);
    expect(roomsApi.startRoom).toHaveBeenCalledWith('ABC234');
    expect(await screen.findByText('Category 1')).toBeInTheDocument();
    expect(screen.getByText('Host')).toBeInTheDocument();
    expect(screen.getByRole('timer')).toBeInTheDocument();
    // The puzzle is shown, but there is nothing to answer with
    expect(within(screen.getByRole('region', { name: 'Puzzle tiles' })).getByRole('button', { name: '🐻' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Check Answer' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Your answer' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Total score/)).not.toBeInTheDocument();

    // Live: who solved it, and the scoreboard
    emit('AnswerResult', events.answerResult(2, 1, 95));
    emit('ScoreboardUpdated', events.scoreboardUpdated([player(2, 'Bob', 95), player(1, 'Ann', 0)]));
    expect(screen.getByText('1 of 2 solved')).toBeInTheDocument();
    const rows = within(screen.getByRole('region', { name: 'Live scoreboard' })).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Bob');
    expect(within(rows[0]).getByLabelText('solved')).toBeInTheDocument();
    expect(roomsApi.joinRoom).not.toHaveBeenCalled();

    // Final results: no "you finished" card, but the admin can run another match
    emit('MatchEnded', events.matchEnded([player(2, 'Bob', 95), player(1, 'Ann', 0)], [2]));
    expect(screen.getByRole('heading', { name: 'Bob wins!' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Your result' })).not.toBeInTheDocument();
    // Play Again keeps the settings
    roomsApi.createRoom.mockResolvedValue(toRoom(serverRoom({ code: 'NEW234', players: [] })));
    await user.click(screen.getByRole('button', { name: 'Play Again' }));
    expect(roomsApi.createRoom).toHaveBeenCalledWith({ category: null, difficulty: 'mixed', rounds: 10, seconds: 30, name: undefined });
  });

  it('reconnects with /state only, and goes home without leaving the room', async () => {
    const user = userEvent.setup();
    signIn(host);
    mockHostedRoom(serverRoom({ status: 'playing', current_round: serverRound(1) }));
    renderApp('/room/ABC234');
    expect(await screen.findByText('Category 1')).toBeInTheDocument();

    act(() => echo.setConnection('unavailable'));
    act(() => echo.setConnection('connected'));
    await waitFor(() => expect(roomsApi.fetchRoomState).toHaveBeenCalledTimes(2));
    expect(roomsApi.joinRoom).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Back to home' }));
    expect(roomsApi.leaveRoom).not.toHaveBeenCalled();
    const card = within(await screen.findByRole('region', { name: 'Your room' }));
    expect(card.getByText(/You're hosting/)).toBeInTheDocument();
    expect(card.getByRole('link', { name: 'Open' })).toBeInTheDocument();
  });

  it('shows the answer after each round, fetched from /state', async () => {
    signIn(host);
    const room = serverRoom({ status: 'playing', current_round: serverRound(1) });
    mockHostedRoom(room);
    renderApp('/room/ABC234');
    expect(await screen.findByText('Category 1')).toBeInTheDocument();

    roomsApi.fetchRoomState.mockResolvedValue(
      snapshot(room, { meId: HOST_ID, phase: 'intermission', answer: { text: 'WEAR', tile_ids: ['a1', 'b1'] } }),
    );
    emit('RoundEnded', events.roundEnded(1, [player(1, 'Ann', 90), player(2, 'Bob')], { results: [{ user_id: 1, correct: true, points: 90 }] }));

    const card = within(await screen.findByRole('region', { name: 'The answer' }));
    expect(card.getByText('WEAR')).toBeInTheDocument();
    const tiles = within(card.getByLabelText('Answer tiles in order')).getAllByRole('button');
    expect(tiles.map((t) => t.getAttribute('aria-label'))).toEqual(['🐻', 'B=W']);
    expect(roomsApi.joinRoom).not.toHaveBeenCalled();

    // The next round clears it
    emit('RoundStarted', events.roundStarted(2));
    expect(await screen.findByText('Category 2')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'The answer' })).not.toBeInTheDocument();
  });

  it('players see the answer, explanation and fun fact straight from RoundEnded', async () => {
    signIn({ id: 1, name: 'Ann' });
    mockRoom(serverRoom({ status: 'playing', current_round: serverRound(1) }));
    renderApp('/room/ABC234');
    expect(await screen.findByRole('button', { name: 'Check Answer' })).toBeInTheDocument();
    emit(
      'RoundEnded',
      events.roundEnded(1, [player(1, 'Ann'), player(2, 'Bob')], {
        answer: {
          text: 'WEAR',
          tile_ids: ['a1', 'b1'],
          explanation: '🐻 is a BEAR. Swap the B for a W: BEAR becomes WEAR.',
          fun_fact: null,
        },
      }),
    );
    const card = within(await screen.findByRole('region', { name: 'The answer' }));
    expect(card.getByText('WEAR')).toBeInTheDocument();
    expect(card.getByText('🐻 is a BEAR. Swap the B for a W: BEAR becomes WEAR.')).toBeInTheDocument();
    expect(card.queryByText(/Fun fact/)).not.toBeInTheDocument();
    expect(within(card.getByLabelText('Answer tiles in order')).getAllByRole('button')).toHaveLength(2);
    expect(roomsApi.fetchRoomState).toHaveBeenCalledTimes(2); // load only: the event carries the answer
  });

  it('shows a fun fact when there is one, and the answer again after a reload', async () => {
    signIn({ id: 1, name: 'Ann' });
    const raw = serverRoom({ status: 'playing', current_round: serverRound(1) });
    mockRoom(raw, {
      phase: 'intermission',
      answer: { text: 'WEAR', tile_ids: ['a1', 'b1'], explanation: 'BEAR with B=W.', fun_fact: 'Bears can run at 50 km/h.' },
    });
    renderApp('/room/ABC234');
    const card = within(await screen.findByRole('region', { name: 'The answer' }));
    expect(card.getByText('BEAR with B=W.')).toBeInTheDocument();
    expect(card.getByText('Bears can run at 50 km/h.')).toBeInTheDocument();
  });

  it("an admin joining someone else's room plays in it", async () => {
    signIn({ id: 1, name: 'Ann', is_admin: true });
    roomsApi.fetchRoomState.mockRejectedValueOnce(new ApiError('This action is unauthorized.', 403));
    mockRoom(serverRoom({ status: 'playing', current_round: serverRound(1) }));
    renderApp('/room/ABC234');
    expect(await screen.findByRole('button', { name: 'Check Answer' })).toBeInTheDocument();
    expect(roomsApi.joinRoom).toHaveBeenCalledWith('ABC234');
  });
});

describe('guest join (PIN + name, no account)', () => {
  const sam = { id: 12, name: 'Sam', is_admin: false, is_guest: true };

  it('a room link opens the join screen with the PIN filled in, then plays as a guest', async () => {
    const user = userEvent.setup();
    const raw = serverRoom({ players: [player(1, 'Ann'), player(12, 'Sam')] });
    roomsApi.joinAsGuest.mockResolvedValue({ token: 'guest-tok', user: sam, room: toRoom(raw) });
    mockRoom(raw, { meId: 12 });
    renderApp('/room/ABC234');

    expect(await screen.findByRole('heading', { name: 'Join a game' })).toBeInTheDocument();
    expect(screen.getByLabelText('Game PIN')).toHaveValue('ABC234');
    await user.type(screen.getByLabelText('Your name'), '  Sam ');
    await user.click(screen.getByRole('button', { name: 'Join' }));

    expect(roomsApi.joinAsGuest).toHaveBeenCalledWith('ABC234', 'Sam', null);
    expect(await screen.findByText('Sam (you)')).toBeInTheDocument();
    expect(localStorage.getItem('rebus.token')).toBe('guest-tok');
    expect(localStorage.getItem('rebus.guestName')).toBe('Sam');
    expect(authApi.login).not.toHaveBeenCalled();
  });

  it('shows a taken name under the name field, and other errors below the form', async () => {
    const user = userEvent.setup();
    roomsApi.joinAsGuest.mockRejectedValueOnce(
      new ApiError('The given data was invalid.', 422, { name: ['That name is already taken in this room. Please pick another.'] }),
    );
    roomsApi.joinAsGuest.mockRejectedValueOnce(new ApiError('This room has already started.', 422));
    renderApp('/join');

    await user.type(await screen.findByLabelText('Game PIN'), 'abc234');
    expect(screen.getByLabelText('Game PIN')).toHaveValue('ABC234');
    await user.type(screen.getByLabelText('Your name'), 'Ann');
    await user.click(screen.getByRole('button', { name: 'Join' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That name is already taken in this room.');
    expect(screen.getByLabelText('Your name')).toHaveAttribute('aria-invalid', 'true');

    await user.click(screen.getByRole('button', { name: 'Join' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This room has already started.');
    expect(localStorage.getItem('rebus.token')).toBeNull();
  });

  it('asks for a PIN and a name before calling the server', async () => {
    const user = userEvent.setup();
    renderApp('/join');
    await user.click(await screen.findByRole('button', { name: 'Join' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the game PIN');
    await user.type(screen.getByLabelText('Game PIN'), 'ABC234');
    await user.click(screen.getByRole('button', { name: 'Join' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a name');
    expect(roomsApi.joinAsGuest).not.toHaveBeenCalled();
  });

  it('a returning guest gets Home without account stats, and joins on the join screen with their name', async () => {
    const user = userEvent.setup();
    signIn(sam);
    renderApp('/');
    expect(await screen.findByText('Hi, Sam')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Your stats' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/signup');

    // Hosting needs an account.
    await user.click(screen.getByRole('button', { name: 'Host a match' }));
    const sheet = within(screen.getByRole('dialog', { name: 'Host a match' }));
    expect(sheet.getByText(/You need an account to host/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Create a room' })).not.toBeInTheDocument();
    await user.click(sheet.getByRole('button', { name: 'Close' }));

    await user.click(screen.getByRole('link', { name: 'Join with code' }));
    expect(await screen.findByRole('heading', { name: 'Join a game' })).toBeInTheDocument();
    expect(screen.getByLabelText('Your name')).toHaveValue('Sam');
  });

  it('a guest opening a room link with ?pin gets the join form with the PIN', async () => {
    signIn(sam);
    renderApp('/?pin=XYZ789');
    expect(await screen.findByLabelText('Game PIN')).toHaveValue('XYZ789');
  });

  it('a returning guest keeps one identity: the saved token goes with the next join', async () => {
    const user = userEvent.setup();
    signIn(sam);
    const raw = serverRoom({ code: 'XYZ789', players: [player(12, 'Sammy')] });
    // Reusing a guest: the server answers token null, so the saved one is kept
    roomsApi.joinAsGuest.mockResolvedValue({ token: 'tok', user: { ...sam, name: 'Sammy' }, room: toRoom(raw) });
    mockRoom(raw, { meId: 12 });
    renderApp('/join');

    await user.type(await screen.findByLabelText('Game PIN'), 'XYZ789');
    await user.clear(screen.getByLabelText('Your name'));
    await user.type(screen.getByLabelText('Your name'), 'Sammy');
    await user.click(screen.getByRole('button', { name: 'Join' }));
    expect(roomsApi.joinAsGuest).toHaveBeenCalledWith('XYZ789', 'Sammy', 'tok');
    expect(await screen.findByText('Sammy (you)')).toBeInTheDocument();
    expect(localStorage.getItem('rebus.token')).toBe('tok');
  });

  it('checks the 2 to 16 character name rule before calling the server', async () => {
    const user = userEvent.setup();
    renderApp('/join');
    await user.type(await screen.findByLabelText('Game PIN'), 'ABC234');
    await user.type(screen.getByLabelText('Your name'), 'S');
    await user.click(screen.getByRole('button', { name: 'Join' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Names must be 2 to 16 characters.');
    expect(screen.getByLabelText('Your name')).toHaveAttribute('maxLength', '16');
    expect(roomsApi.joinAsGuest).not.toHaveBeenCalled();
  });

  it('asks guests to sign up on the results screen, and only guests', async () => {
    signIn(sam);
    mockRoom(serverRoom({ status: 'finished', players: [player(12, 'Sam', 120), player(1, 'Ann', 60)] }), {
      meId: 12,
      winnerIds: [12],
    });
    renderApp('/room/ABC234');
    const prompt = within(await screen.findByRole('region', { name: 'Save your score' }));
    expect(prompt.getByRole('heading', { name: 'Sign up to save your score and streak' })).toBeInTheDocument();
    expect(prompt.getByRole('link', { name: 'Sign up' })).toBeInTheDocument();
    expect(prompt.getByRole('link', { name: 'Log in' })).toBeInTheDocument();
  });

  it('account holders see no sign-up prompt on results', async () => {
    signIn({ id: 1, name: 'Ann' });
    mockRoom(serverRoom({ status: 'finished', players: [player(1, 'Ann', 60)] }), { winnerIds: [1] });
    renderApp('/room/ABC234');
    expect(await screen.findByRole('heading', { name: 'Ann wins!' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Save your score' })).not.toBeInTheDocument();
  });
});

describe('member hosting: hand-over and closing', () => {
  it('when hosting passes to me, I get Start and a notice; /join is never called again', async () => {
    const user = userEvent.setup();
    signIn({ id: 1, name: 'Ann' });
    mockRoom(serverRoom({ host_id: 2, players: [player(2, 'Bob'), player(1, 'Ann'), player(5, 'Gus', 0, { guest: true })] }));
    renderApp('/room/ABC234');

    expect(await screen.findByText('Only the host can start. Waiting for the host…')).toBeInTheDocument();
    expect(screen.getByText('guest')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start Game' })).not.toBeInTheDocument();

    emit('PlayerLeft', events.playerLeft(2, { host_id: 2 }));
    emit('HostChanged', events.hostChanged(1, 'Ann', 2, 'left'));
    expect(screen.getByRole('status')).toHaveTextContent("The host left: you're the host now.");
    expect(screen.getByRole('button', { name: 'Start Game' })).toBeEnabled();
    expect(await screen.findByAltText('Scan to join room ABC234')).toBeInTheDocument();

    // A reconnect now reads /state only: the server answers 422 to a host's /join
    roomsApi.fetchRoomState.mockResolvedValue(
      snapshot(serverRoom({ host_id: 1, players: [player(1, 'Ann'), player(5, 'Gus', 0, { guest: true })] })),
    );
    const joins = roomsApi.joinRoom.mock.calls.length;
    act(() => echo.setConnection('unavailable'));
    act(() => echo.setConnection('connected'));
    await waitFor(() => expect(roomsApi.fetchRoomState).toHaveBeenCalledTimes(3));
    expect(roomsApi.joinRoom).toHaveBeenCalledTimes(joins);

    roomsApi.startRoom.mockResolvedValue(toRoom(serverRoom({ host_id: 1, status: 'playing', current_round: serverRound(1) })));
    await user.click(screen.getByRole('button', { name: 'Start Game' }));
    expect(roomsApi.startRoom).toHaveBeenCalledWith('ABC234');
  });

  it("tells everyone else who's hosting now", async () => {
    signIn({ id: 1, name: 'Ann' });
    mockRoom(serverRoom({ host_id: 2, players: [player(2, 'Bob'), player(3, 'Cy'), player(1, 'Ann')] }));
    renderApp('/room/ABC234');
    await screen.findByText('Ann (you)');
    emit('HostChanged', events.hostChanged(3, 'Cy', 2, 'disconnected'));
    expect(screen.getByRole('status')).toHaveTextContent('The host dropped out: Cy is hosting now.');
    expect(screen.queryByRole('button', { name: 'Start Game' })).not.toBeInTheDocument();
  });

  it('shows that the room closed when the host left and nobody could take over', async () => {
    signIn({ id: 1, name: 'Ann' });
    mockRoom(serverRoom({ host_id: 2, players: [player(1, 'Ann')] }));
    renderApp('/room/ABC234');
    await screen.findByText('Ann (you)');
    localStorage.setItem('rebus.room', JSON.stringify({ code: 'ABC234', userId: 1 }));
    emit('RoomClosed', events.roomClosed());
    expect(screen.getByRole('heading', { name: 'The host left' })).toBeInTheDocument();
    expect(screen.getByText(/This room has closed/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to home' })).toBeInTheDocument();
    await waitFor(() => expect(localStorage.getItem('rebus.room')).toBeNull());
  });

  it('a host leaving the lobby confirms, then calls /leave to hand the room over', async () => {
    const user = userEvent.setup();
    signIn({ id: 1, name: 'Ann' });
    mockRoom(serverRoom({ host_id: 1, players: [player(1, 'Ann'), player(2, 'Bob')] }));
    roomsApi.leaveRoom.mockResolvedValue();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    renderApp('/room/ABC234');

    await user.click(await screen.findByRole('button', { name: 'Leave room' }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Hosting passes to another signed-in player'));
    expect(roomsApi.leaveRoom).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Leave room' }));
    expect(roomsApi.leaveRoom).toHaveBeenCalledWith('ABC234');
    expect(await screen.findByText('Hi, Ann')).toBeInTheDocument();
  });
});

describe('XP', () => {
  const roundXp = xpEntry(1, {
    earned: 142,
    breakdown: { correct_answer: 100, speed_bonus: 32, streak_bonus: 10, game_finished: 0 },
    total: 442,
    level: 3,
    into: 42,
    forNext: 500,
    levelUp: true,
  });

  it("shows an account its round XP, the game's XP at the end, and the new level on Home", async () => {
    const user = userEvent.setup();
    signIn({ id: 1, name: 'Ann', xp: { eligible: true, total: 300, level: 2, into: 200, forNext: 300, message: null } });
    mockRoom(serverRoom({ status: 'playing', current_round: serverRound(1) }));
    renderApp('/room/ABC234');
    expect(await screen.findByRole('button', { name: 'Check Answer' })).toBeInTheDocument();

    emit('RoundEnded', events.roundEnded(1, [player(1, 'Ann', 92), player(2, 'Bob')], { xp: [roundXp, xpEntry(2, { earned: 0 })] }));
    const card = within(await screen.findByRole('region', { name: 'Stars this round' }));
    expect(card.getByText(/\+142/)).toBeInTheDocument();
    const parts = within(card.getByRole('list', { name: 'Where it came from' })).getAllByRole('listitem');
    expect(parts.map((li) => li.textContent)).toEqual(['Correct answer +100', 'Speed bonus +32', 'Streak +10']);
    expect(card.getByRole('status')).toHaveTextContent("Level up! You're level 3");
    const bar = card.getByRole('progressbar', { name: 'Progress to level 4' });
    expect(bar).toHaveAttribute('aria-valuenow', '42');
    expect(bar).toHaveAttribute('aria-valuemax', '500');

    const gameXp = xpEntry(1, {
      earned: 167,
      breakdown: { correct_answer: 100, speed_bonus: 32, streak_bonus: 10, game_finished: 25 },
      total: 467,
      level: 3,
      into: 67,
      forNext: 500,
    });
    emit('MatchEnded', events.matchEnded([player(1, 'Ann', 92), player(2, 'Bob')], [1], [gameXp]));
    const game = within(await screen.findByRole('region', { name: 'Stars this game' }));
    expect(game.getByText(/\+167/)).toBeInTheDocument();
    expect(game.getByText('Finished the game')).toBeInTheDocument();
    expect(game.queryByText(/Level up/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Back to Home' }));
    const stats = within(await screen.findByRole('region', { name: 'Your stats' }));
    expect(await stats.findByText('Lv 3')).toBeInTheDocument();
    expect(stats.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '67');
    // The level sheet has the totals.
    await user.click(stats.getByRole('button', { name: /^Level 3/ }));
    const sheet = within(screen.getByRole('dialog', { name: /^Level 3/ }));
    expect(sheet.getByText('433')).toBeInTheDocument(); // stars to level 4
    expect(sheet.getByText('467')).toBeInTheDocument();
  });

  it('shows guests the sign-up message instead of XP', async () => {
    signIn({ id: 12, name: 'Sam', is_guest: true });
    mockRoom(serverRoom({ status: 'playing', current_round: serverRound(1), players: [player(1, 'Ann'), player(12, 'Sam', 0, { guest: true })] }), { meId: 12 });
    renderApp('/room/ABC234');
    expect(await screen.findByRole('button', { name: 'Check Answer' })).toBeInTheDocument();

    emit('RoundEnded', events.roundEnded(1, [player(1, 'Ann'), player(12, 'Sam', 0, { guest: true })], { xp: [roundXp, guestXpEntry(12)] }));
    const card = within(await screen.findByRole('region', { name: 'Stars' }));
    expect(card.getByText('Sign up to save your stars')).toBeInTheDocument();
    expect(card.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/signup');
    expect(screen.queryByText(/\+142/)).not.toBeInTheDocument();
  });

  it('brings the round XP back after a reload between rounds, and shows nothing without an XP list', async () => {
    signIn({ id: 1, name: 'Ann' });
    const raw = serverRoom({ status: 'playing', current_round: serverRound(1) });
    mockRoom(raw, { phase: 'intermission', xp: [roundXp] });
    const first = renderApp('/room/ABC234');
    expect(within(await screen.findByRole('region', { name: 'Stars this round' })).getByText(/\+142/)).toBeInTheDocument();
    first.unmount();

    mockRoom(raw, { phase: 'intermission' }); // older servers: no xp
    renderApp('/room/ABC234');
    expect(await screen.findByRole('status', { name: 'Round over' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /XP/ })).not.toBeInTheDocument();
  });
});

describe('How to play', () => {
  const sam = { id: 12, name: 'Sam', is_admin: false, is_guest: true };
  const lobby = () => serverRoom({ players: [player(1, 'Ann'), player(12, 'Sam', 0, { guest: true })] });

  async function joinAsSam(user) {
    roomsApi.joinAsGuest.mockResolvedValue({ token: 'guest-tok', user: sam, room: toRoom(lobby()) });
    mockRoom(lobby(), { meId: 12 });
    renderApp('/join');
    await user.type(await screen.findByLabelText('Game PIN'), 'ABC234');
    await user.type(screen.getByLabelText('Your name'), 'Sam');
    await user.click(screen.getByRole('button', { name: 'Join' }));
    await screen.findByText('Sam (you)');
  }

  it('is offered right after joining, can be turned off, and plays in the lobby with Skip', async () => {
    const user = userEvent.setup();
    await joinAsSam(user);

    const dialog = within(await screen.findByRole('dialog', { name: 'How to play' }));
    await user.click(dialog.getByLabelText("Don't show again"));
    await user.click(dialog.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('dialog', { name: 'How to play' })).not.toBeInTheDocument();
    expect(localStorage.getItem('rebus.howto.hide')).toBe('1');

    // The lobby's own walkthrough, alongside Start/waiting (never instead of it).
    expect(screen.getByRole('heading', { name: 'While you wait' })).toBeInTheDocument();
    expect(screen.getByText('Only the host can start. Waiting for the host…')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.queryByRole('heading', { name: 'While you wait' })).not.toBeInTheDocument();
    // Folded into a button in the lobby (the header has its own).
    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'How to play' }));
    expect(screen.getByRole('heading', { name: 'While you wait' })).toBeInTheDocument();
  });

  it('stays away after "Don\'t show again": no prompt, and the lobby panel starts folded', async () => {
    const user = userEvent.setup();
    localStorage.setItem('rebus.howto.hide', '1');
    await joinAsSam(user);
    expect(screen.queryByRole('dialog', { name: 'How to play' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'While you wait' })).not.toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByRole('button', { name: 'How to play' })).toBeInTheDocument();
    expect(within(screen.getByRole('banner')).getByRole('button', { name: 'How to play' })).toBeInTheDocument();
  });

  it('closes the moment the host starts the game', async () => {
    const user = userEvent.setup();
    await joinAsSam(user);
    expect(await screen.findByRole('dialog', { name: 'How to play' })).toBeInTheDocument();

    emit('MatchStarted', events.matchStarted([player(1, 'Ann'), player(12, 'Sam')]));
    emit('RoundStarted', events.roundStarted(1));
    expect(await screen.findByRole('button', { name: 'Check Answer' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'How to play' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'While you wait' })).not.toBeInTheDocument();
  });

  it('is not offered on a reload of the room (only after joining)', async () => {
    signIn(sam);
    mockRoom(lobby(), { meId: 12 });
    renderApp('/room/ABC234');
    expect(await screen.findByText('Sam (you)')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'How to play' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'While you wait' })).toBeInTheDocument();
  });
});

describe('room sounds', () => {
  it('pops for joins, plays the round jingle and music, the reveal, a streak and the fanfare', async () => {
    const play = vi.spyOn(sound, 'play');
    const music = vi.spyOn(sound, 'setMusic');
    signIn({ id: 1, name: 'Ann' });
    mockRoom(serverRoom({ players: [player(1, 'Ann')] }));
    renderApp('/room/ABC234');
    expect(await screen.findByText('Ann (you)')).toBeInTheDocument();
    expect(music).toHaveBeenLastCalledWith('lobby');

    emit('PlayerJoined', events.playerJoined(player(2, 'Bob')));
    expect(play).toHaveBeenCalledWith('join');

    // Three rounds solved in a row: the third is a streak milestone.
    for (const n of [1, 2, 3]) {
      if (n === 1) emit('MatchStarted', events.matchStarted([player(1, 'Ann'), player(2, 'Bob')]));
      emit('RoundStarted', events.roundStarted(n));
      expect(await screen.findByRole('button', { name: 'Check Answer' })).toBeInTheDocument();
      expect(music).toHaveBeenLastCalledWith('round');
      emit('RoundEnded', events.roundEnded(n, [player(1, 'Ann', 60 * n), player(2, 'Bob')], { results: [{ user_id: 1, correct: true, points: 60 }] }));
      await screen.findByRole('heading', { name: `Round ${n} results` });
      await waitFor(() => expect(play).toHaveBeenCalledTimes(1 + n * 2 + (n === 3 ? 1 : 0)), { timeout: 2000 });
    }
    const names = play.mock.calls.map(([name]) => name);
    expect(names.filter((n) => n === 'roundStart')).toHaveLength(3);
    expect(names.filter((n) => n === 'reveal')).toHaveLength(3);
    expect(names.filter((n) => n === 'streak')).toHaveLength(1);
    expect(music).toHaveBeenLastCalledWith('lobby');

    emit('MatchEnded', events.matchEnded([player(1, 'Ann', 180), player(2, 'Bob')], [1]));
    await waitFor(() => expect(play).toHaveBeenLastCalledWith('fanfare'), { timeout: 2500 });
    expect(music).toHaveBeenLastCalledWith(null);
    play.mockRestore();
    music.mockRestore();
  });
});

describe('feel good', () => {
  const fever = (fast_streak, multiplier) => ({ ...xpEntry(1, { earned: 150 }), fever: { fast_streak, multiplier } });

  it('heats up the timer with fast solves, then glows in fever', async () => {
    signIn({ id: 1, name: 'Ann' });
    mockRoom(serverRoom({ status: 'playing', current_round: serverRound(1) }));
    renderApp('/room/ABC234');
    expect(await screen.findByRole('button', { name: 'Check Answer' })).toBeInTheDocument();
    expect(document.querySelector('.fever-timer')).toBeNull();

    const solved = { results: [{ user_id: 1, correct: true, points: 90 }] };
    emit('RoundEnded', events.roundEnded(1, [player(1, 'Ann', 90)], { ...solved, xp: [fever(2, 1)] }));
    emit('RoundStarted', events.roundStarted(2));
    expect(await screen.findByText('2 fast in a row')).toBeInTheDocument();
    expect(document.querySelector('.fever-timer--1')).not.toBeNull();

    emit('RoundEnded', events.roundEnded(2, [player(1, 'Ann', 180)], { results: [{ user_id: 1, correct: true, points: 90 }], xp: [fever(3, 2)] }));
    emit('RoundStarted', events.roundStarted(3));
    expect(await screen.findByText('Fever ×2')).toBeInTheDocument();
    expect(document.querySelector('.fever-timer--2')).not.toBeNull();

    // A missed round cools it down.
    emit('RoundEnded', events.roundEnded(3, [player(1, 'Ann', 180)], { xp: [fever(0, 1)] }));
    emit('RoundStarted', events.roundStarted(4));
    await screen.findByText('Category 4');
    expect(screen.queryByText(/Fever ×/)).not.toBeInTheDocument();
    expect(document.querySelector('.fever-timer')).toBeNull();
  });

  it('keeps the fever after a reload, from /state', async () => {
    signIn({ id: 1, name: 'Ann' });
    const raw = serverRoom({ status: 'playing', current_round: serverRound(4) });
    roomsApi.joinRoom.mockResolvedValue(toRoom(raw));
    roomsApi.fetchRoomState.mockResolvedValue(snapshot(raw, { me: { fever: { fast_streak: 5, multiplier: 3 } } }));
    renderApp('/room/ABC234');

    expect(await screen.findByText('Fever ×3')).toBeInTheDocument();
    expect(document.querySelector('.fever-timer--3')).not.toBeNull();
  });

  it('announces boss rounds', async () => {
    signIn({ id: 1, name: 'Ann' });
    mockRoom(serverRoom({ status: 'playing', current_round: serverRound(4) }));
    renderApp('/room/ABC234');
    expect(await screen.findByText('Category 4')).toBeInTheDocument();
    expect(screen.queryByText('Boss round')).not.toBeInTheDocument();

    const play = vi.spyOn(sound, 'play');
    emit('RoundEnded', events.roundEnded(4, [player(1, 'Ann')]));
    emit('RoundStarted', { rounds_total: 10, round: { ...serverRound(5, { secondsLeft: 20 }), is_boss: true } });
    expect(await screen.findByText('Boss round')).toBeInTheDocument();
    expect(screen.getByText(/double stars, less time/)).toBeInTheDocument();
    expect(play).toHaveBeenCalledWith('boss');
    expect(play).not.toHaveBeenCalledWith('roundStart');
  });

  it('flashes the right tiles for 1.5 s when time runs out on an unsolved round', async () => {
    signIn({ id: 1, name: 'Ann' });
    mockRoom(serverRoom({ status: 'playing', current_round: serverRound(1) }));
    renderApp('/room/ABC234');
    expect(await screen.findByRole('button', { name: 'Check Answer' })).toBeInTheDocument();

    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const answer = { text: 'BEAR', tile_ids: ['b1', 'a1'], explanation: null, fun_fact: null };
      emit('RoundEnded', events.roundEnded(1, [player(1, 'Ann'), player(2, 'Bob', 90)], { results: [{ user_id: 2, correct: true, points: 90 }], answer }));

      const flash = document.querySelector('.near-miss');
      expect(flash).not.toBeNull();
      expect(flash).toHaveTextContent("Time's up! The answer was");
      const order = within(flash).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);
      expect(order[0]).toMatch(/B=W|W/);
      expect(order[1]).toMatch(/🐻/);
      // The results are underneath all along
      expect(screen.getByText(/The answer was/, { selector: ':not(.near-miss *)' })).toBeInTheDocument();

      act(() => vi.advanceTimersByTime(1600));
      expect(document.querySelector('.near-miss')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not flash the answer for a player who solved the round', async () => {
    signIn({ id: 1, name: 'Ann' });
    mockRoom(serverRoom({ status: 'playing', current_round: serverRound(1) }));
    renderApp('/room/ABC234');
    expect(await screen.findByRole('button', { name: 'Check Answer' })).toBeInTheDocument();

    const answer = { text: 'BEAR', tile_ids: ['b1', 'a1'], explanation: null, fun_fact: null };
    emit('RoundEnded', events.roundEnded(1, [player(1, 'Ann', 90)], { results: [{ user_id: 1, correct: true, points: 90 }], answer }));
    expect(document.querySelector('.near-miss')).toBeNull();
  });
});

describe('live sponsored game room', () => {
  const sponsored = {
    code: 'ACME234567',
    title: 'Acme Live Quiz',
    message: null,
    status: 'scheduled',
    starts_at: null,
    start_missed: false,
    brand: { name: 'Acme Data', logo_url: null, colour: '#123ABC', has_website: false },
    prize: null,
    url: 'https://play.example.com/sponsored/ACME234567',
  };

  it('shows players the sponsored lobby, with no PIN, invite or Start', async () => {
    signIn({ id: 1, name: 'Ann' });
    mockRoom(serverRoom({ sponsored, host_id: 99 }));
    renderApp('/room/ABC234');

    expect(await screen.findByRole('heading', { name: 'Acme Live Quiz' })).toBeInTheDocument();
    expect(screen.getByText('The game starts when the host starts it. Stay on this page.')).toBeInTheDocument();
    expect(screen.queryByText(/Join with room code|Copy invite link/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Start/ })).not.toBeInTheDocument();
  });

  it('lets any admin run it from the host view, not just the one who scheduled it', async () => {
    const user = userEvent.setup();
    const otherAdmin = { id: 5, name: 'Remi', is_admin: true };
    signIn(otherAdmin);
    // Not the room's host_id, but the server says this admin hosts it.
    roomsApi.fetchRoomState.mockResolvedValue(snapshot(serverRoom({ sponsored, host_id: 99 }), { meId: 5, me: { is_host: true } }));
    roomsApi.startRoom.mockResolvedValue(toRoom(serverRoom({ status: 'playing', host_id: 99 })));
    renderApp('/room/ABC234');

    await user.click(await screen.findByRole('button', { name: 'Start now' }));
    expect(roomsApi.startRoom).toHaveBeenCalledWith('ABC234');
    expect(roomsApi.joinRoom).not.toHaveBeenCalled();
  });
});
