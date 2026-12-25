// Challenge links (Trivia-BE ChallengeController). A finished game's puzzles,
// frozen in order, that friends replay on their own time at /c/{code}. The
// client never holds a solution: a round comes with tiles and a server
// deadline, and the answer arrives only once the round is over.
//
//   POST /api/challenges                       {room_code} | {solo_game_id, name?}  -> { data: challenge }
//   GET  /api/challenges/{code}                                                     -> { data: challenge }
//   GET  /api/challenges/{code}/results                                             -> { data: { rounds_total, timed, rows } }
//
// Timed challenges (timed: true): the score is puzzles solved, ties go to the
// lower total answer time (time_ms). Older ones send time_ms null.
//   POST /api/challenges/{code}/guest          {name}  (signed out or a guest)       -> { data: { token, user, challenge } }
//   POST /api/challenges/{code}/play           (signed in or a guest)                -> { data: challenge }
//   POST /api/challenges/{code}/rounds/{n}/start                                    -> { data: round }
//   POST /api/challenges/{code}/rounds/{n}/check  {tile_ids}                         -> { data: outcome }
//   POST /api/challenges/{code}/rounds/{n}/end    (time's up, or give up)            -> { data: outcome }
import { ApiError, apiRequest } from './client';
import { toAnswer, toTile } from '../multiplayer/adapters';
import { toXpEntry } from '../xp/xp';

const MODES = { target_word: 'word', complete_sentence: 'sentence' };
const path = (code, rest = '') => `/api/challenges/${encodeURIComponent(code)}${rest}`;
const time = (iso) => (iso ? Date.parse(iso) : NaN);
const ms = (v) => (v == null || Number.isNaN(Number(v)) ? null : Number(v));

/** Server round -> a round for the game screen (deadline on the server clock). */
export function toChallengeRound(r, receivedAt = Date.now()) {
  const serverNow = time(r.server_time);
  return {
    id: String(r.number),
    number: Number(r.number),
    isBoss: r.is_boss === true,
    mode: MODES[r.puzzle?.mode] ?? 'word',
    category: r.puzzle?.category,
    prompt: r.puzzle?.prompt ?? null,
    slots: Number(r.puzzle?.slots) || 0,
    tiles: (r.puzzle?.tiles ?? []).map(toTile),
    startsAt: time(r.starts_at),
    endsAt: time(r.ends_at),
    clockOffset: Number.isNaN(serverNow) ? 0 : serverNow - receivedAt,
  };
}

function toPlay(p) {
  if (!p) return null;
  return {
    name: p.name,
    score: Number(p.score) || 0,
    solved: Number(p.solved) || 0,
    timeMs: ms(p.time_ms),
    finished: p.finished === true,
    roundsPlayed: Number(p.rounds_played) || 0,
    nextRound: p.next_round ?? null,
    current: p.current ? toChallengeRound(p.current) : null,
    gameXp: p.game_xp ? toXpEntry(p.game_xp) : null,
  };
}

export function toChallenge(body) {
  const c = body?.data ?? body;
  if (!c || typeof c.code !== 'string') throw new Error('Unexpected response from the server.');
  return {
    code: c.code,
    url: c.url ?? null,
    source: c.source ?? null,
    timed: c.timed === true,
    sender: {
      name: c.sender?.name ?? 'A friend',
      solved: Number(c.sender?.solved) || 0,
      points: Number(c.sender?.points) || 0,
      timeMs: c.timed === true ? ms(c.sender?.time_ms) : null,
    },
    category: c.category ?? null,
    difficulty: c.difficulty ?? null,
    roundsTotal: Number(c.rounds_total) || 0,
    roundSeconds: Number(c.round_seconds) || 0,
    bossSeconds: ms(c.boss_seconds),
    playsCount: Number(c.plays_count) || 0,
    expired: c.expired === true,
    full: c.full === true,
    me: c.me ? { isSender: c.me.is_sender === true, play: toPlay(c.me.play) } : null,
  };
}

/** A check or end of a round. `reveal` and `xp` come only once the round is over. */
export function toOutcome(body, number) {
  const o = body?.data ?? body;
  if (typeof o?.correct !== 'boolean') throw new Error('Unexpected response from the server.');
  return {
    correct: o.correct,
    points: Number(o.points) || 0,
    timeUp: o.time_up === true,
    roundOver: o.round_over === true,
    score: Number(o.score) || 0,
    solved: Number(o.solved) || 0,
    timeMs: ms(o.time_ms),
    finished: o.finished === true,
    reveal: o.answer ? toAnswer(o.answer, number) : null,
    xp: o.xp ? toXpEntry(o.xp) : null,
    gameXp: o.game_xp ? toXpEntry(o.game_xp) : null,
  };
}

export function toResults(body) {
  const d = body?.data ?? body;
  return {
    roundsTotal: Number(d?.rounds_total) || 0,
    timed: d?.timed === true,
    rows: (d?.rows ?? []).map((r) => ({
      rank: Number(r.rank) || 0,
      name: r.name,
      solved: Number(r.solved) || 0,
      points: Number(r.points) || 0,
      timeMs: ms(r.time_ms),
      isGuest: r.is_guest === true,
      isSender: r.is_sender === true,
      isYou: r.is_you === true,
    })),
  };
}

const notFound = (err) => {
  if (err instanceof ApiError && err.status === 404) throw new ApiError("We couldn't find that challenge. Check the link.", 404);
  throw err;
};

/** source: { roomCode } or { soloGameId, name? } */
export async function createChallenge({ roomCode, soloGameId, name } = {}, options = {}) {
  const body = roomCode ? { room_code: roomCode } : { solo_game_id: soloGameId, ...(name ? { name } : {}) };
  return toChallenge(await apiRequest(path(''), { ...options, method: 'POST', body }));
}

export async function fetchChallenge(code, options = {}) {
  return toChallenge(await apiRequest(path(code), options).catch(notFound));
}

export async function fetchChallengeResults(code, options = {}) {
  return toResults(await apiRequest(path(code, '/results'), options));
}

/** Signed out (or a guest): play under a name. guestToken: the browser's guest, if any. */
export async function joinChallengeAsGuest(code, name, guestToken = null) {
  const body = await apiRequest(path(code, '/guest'), { method: 'POST', body: { name }, token: guestToken }).catch(notFound);
  const data = body?.data ?? body;
  const token = data?.token ?? guestToken;
  if (!token) throw new ApiError('The server did not return a token.', 0);
  return { token, user: data.user, challenge: toChallenge(data.challenge) };
}

export async function enterChallenge(code, options = {}) {
  return toChallenge(await apiRequest(path(code, '/play'), { ...options, method: 'POST' }).catch(notFound));
}

export async function startChallengeRound(code, number, options = {}) {
  const body = await apiRequest(path(code, `/rounds/${Number(number)}/start`), { ...options, method: 'POST' });
  return toChallengeRound(body?.data ?? body);
}

export async function checkChallengeRound(code, number, tileIds, options = {}) {
  const body = await apiRequest(path(code, `/rounds/${Number(number)}/check`), { ...options, method: 'POST', body: { tile_ids: tileIds } });
  return toOutcome(body, Number(number));
}

export async function endChallengeRound(code, number, options = {}) {
  return toOutcome(await apiRequest(path(code, `/rounds/${Number(number)}/end`), { ...options, method: 'POST' }), Number(number));
}
