// Pure state for one game: single-player, or the player's view of a race round.
// Shuffling and server calls happen outside (see useGame) so this stays
// deterministic and easy to test.

export function createInitialState(rounds, bank) {
  return {
    rounds,
    roundIndex: 0,
    bank, // tile ids in shuffled display order
    answer: [], // tile ids in placed order
    score: 0,
    // playing | checking | wrong | correct | error | givingUp | revealed | finished
    // ("revealed": the player gave up and was shown the answer)
    status: 'playing',
    solvedAnswer: null,
    lastPoints: 0,
    alreadySolved: false,
    error: null,
    showHint: false,
    // Server hint for one round: { roundId, status: loading|ready|error, text, error }
    hint: null,
    // After a solve or give-up (single-player): the answer to show, and the XP entry.
    reveal: null,
    xp: null,
    // Single-player lifelines (bought on the server): the first answer tile,
    // locked into slot 1, and decoy tiles greyed out of the bank.
    pinned: null,
    eliminated: [],
  };
}

const LOCKED = new Set(['checking', 'correct', 'finished', 'givingUp', 'revealed']);
const ROUND_OVER = new Set(['correct', 'revealed']);

const currentId = (state) => state.rounds[state.roundIndex]?.id;

export function gameReducer(state, action) {
  switch (action.type) {
    case 'PLACE':
      if (LOCKED.has(state.status) || state.answer.includes(action.id) || state.eliminated.includes(action.id)) return state;
      return { ...state, answer: [...state.answer, action.id], status: 'playing', error: null };

    case 'REMOVE':
      if (LOCKED.has(state.status) || action.id === state.pinned) return state;
      return {
        ...state,
        answer: state.answer.filter((id) => id !== action.id),
        status: 'playing',
        error: null,
      };

    case 'CLEAR':
      if (LOCKED.has(state.status)) return state;
      return { ...state, answer: state.pinned ? [state.pinned] : [], status: 'playing', error: null };

    case 'LIFELINE_FIRST_TILE': {
      if (LOCKED.has(state.status) || action.roundId !== currentId(state)) return state;
      const slots = state.rounds[state.roundIndex]?.slots || Infinity;
      const answer = [action.tileId, ...state.answer.filter((id) => id !== action.tileId)].slice(0, slots);
      return { ...state, pinned: action.tileId, answer, status: 'playing', error: null };
    }

    case 'LIFELINE_ELIMINATE': {
      if (LOCKED.has(state.status) || action.roundId !== currentId(state)) return state;
      const eliminated = [...new Set([...state.eliminated, ...action.eliminated])];
      return {
        ...state,
        eliminated,
        answer: state.answer.filter((id) => !eliminated.includes(id)),
        status: state.status === 'wrong' ? 'playing' : state.status,
      };
    }

    case 'CHECK_START':
      if (LOCKED.has(state.status) || state.answer.length === 0) return state;
      return { ...state, status: 'checking', error: null };

    case 'CHECK_RESULT': {
      if (state.status !== 'checking' || action.roundId !== currentId(state)) return state;
      const { correct, points, answer, score } = action.result;
      // A server-reported total is authoritative; otherwise add up local points.
      const total = typeof score === 'number' ? score : state.score + (correct ? points : 0);
      if (!correct) return { ...state, status: 'wrong', score: total };
      return {
        ...state,
        status: 'correct',
        score: total,
        solvedAnswer: answer,
        lastPoints: points,
        alreadySolved: Boolean(action.result.alreadySolved),
        reveal: action.result.reveal ?? null,
        xp: action.result.xp ?? null,
      };
    }

    case 'CHECK_ERROR':
      if (state.status !== 'checking') return state;
      return { ...state, status: 'error', error: action.message };

    case 'GIVE_UP_START':
      if (LOCKED.has(state.status)) return state;
      return { ...state, status: 'givingUp', error: null };

    case 'GIVE_UP_RESULT': {
      if (state.status !== 'givingUp' || action.roundId !== currentId(state)) return state;
      const { score, reveal } = action.result;
      return {
        ...state,
        status: 'revealed',
        score: typeof score === 'number' ? score : state.score,
        lastPoints: 0,
        reveal: reveal ?? null,
        xp: null,
        showHint: false,
      };
    }

    case 'GIVE_UP_ERROR':
      if (state.status !== 'givingUp') return state;
      return { ...state, status: 'error', error: action.message };

    case 'NEXT': {
      if (!ROUND_OVER.has(state.status)) return state;
      const nextIndex = state.roundIndex + 1;
      if (nextIndex >= state.rounds.length) return { ...state, status: 'finished' };
      return {
        ...state,
        roundIndex: nextIndex,
        bank: action.bank,
        answer: [],
        status: 'playing',
        solvedAnswer: null,
        lastPoints: 0,
        alreadySolved: false,
        showHint: false,
        hint: null,
        reveal: null,
        xp: null,
        pinned: null,
        eliminated: [],
      };
    }

    case 'RESTART':
      return createInitialState(state.rounds, action.bank);

    case 'TOGGLE_HINT':
      return { ...state, showHint: !state.showHint };

    case 'HINT_START':
      if (action.roundId !== currentId(state)) return state;
      return { ...state, hint: { roundId: action.roundId, status: 'loading', text: null, error: null } };

    case 'HINT_RESULT':
      if (action.roundId !== currentId(state)) return state;
      return { ...state, hint: { roundId: action.roundId, status: 'ready', text: action.hint.text, error: null } };

    case 'HINT_ERROR':
      if (action.roundId !== currentId(state)) return state;
      return { ...state, hint: { roundId: action.roundId, status: 'error', text: null, error: action.message } };

    default:
      return state;
  }
}
