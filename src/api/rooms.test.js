import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoom, fetchRoomState, joinAsGuest, joinRoom, leaveRoom } from './rooms';
import { setToken } from './token';
import { player, serverRoom, serverRound, serverState } from '../test/serverFixtures';

const json = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  text: () => Promise.resolve(body === undefined ? '' : JSON.stringify(body)),
});

beforeEach(() => {
  vi.stubEnv('VITE_API_URL', 'https://api.test');
  setToken('tok');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  setToken(null);
});

describe('rooms api', () => {
  it('reads the state snapshot from GET /state', async () => {
    const raw = serverRoom({ status: 'playing', current_round: serverRound(2), players: [player(1, 'Ann', 60)] });
    const fetchMock = vi.fn().mockResolvedValue(json(200, serverState(raw, { me: { answered_correctly: true, round_points: 60 } })));
    vi.stubGlobal('fetch', fetchMock);

    const snap = await fetchRoomState('ABC234');
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.test/api/rooms/ABC234/state');
    expect(fetchMock.mock.calls[0][1].method).toBe('GET');
    expect(snap).toMatchObject({ phase: 'round', round: { number: 2 }, me: { round: 2, solved: true, points: 60 } });
    expect(snap.room).toMatchObject({ code: 'ABC234', status: 'playing', players: [{ id: 1, score: 60 }] });
  });

  it('turns a 404 into a friendly message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(404, { message: 'No query results for model [App\\\\Models\\\\Room].' })));
    await expect(joinRoom('NOPE')).rejects.toMatchObject({ status: 404, message: 'No room found with that code.' });
    await expect(fetchRoomState('NOPE')).rejects.toMatchObject({ status: 404, message: 'No room found with that code.' });
  });

  it('passes on 403 for non-members', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(403, { message: 'This action is unauthorized.' })));
    await expect(fetchRoomState('ABC234')).rejects.toMatchObject({ status: 403 });
  });

  it('posts to leave', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(204));
    vi.stubGlobal('fetch', fetchMock);
    await leaveRoom('ABC234');
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.test/api/rooms/ABC234/leave');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
  });
});

describe('joinAsGuest', () => {
  it('posts the name without an auth header and returns the guest token, user and room', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json(201, { data: { token: 'g-tok', user: { id: 12, name: 'Sam', is_guest: true }, room: serverRoom() } }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await joinAsGuest('ABC234', 'Sam');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.test/api/rooms/ABC234/guest');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ name: 'Sam' });
    expect(init.headers.Authorization).toBeUndefined();
    expect(res.token).toBe('g-tok');
    expect(res.user.is_guest).toBe(true);
    expect(res.room.code).toBe('ABC234');
  });

  it('turns a 404 into a PIN message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(404, { message: 'Not Found' })));
    await expect(joinAsGuest('ZZZ999', 'Sam')).rejects.toMatchObject({ status: 404, message: 'No game found with that PIN.' });
  });
});

describe('createRoom', () => {
  it('sends the settings, and reads them back', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json(201, { data: serverRoom({ players: [], difficulty: 'mixed', rounds_total: 15, round_seconds: 45, name: 'Office', is_ranked: false }) }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const room = await createRoom({ difficulty: 'mixed', rounds: 15, seconds: 45, name: '  Office ', play: true });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ difficulty: 'mixed', rounds: 15, seconds: 45, name: 'Office', play: true });
    expect(room).toMatchObject({ difficulty: 'mixed', roundSeconds: 45, name: 'Office', category: null, isRanked: false });
  });

  it('sends a category without a difficulty (a category plays every difficulty)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(201, { data: serverRoom({ players: [], category: 'Football' }) }));
    vi.stubGlobal('fetch', fetchMock);
    const room = await createRoom({ category: 'Football', difficulty: 'beginner', name: '   ' });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ category: 'Football' });
    expect(room).toMatchObject({ category: 'Football', isRanked: true }); // older servers send no is_ranked: ranked
  });

  it('sends no body when no options are given', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(201, { data: serverRoom({ players: [] }) }));
    vi.stubGlobal('fetch', fetchMock);
    await createRoom();
    expect(fetchMock.mock.calls[0][1].body).toBeUndefined();
  });
});
