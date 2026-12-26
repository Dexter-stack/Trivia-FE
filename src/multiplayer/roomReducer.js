// Multiplayer room state, driven by REST responses and broadcast events.
//
// phase: loading | error | lobby | round | between | finished | closed
//   closed  = the host left the lobby and nobody could take over
//   round   = a puzzle is live
//   between = match running, no live puzzle (scoreboard between rounds)

export const initialRoomState = {
  phase: 'loading',
  room: null,
  round: null,
  solvedBy: [], // user ids who solved the live round
  online: null, // user ids on the presence channel; null until known
  error: null,
  syncError: null, // a resync failed after the room had loaded
  intermission: null, // { round, nextRoundAt, isLastRound, results } after RoundEnded
  winnerIds: null, // from MatchEnded or the state snapshot
  me: null, // { round, solved, points } from the state snapshot
  viewer: null, // { isHost, isPlayer } from the state snapshot
  answer: null, // { round, text, tileIds, explanation, funFact } of the ended round
  hostNotice: null, // { hostId, hostName, reason } after a hand-over
  xp: null, // { scope: round number | 'match', entries: [XP entry] } for the ended round or game
  myXp: null, // this viewer's XP profile, from the state snapshot
  fevers: {}, // userId -> { fastStreak, multiplier } after the last ended round (RoundEnded xp)
  myFever: null, // this viewer's fever from the state snapshot (until a RoundEnded says more)
};

function mergePlayers(current, incoming) {
  if (!incoming) return current;
  const byId = new Map(current.map((p) => [p.id, p]));
  for (const p of incoming) byId.set(p.id, { ...byId.get(p.id), ...p });
  return [...byId.values()];
}

const feversFrom = (entries) =>
  Object.fromEntries(entries.filter((e) => e.fever).map((e) => [String(e.userId), e.fever]));

/** This viewer's fever: from the last RoundEnded, else from the state snapshot. */
export const feverOf = (state, userId) => state.fevers?.[String(userId)] ?? state.myFever ?? null;

const withRoom = (state, patch) => ({ ...state, room: { ...state.room, ...patch } });

function roundIsLive(round, now) {
  return Boolean(round) && now + (round.clockOffset ?? 0) < round.endsAt;
}

export function roomReducer(state, action) {
  switch (action.type) {
    case 'LOAD_ERROR':
      return state.room ? { ...state, syncError: action.message } : { ...state, phase: 'error', error: action.message };

    case 'ROOM_LOADED': {
      const { now = Date.now() } = action;
      // The room from /start or /join has no sponsored details: keep the ones from /state.
      const room = !action.room.sponsored && state.room?.sponsored ? { ...action.room, sponsored: state.room.sponsored } : action.room;
      // Never step back to an older round than one we already got by event.
      const stale = state.round && room.currentRound && room.currentRound.number < state.round.number;
      const round = stale ? state.round : room.currentRound ?? state.round;
      const sameRound = round && state.round && round.number === state.round.number;

      let phase;
      if (room.status === 'lobby') phase = 'lobby';
      else if (room.status === 'finished') phase = 'finished';
      else phase = roundIsLive(round, now) ? 'round' : 'between';

      return {
        ...state,
        phase,
        error: null,
        syncError: null,
        room,
        round,
        solvedBy: sameRound ? state.solvedBy : [],
      };
    }

    case 'STATE_LOADED': {
      const snap = action.snapshot;
      // Events can outrun the HTTP response: never step back to an older round.
      if (state.round && snap.round && snap.round.number < state.round.number) {
        return { ...state, syncError: null };
      }
      const sameRound = snap.round && state.round && snap.round.number === state.round.number;
      const solvedFromResults = snap.intermission?.results.filter((r) => r.correct).map((r) => r.userId);
      return {
        ...state,
        phase: snap.phase,
        room: snap.room,
        round: snap.round ?? state.round,
        solvedBy: solvedFromResults ?? (sameRound ? state.solvedBy : []),
        intermission: snap.intermission,
        winnerIds: snap.winnerIds ?? state.winnerIds,
        me: snap.me,
        viewer: snap.viewer ?? state.viewer,
        answer: snap.answer ?? null,
        xp: snap.xp ?? null,
        myXp: snap.myXp ?? state.myXp,
        fevers: {},
        myFever: snap.myFever ?? null,
        error: null,
        syncError: null,
      };
    }

    case 'PLAYER_JOINED':
      if (!state.room) return state;
      return withRoom(state, { players: mergePlayers(state.room.players, [action.player]) });

    case 'PLAYER_LEFT': {
      if (!state.room) return state;
      // Lobby leavers are removed; mid-match leavers keep their score, marked offline.
      const removed = action.removed ?? state.room.status === 'lobby';
      const players = removed
        ? state.room.players.filter((p) => p.id !== action.id)
        : state.room.players.map((p) => (p.id === action.id ? { ...p, connected: false } : p));
      // The server hands the host role on when the host leaves the lobby.
      return withRoom(state, { players, ...(action.hostId != null && { hostId: action.hostId }) });
    }

    case 'PRESENCE_HERE':
      return { ...state, online: [...action.ids] };
    case 'PRESENCE_JOINING':
      return { ...state, online: [...new Set([...(state.online ?? []), action.id])] };
    case 'PRESENCE_LEAVING':
      return { ...state, online: (state.online ?? []).filter((id) => id !== action.id) };

    case 'MATCH_STARTED': {
      if (!state.room) return state;
      const next = withRoom(state, {
        ...action.patch,
        status: 'playing',
        players: mergePlayers(state.room.players, action.players),
      });
      return state.phase === 'round' ? next : { ...next, phase: 'between' };
    }

    case 'ROUND_STARTED': {
      if (!state.room) return state;
      if (state.round && action.round.number < state.round.number) return state;
      if (state.round && action.round.number === state.round.number && state.phase === 'round') return state;
      return {
        ...withRoom(state, {
          status: 'playing',
          ...(action.roundsTotal != null && { roundsTotal: action.roundsTotal }),
        }),
        phase: 'round',
        round: action.round,
        solvedBy: [],
        intermission: null,
        answer: null,
        xp: null,
      };
    }

    case 'ANSWER_LOADED':
      // Only for the round still on screen: a late reply must not label the next round.
      if (!action.answer || action.answer.round !== state.round?.number) return state;
      return { ...state, answer: action.answer };

    case 'ANSWER_RESULT':
      if (!action.correct || action.round !== state.round?.number) return state;
      if (state.solvedBy.includes(action.userId)) return state;
      return { ...state, solvedBy: [...state.solvedBy, action.userId] };

    case 'MY_SCORE':
      if (!state.room) return state;
      return withRoom(state, {
        players: state.room.players.map((p) => (p.id === action.userId ? { ...p, score: action.score } : p)),
      });

    case 'SCOREBOARD_UPDATED':
      if (!state.room) return state;
      return withRoom(state, { players: mergePlayers(state.room.players, action.players) });

    case 'ROUND_ENDED': {
      if (!state.room) return state;
      const next = withRoom(state, { players: mergePlayers(state.room.players, action.players) });
      if (action.round !== state.round?.number || state.phase === 'finished') return next;
      return {
        ...next,
        phase: 'between',
        intermission: {
          round: action.round,
          nextRoundAt: action.nextRoundAt ?? null,
          isLastRound: Boolean(action.isLastRound),
          results: action.results ?? [],
        },
        answer: action.answer ?? state.answer,
        xp: action.xp ?? state.xp,
        fevers: action.xp ? feversFrom(action.xp.entries) : state.fevers,
        myFever: action.xp ? null : state.myFever,
      };
    }

    case 'HOST_CHANGED':
      if (!state.room) return state;
      return {
        ...withRoom(state, { hostId: action.hostId, hostName: action.hostName }),
        hostNotice: { hostId: action.hostId, hostName: action.hostName, reason: action.reason },
      };

    case 'ROOM_CLOSED':
      if (!state.room) return state;
      return { ...withRoom(state, { status: 'finished' }), phase: 'closed', closedReason: action.reason ?? 'host_left', intermission: null };

    case 'MATCH_ENDED':
      if (!state.room) return state;
      return {
        ...withRoom(state, {
          status: 'finished',
          players: mergePlayers(state.room.players, action.players),
        }),
        phase: 'finished',
        intermission: null,
        winnerIds: action.winnerIds ?? null,
        // The game's XP; keep a round's only if the game's never comes.
        xp: action.xp ?? (state.xp?.scope === 'match' ? state.xp : null),
      };

    default:
      return state;
  }
}

/** Players ranked by score (ties share a rank), highest first. */
export function standings(players) {
  const sorted = [...players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  let rank = 0;
  return sorted.map((p, i) => {
    if (i === 0 || p.score !== sorted[i - 1].score) rank = i + 1;
    return { ...p, rank };
  });
}
