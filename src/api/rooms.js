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
 * createRoom: any signed-in member or admin (guests get 403 account_required).
 * Every setting is optional; the server checks them all (422s keyed by field):
 *   category  a playable category, or null for Mix (errors.category: unknown or coming soon)
 *   difficulty beginner | standard | mixed, for Mix only (server default beginner)
 *   rounds    5, 10 or 15 (default 10), at most the puzzles in the pool
 *   seconds   15, 30 or 45 per round (default 30)
 *   name      2 to 40 characters, filtered like player names
 *   play      the host also plays (default: members yes, admins no)
 * Only the default rounds and seconds make a ranked room (room.isRanked).
 */
export const createRoom = ({ category = null, difficulty, rounds, seconds, name, play } = {}) => {
  const payload = {
    ...(category && { category }),
    ...(!category && difficulty && { difficulty }),
    ...(rounds && { rounds }),
    ...(seconds && { seconds }),
    ...(name?.trim() && { name: name.trim() }),
    ...(typeof play === 'boolean' && { play }),
  };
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
 * No-login join: POST /api/rooms/{code}/guest { name }.
 * guestToken is the browser's guest identity, if it has one: sent as the Bearer
 * token, the server reuses that guest (200, data.token null: keep it) and
 * renames it. Without one it creates a guest (201) and returns its token.
 * 422s carry errors.name (length, not allowed, taken) or a message (started, full).
 */
export async function joinAsGuest(code, name, guestToken = null) {
  let body;
  try {
    body = await apiRequest(roomPath(code, 'guest'), { method: 'POST', body: { name }, token: guestToken });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) throw new ApiError('No game found with that PIN.', 404);
    throw err;
  }
  const data = body?.data ?? body;
  const token = data?.token ?? guestToken;
  if (!token) throw new ApiError('The server did not return a token.', 0);
  return { token, user: data.user, room: toRoom(data.room, Date.now()) };
}
