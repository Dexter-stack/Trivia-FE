import { useCallback, useReducer } from 'react';
import { createInitialState, gameReducer } from './gameReducer';
import { shuffle } from './shuffle';

/**
 * What a check function resolves to. Answers are always checked on the
 * server (serverCheck.js): the client never has a solution.
 * @typedef {object} CheckResult
 * @property {boolean} correct
 * @property {number} points          points earned by this attempt
 * @property {string|null} answer     solved text for the banner (null: not shown there)
 * @property {number} [score]         authoritative total score
 * @property {boolean} [alreadySolved]
 * @property {object|null} [reveal]   single-player: answer, explanation, fun fact (toAnswer shape)
 * @property {object|null} [xp]       single-player: the XP entry for this solve (toXpEntry shape)
 */

const shuffledIds = (round) => shuffle(round.tiles.map((t) => t.id));

/**
 * @param {object[]} rounds
 * @param {(roundId: string, tileIds: string[]) => Promise<CheckResult>} check
 * @param {object} [extras]  single-player only
 * @param {(roundId: string) => Promise<{ text: string }>} [extras.hint]    fetches the round's hint
 * @param {(roundId: string) => Promise<{ score?: number, reveal: object }>} [extras.giveUp]
 */
export function useGame(rounds, check, { hint: fetchHint, giveUp: requestGiveUp } = {}) {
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

  // Opening the hint fetches it once per round (if a fetcher was given).
  const toggleHint = useCallback(async () => {
    const opening = !state.showHint;
    dispatch({ type: 'TOGGLE_HINT' });
    const have = state.hint?.roundId === round.id && state.hint.status !== 'error';
    if (!opening || !fetchHint || have) return;

    dispatch({ type: 'HINT_START', roundId: round.id });
    try {
      const hint = await fetchHint(round.id);
      dispatch({ type: 'HINT_RESULT', roundId: round.id, hint });
    } catch (err) {
      dispatch({ type: 'HINT_ERROR', roundId: round.id, message: err?.message || 'Could not load the hint.' });
    }
  }, [fetchHint, round.id, state.hint, state.showHint]);

  const giveUp = useCallback(async () => {
    if (!requestGiveUp) return;
    dispatch({ type: 'GIVE_UP_START' });
    try {
      const result = await requestGiveUp(round.id);
      dispatch({ type: 'GIVE_UP_RESULT', roundId: round.id, result });
    } catch (err) {
      dispatch({ type: 'GIVE_UP_ERROR', message: err?.message || 'Could not show the answer.' });
    }
  }, [requestGiveUp, round.id]);

  return {
    state,
    round,
    isLastRound: state.roundIndex === state.rounds.length - 1,
    // Single-player lifelines, after the server sold them (see Lifelines.jsx).
    pinFirstTile: (tileId) => dispatch({ type: 'LIFELINE_FIRST_TILE', roundId: round.id, tileId }),
    eliminate: (ids) => dispatch({ type: 'LIFELINE_ELIMINATE', roundId: round.id, eliminated: ids }),
    place: (id) => dispatch({ type: 'PLACE', id }),
    remove: (id) => dispatch({ type: 'REMOVE', id }),
    clear: () => dispatch({ type: 'CLEAR' }),
    toggleHint,
    restart: () => dispatch({ type: 'RESTART', bank: shuffledIds(state.rounds[0]) }),
    submit,
    next,
    giveUp: requestGiveUp ? giveUp : undefined,
  };
}
