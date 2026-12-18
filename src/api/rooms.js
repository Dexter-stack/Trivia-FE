// Room endpoints (Trivia-BE RoomController).
import { ApiError, apiRequest } from './client';
import { toRoom, toRoomState } from '../multiplayer/adapters';

const roomPath = (code, action) => `/api/rooms/${encodeURIComponent(code)}/${action}`;

async function request(path, method, adapt, payload) {
  try {
    const body = await apiRequest(path, payload ? { method, body: payload } : { method });
    return adapt(body?.data ?? body, Date.now());
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw new ApiError('No room found with that code.', 404);
    }
    throw err;
  }
}

/**
 * These return a RoomResource, mapped by toRoom.
 * createRoom is admin-only: the admin hosts (is not a player). Both options are
 * optional: rounds (server default 10, at most the number of puzzles at that
 * difficulty, else a 422 on errors.rounds) and difficulty (beginner | standard
 * | mixed, server default beginner; unknown values are a 422 on errors.difficulty).
 */
export const createRoom = (rounds, difficulty) => {
  const payload = { ...(rounds && { rounds }), ...(difficulty && { difficulty }) };
  return request('/api/rooms', 'POST', toRoom, Object.keys(payload).length ? payload : undefined);
};
/** Players only (the host gets a 422). Idempotent: rejoining just returns the room and marks you connected. */
export const joinRoom = (code) => request(roomPath(code, 'join'), 'POST', toRoom);
export const startRoom = (code) => request(roomPath(code, 'start'), 'POST', toRoom);

/** Full snapshot for reloads and reconnects, without side effects. Mapped by toRoomState. */
export const fetchRoomState = (code) => request(roomPath(code, 'state'), 'GET', toRoomState);

/** Lobby: removes you (host passes on). Mid-match: marks you disconnected, score kept. */
export async function leaveRoom(code) {
  await apiRequest(roomPath(code, 'leave'), { method: 'POST' });
}

/**
 * No-login join: POST /api/rooms/{code}/guest { name } (no auth header).
 * Returns a Sanctum token for a guest user who plays only this room.
 * 422s carry errors.name (blank, too long, taken) or a message (started, full).
 */
export async function joinAsGuest(code, name) {
  let body;
  try {
    body = await apiRequest(roomPath(code, 'guest'), { method: 'POST', body: { name }, token: null });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) throw new ApiError('No game found with that PIN.', 404);
    throw err;
  }
  const data = body?.data ?? body;
  if (!data?.token) throw new ApiError('The server did not return a token.', 0);
  return { token: data.token, user: data.user, room: toRoom(data.room, Date.now()) };
}
