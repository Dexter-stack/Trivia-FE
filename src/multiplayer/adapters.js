// The ONLY place that knows the server's payload shapes. Everything else uses
// the client models returned here, so a backend shape change is a one-file fix.
//
// REST shapes come from Trivia-BE resources (RoomResource, RoundResource,
// RoomPlayerResource). Broadcast payloads are not built on the backend yet;
// EVENT_ADAPTERS below documents what the client expects for each event.

import { toXpList, toXpProfile, toFever } from '../xp/xp';
import { toRoomSponsored } from '../api/sponsored';

const MODES = { target_word: 'word', complete_sentence: 'sentence' };
const unwrap = (x) => (x && typeof x === 'object' && 'data' in x ? x.data : x);
const time = (iso) => (iso ? Date.parse(iso) : NaN);

/** Server tile { id, type: emoji|letter|number|word, value } -> UI tile. */
export function toTile(tile) {
  return {
    id: String(tile.id),
    type: tile.type === 'emoji' ? 'object' : tile.type,
    display: String(tile.value),
  };
}

export function toPlayer(player) {
  const p = unwrap(player);
  return {
    id: p.user_id ?? p.id,
    name: p.name ?? 'Player',
    score: Number(p.score) || 0,
    connected: p.connected ?? true,
    isGuest: Boolean(p.is_guest),
  };
}

/**
 * @param {object} round      RoundResource
 * @param {number} receivedAt client clock (ms) when the payload arrived
 */
export function toRound(round, receivedAt = Date.now()) {
  const r = unwrap(round);
  const serverNow = time(r.server_time);
  return {
    id: `round-${r.number}`,
    number: Number(r.number),
    // Boss round: shorter (endsAt already says so) and double stars.
    isBoss: r.is_boss === true,
    mode: MODES[r.puzzle.mode] ?? 'word',
    category: r.puzzle.category,
    prompt: r.puzzle.prompt ?? null,
    tiles: (r.puzzle.tiles ?? []).map(toTile),
    startsAt: time(r.starts_at),
    endsAt: time(r.ends_at),
    // Add to Date.now() to get server time. Lets the countdown follow the
    // server deadline even when the device clock is wrong.
    clockOffset: Number.isNaN(serverNow) ? 0 : serverNow - receivedAt,
  };
}

export function toRoom(room, receivedAt = Date.now()) {
  const r = unwrap(room);
  return {
    code: r.code,
    status: r.status, // lobby | playing | finished
    hostId: r.host_id ?? r.host?.id,
    hostName: r.host?.name ?? null,
    // The share link (FRONTEND_URL/room/CODE); older servers don't send it.
    joinUrl: r.join_url ?? null,
    maxPlayers: r.max_players ?? 20,
    roundsTotal: r.rounds_total ?? null,
    roundSeconds: r.round_seconds ?? null,
    difficulty: r.difficulty ?? null, // beginner | standard | mixed
    name: r.name ?? null, // the host's optional room name
    category: r.category ?? null, // null = Mix
    // Friendly rooms (changed rounds or seconds) don't count for boards; older servers send nothing: ranked.
    isRanked: r.is_ranked !== false,
    players: (unwrap(r.players) ?? []).map(toPlayer),
    currentRound: r.current_round ? toRound(r.current_round, receivedAt) : null,
    // A live sponsored game (only in /state): its title, brand, start time and page.
    sponsored: r.sponsored ? toRoomSponsored(r.sponsored) : null,
  };
}

// Player lists arrive as `scoreboard` (Trivia-BE) or `players`.
/**
 * GET /api/rooms/{code}/state (Trivia-BE RoomStateService) -> a snapshot the
 * reducer can rebuild the whole screen from. The server decides the phase:
 * a round can end early (everyone solved it), so the client must not guess
 * from the clock.
 *   { phase: lobby|round|intermission|finished, room: {...}, players,
 *     round, round_results, next_round_at, winner_ids, me, server_time }
 */
const PHASES = { lobby: 'lobby', round: 'round', intermission: 'between', finished: 'finished' };

const cleanText = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/**
 * The ended round's answer, for everyone once the round is over (in
 * RoundEnded, and in /state during the intermission; null while a round is
 * live): { text, tile_ids in solution order, explanation, fun_fact | null }.
 */
export function toAnswer(answer, roundNumber) {
  if (!answer || roundNumber == null || Number.isNaN(roundNumber)) return null;
  const tileIds = Array.isArray(answer.tile_ids) ? answer.tile_ids.map(String) : [];
  const text = cleanText(answer.text);
  if (!text && tileIds.length === 0) return null;
  return {
    round: roundNumber,
    text,
    tileIds,
    explanation: cleanText(answer.explanation),
    funFact: cleanText(answer.fun_fact),
  };
}

export function toRoomState(body, receivedAt = Date.now()) {
  const s = unwrap(body);
  const room = toRoom({ ...s.room, players: s.players ?? [] }, receivedAt);
  if (room.sponsored && s.server_time) room.sponsored.clockOffset = Date.parse(s.server_time) - receivedAt;
  const round = s.round ? toRound(s.round, receivedAt) : null;
  room.currentRound = round;

  const phase = PHASES[s.phase] ?? 'lobby';
  const results = (s.round_results ?? []).map((r) => ({
    userId: r.user_id,
    correct: Boolean(r.correct),
    points: Number(r.points) || 0,
  }));
  const me = s.me ?? {};

  return {
    phase,
    room,
    round,
    intermission:
      phase === 'between' && round
        ? {
            round: round.number,
            nextRoundAt: s.next_round_at ? Date.parse(s.next_round_at) : null,
            isLastRound: room.roundsTotal != null && round.number >= room.roundsTotal,
            results,
          }
        : null,
    winnerIds: s.winner_ids ?? null,
    answer: toAnswer(s.answer, round?.number),
    // XP per player: the ended round's in the intermission, the whole game's when finished.
    xp: phase === 'between' && round ? xpFor(s.xp, round.number) : phase === 'finished' ? xpFor(s.xp, 'match') : null,
    // This viewer's XP profile (guests: not eligible, with the sign-up message).
    myXp: toXpProfile(me.xp),
    // This player's fast solves in a row (fever), as of the last round that ended.
    myFever: toFever(me.fever),
    // The admin host watches without playing (is_player false); older servers had no is_player.
    viewer: { isHost: Boolean(me.is_host), isPlayer: me.is_player ?? true },
    // What this player did in the current (or just-ended) round.
    me: round
      ? { round: round.number, solved: Boolean(me.answered_correctly), points: Number(me.round_points) || 0 }
      : null,
  };
}

/** { scope: round number | 'match', entries } or null without an XP list. */
function xpFor(list, scope) {
  const entries = toXpList(list);
  return entries ? { scope, entries } : null;
}

const playersFrom = (e) => {
  const list = e?.scoreboard ?? e?.players;
  return list ? unwrap(list).map(toPlayer) : undefined;
};
const roundNumber = (e) => Number(e?.round?.number ?? e?.round_number ?? e?.round);
const optionalTime = (iso) => (iso ? Date.parse(iso) : null);

/**
 * Broadcast event -> reducer action, for presence channel `room.{code}`.
 * Payloads as sent by Trivia-BE (app/Services, app/Support/GamePayloads.php):
 *   PlayerJoined       { player, rejoined, players_count }
 *   PlayerLeft         { user_id, removed, host_id, players_count }
 *   MatchStarted       { rounds_total, round_seconds, scoreboard }
 *   RoundStarted       { rounds_total, round: RoundResource }
 *   AnswerResult       { round, user_id, name, correct, points }   (correct answers only)
 *   ScoreboardUpdated  { scoreboard }
 *   RoundEnded         { round, is_last_round, next_round_at, results: [{ user_id, correct, points }], scoreboard,
 *                        answer: { text, tile_ids, explanation, fun_fact }, xp: [XP entry] (this round's) }
 *   MatchEnded         { scoreboard, winner_ids, xp: [XP entry] (the whole game's, finish bonus included) }
 *   HostChanged        { host_id, host_name, previous_host_id, reason: left|disconnected }   (lobby)
 *   RoomClosed         { reason: host_left }
 * Events are sent with broadcastAs() = class name, so they are listened to as ".Name".
 */
export const EVENT_ADAPTERS = {
  PlayerJoined: (e) => ({ type: 'PLAYER_JOINED', player: toPlayer(e.player ?? e) }),
  PlayerLeft: (e) => ({
    type: 'PLAYER_LEFT',
    id: e.user_id ?? e.player?.user_id ?? e.id,
    removed: typeof e.removed === 'boolean' ? e.removed : undefined,
    hostId: e.host_id ?? undefined,
  }),
  MatchStarted: (e) => ({
    type: 'MATCH_STARTED',
    patch: {
      ...(e.rounds_total != null && { roundsTotal: e.rounds_total }),
      ...(e.round_seconds != null && { roundSeconds: e.round_seconds }),
    },
    players: playersFrom(e),
  }),
  RoundStarted: (e, now) => ({
    type: 'ROUND_STARTED',
    round: toRound(e.round ?? e, now),
    roundsTotal: e.rounds_total ?? undefined,
  }),
  AnswerResult: (e) => ({
    type: 'ANSWER_RESULT',
    userId: e.user_id,
    round: roundNumber(e),
    correct: Boolean(e.correct),
  }),
  ScoreboardUpdated: (e) => ({ type: 'SCOREBOARD_UPDATED', players: playersFrom(e) ?? [] }),
  RoundEnded: (e) => ({
    type: 'ROUND_ENDED',
    round: roundNumber(e),
    players: playersFrom(e),
    isLastRound: Boolean(e.is_last_round),
    nextRoundAt: optionalTime(e.next_round_at),
    results: (e.results ?? []).map((r) => ({ userId: r.user_id, correct: Boolean(r.correct), points: Number(r.points) || 0 })),
    answer: toAnswer(e.answer, roundNumber(e)),
    xp: xpFor(e.xp, roundNumber(e)),
  }),
  // Lobby only: the host left or dropped off, and hosting passed to a member.
  HostChanged: (e) => ({
    type: 'HOST_CHANGED',
    hostId: e.host_id,
    hostName: e.host_name ?? null,
    previousHostId: e.previous_host_id ?? null,
    reason: e.reason ?? 'left',
  }),
  // The host left the lobby and no member could take over.
  RoomClosed: (e) => ({ type: 'ROOM_CLOSED', reason: e.reason ?? 'host_left' }),
  MatchEnded: (e) => ({
    type: 'MATCH_ENDED',
    players: playersFrom(e),
    winnerIds: e.winner_ids ?? null,
    xp: xpFor(e.xp, 'match'),
  }),
};

/** Presence channel members are whatever the channel auth callback returns. */
export const memberId = (member) => member?.id ?? member?.user_id;
