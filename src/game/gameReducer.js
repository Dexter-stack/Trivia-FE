// Pure state for one single-player game. Shuffling happens outside (see useGame)
// so this stays deterministic and easy to test.

export function createInitialState(rounds, bank) {
  return {
    rounds,
    roundIndex: 0,
    bank, // tile ids in shuffled display order
    answer: [], // tile ids in placed order
    score: 0,
    status: 'playing', // playing | checking | wrong | correct | error | finished
    solvedAnswer: null,
    lastPoints: 0,
    alreadySolved: false,
    error: null,
    showHint: false,
  };
}

const LOCKED = new Set(['checking', 'correct', 'finished']);

export function gameReducer(state, action) {
  switch (action.type) {
    case 'PLACE':
      if (LOCKED.has(state.status) || state.answer.includes(action.id)) return state;
      return { ...state, answer: [...state.answer, action.id], status: 'playing', error: null };

    case 'REMOVE':
      if (LOCKED.has(state.status)) return state;
      return {
        ...state,
        answer: state.answer.filter((id) => id !== action.id),
        status: 'playing',
        error: null,
      };

    case 'CLEAR':
      if (LOCKED.has(state.status)) return state;
      return { ...state, answer: [], status: 'playing', error: null };

    case 'CHECK_START':
      if (LOCKED.has(state.status) || state.answer.length === 0) return state;
      return { ...state, status: 'checking', error: null };

    case 'CHECK_RESULT': {
      const current = state.rounds[state.roundIndex];
      if (state.status !== 'checking' || action.roundId !== current.id) return state;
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
      };
    }

    case 'CHECK_ERROR':
      if (state.status !== 'checking') return state;
      return { ...state, status: 'error', error: action.message };

    case 'NEXT': {
      if (state.status !== 'correct') return state;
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
        showHint: false,
      };
    }

    case 'RESTART':
      return createInitialState(state.rounds, action.bank);

    case 'TOGGLE_HINT':
      return { ...state, showHint: !state.showHint };

    default:
      return state;
  }
}
