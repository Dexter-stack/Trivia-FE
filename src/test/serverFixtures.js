// Payloads shaped like Trivia-BE's RoomResource / RoundResource / RoomPlayerResource.
export const player = (user_id, name, score = 0, { guest = false } = {}) => ({ user_id, name, score, connected: true, is_guest: guest });

export function serverRound(number, { secondsLeft = 30, tiles } = {}) {
  const now = Date.now();
  return {
    number,
    starts_at: new Date(now - 1000).toISOString(),
    ends_at: new Date(now + secondsLeft * 1000).toISOString(),
    server_time: new Date(now).toISOString(),
    puzzle: {
      mode: 'target_word',
      category: `Category ${number}`,
      prompt: null,
      tiles: tiles ?? [
        { id: `a${number}`, type: 'emoji', value: '🐻' },
        { id: `b${number}`, type: 'letter', value: 'B=W' },
        { id: `c${number}`, type: 'letter', value: 'S' },
      ],
    },
  };
}

/** The admin who created the room: hosts it, isn't a player (Trivia-BE admin hosting). */
export const HOST_ID = 9;
export const host = { id: HOST_ID, name: 'Hana', is_admin: true };

export function serverRoom(overrides = {}) {
  return {
    code: 'ABC234',
    status: 'lobby',
    host_id: HOST_ID,
    max_players: 20,
    rounds_total: 10,
    round_seconds: 30,
    players: [player(1, 'Ann'), player(2, 'Bob')],
    ...overrides,
  };
}

// Broadcast payloads exactly as Trivia-BE sends them (app/Services/*).
export const events = {
  playerJoined: (p) => ({ player: p, rejoined: false, players_count: 0 }),
  playerLeft: (user_id, { removed = true, host_id = HOST_ID } = {}) => ({ user_id, removed, host_id, players_count: 0 }),
  matchStarted: (scoreboard = []) => ({ rounds_total: 10, round_seconds: 30, scoreboard }),
  roundStarted: (n, opts) => ({ rounds_total: 10, round: serverRound(n, opts) }),
  answerResult: (user_id, round, points = 80) => ({ round, user_id, name: 'x', correct: true, points }),
  scoreboardUpdated: (scoreboard) => ({ scoreboard }),
  roundEnded: (round, scoreboard, { results = [], isLast = false, inSeconds = 5, answer, xp } = {}) => ({
    round,
    is_last_round: isLast,
    next_round_at: new Date(Date.now() + inSeconds * 1000).toISOString(),
    results,
    scoreboard,
    ...(answer !== undefined && { answer }),
    ...(xp !== undefined && { xp }),
  }),
  matchEnded: (scoreboard, winner_ids, xp) => ({ scoreboard, winner_ids, ...(xp !== undefined && { xp }) }),
  hostChanged: (host_id, host_name, previous_host_id = HOST_ID, reason = 'left') => ({ host_id, host_name, previous_host_id, reason }),
  roomClosed: () => ({ reason: 'host_left' }),
};

/**
 * A GET /api/rooms/{code}/state body, shaped like Trivia-BE's RoomStateService,
 * built from a serverRoom() payload.
 */
export function serverState(
  room,
  { phase, me = {}, roundResults = null, nextRoundAt = null, winnerIds = null, meId = 1, answer = null, xp = null } = {},
) {
  const { players, current_round: currentRound, ...roomFields } = room;
  const p = phase ?? (room.status === 'lobby' ? 'lobby' : room.status === 'finished' ? 'finished' : 'round');
  const mine = players.find((x) => x.user_id === meId);
  return {
    data: {
      phase: p,
      room: roomFields,
      players,
      round: p === 'round' || p === 'intermission' ? (currentRound ?? null) : null,
      round_results: roundResults,
      next_round_at: nextRoundAt,
      winner_ids: winnerIds,
      answer,
      xp,
      me: {
        user_id: meId,
        is_host: room.host_id === meId,
        is_player: Boolean(mine),
        score: mine ? mine.score : null,
        connected: mine ? true : null,
        answered_correctly: false,
        round_points: 0,
        attempts: 0,
        ...me,
      },
      server_time: new Date().toISOString(),
    },
  };
}

/** One player's XP entry, as in RoundEnded.xp / MatchEnded.xp / /state xp (XpService). */
export function xpEntry(user_id, { earned = 0, breakdown = null, total = 0, level = 1, into = 0, forNext = 300, levelUp = false } = {}) {
  return {
    user_id,
    eligible: true,
    xp_earned: earned,
    breakdown: breakdown ?? { correct_answer: 0, speed_bonus: 0, streak_bonus: 0, game_finished: 0 },
    new_total: total,
    level,
    xp_into_level: into,
    xp_for_next_level: forNext,
    level_up: levelUp,
    message: null,
  };
}

export const guestXpEntry = (user_id) => ({
  user_id,
  eligible: false,
  xp_earned: 0,
  breakdown: null,
  new_total: null,
  level: null,
  xp_into_level: null,
  xp_for_next_level: null,
  level_up: false,
  message: 'Sign up to save your stars',
});
