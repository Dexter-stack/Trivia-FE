import { useCallback, useReducer } from 'react';
import { createInitialState, gameReducer } from './gameReducer';
import { shuffle } from './shuffle';
import { checkAnswer as defaultCheck } from './checkAnswer';

const shuffledIds = (round) => shuffle(round.tiles.map((t) => t.id));

export function useGame(rounds, check = defaultCheck) {
  const [state, dispatch] = useReducer(gameReducer, rounds, (r) =>
    createInitialState(r, shuffledIds(r[0])),
  );

  const round = state.rounds[state.roundIndex];

  const submit = useCallback(async () => {
    if (state.answer.length === 0 || state.status === 'checking') return;
    dispatch({ type: 'CHECK_START' });
    try {
      const result = await check(round.id, state.answer);
      dispatch({ type: 'CHECK_RESULT', roundId: round.id, result });
    } catch (err) {
      dispatch({ type: 'CHECK_ERROR', message: err?.message || 'Could not check your answer.' });
    }
  }, [check, round.id, state.answer, state.status]);

  const next = useCallback(() => {
    const upcoming = state.rounds[state.roundIndex + 1];
    dispatch({ type: 'NEXT', bank: upcoming ? shuffledIds(upcoming) : [] });
  }, [state.rounds, state.roundIndex]);

  return {
    state,
    round,
    isLastRound: state.roundIndex === state.rounds.length - 1,
    place: (id) => dispatch({ type: 'PLACE', id }),
    remove: (id) => dispatch({ type: 'REMOVE', id }),
    clear: () => dispatch({ type: 'CLEAR' }),
    toggleHint: () => dispatch({ type: 'TOGGLE_HINT' }),
    restart: () => dispatch({ type: 'RESTART', bank: shuffledIds(state.rounds[0]) }),
    submit,
    next,
  };
}
