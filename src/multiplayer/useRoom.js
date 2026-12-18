import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { fetchRoomState, joinRoom, leaveRoom, startRoom } from '../api/rooms';
import { getEcho } from '../realtime/echo';
import { subscribeToRoom } from '../realtime/roomChannel';
import { initialRoomState, roomReducer } from './roomReducer';

/**
 * Joins a room and loads its full state, keeps it live over the presence
 * channel, and on every socket reconnect re-joins and rebuilds from GET /state
 * (events may have been missed while it was down).
 */
export function useRoom(code, token, { isAdmin = false } = {}) {
  const [state, dispatch] = useReducer(roomReducer, initialRoomState);
  const [connection, setConnection] = useState('connecting');
  // The admin host never calls /join (the server answers 422): it only reads /state.
  const hosting = useRef(false);

  const resync = useCallback(async () => {
    // Players re-join first: it is idempotent and marks them connected on the
    // server straight away. Best effort: the snapshot is what rebuilds the screen.
    if (!hosting.current) await joinRoom(code).catch(() => {});
    try {
      const snapshot = await fetchRoomState(code);
      hosting.current = snapshot.viewer.isHost && !snapshot.viewer.isPlayer;
      dispatch({ type: 'STATE_LOADED', snapshot });
    } catch (err) {
      dispatch({ type: 'LOAD_ERROR', message: err.message });
    }
  }, [code]);

  // Admins first try the snapshot alone: if they host this room, that's all
  // they need. Otherwise (and for every player) join first (makes us a member,
  // marks us connected), then load the snapshot: join alone can't tell an
  // intermission or an early-ended round from a live one, or whether we
  // already solved the current round. The join result is only shown if the
  // snapshot fails, to avoid a flash of the wrong screen.
  const join = useCallback(async () => {
    if (isAdmin) {
      try {
        const snapshot = await fetchRoomState(code);
        if (snapshot.viewer.isHost && !snapshot.viewer.isPlayer) {
          hosting.current = true;
          dispatch({ type: 'STATE_LOADED', snapshot });
          return;
        }
      } catch (err) {
        // 403: not in this room yet, so join it as a player below.
        if (err.status !== 403) {
          dispatch({ type: 'LOAD_ERROR', message: err.message });
          return;
        }
      }
    }
    hosting.current = false;
    let room;
    try {
      room = await joinRoom(code);
    } catch (err) {
      dispatch({ type: 'LOAD_ERROR', message: err.message });
      return;
    }
    try {
      dispatch({ type: 'STATE_LOADED', snapshot: await fetchRoomState(code) });
    } catch (err) {
      dispatch({ type: 'ROOM_LOADED', room, now: Date.now() });
      dispatch({ type: 'LOAD_ERROR', message: err.message });
    }
  }, [code, isAdmin]);

  useEffect(() => {
    join();
  }, [join]);

  // Subscribe only once we are a member or the host: channel auth rejects anyone else.
  const joined = state.room !== null;
  useEffect(() => {
    if (!token || !joined) return undefined;
    let echo;
    try {
      echo = getEcho(token);
    } catch (err) {
      console.error('Could not start live updates', err);
      setConnection('misconfigured');
      return undefined;
    }
    // RoundEnded carries no solution (players get every event), so the host
    // asks /state for the answer once the round is over.
    const onEvent = (action) => {
      dispatch(action);
      if (action.type === 'ROUND_ENDED' && hosting.current) {
        fetchRoomState(code)
          .then((snapshot) => dispatch({ type: 'ANSWER_LOADED', answer: snapshot.answer }))
          .catch(() => {});
      }
    };
    return subscribeToRoom(echo, code, { dispatch: onEvent, onStatus: setConnection, onReconnect: resync });
  }, [code, token, joined, resync]);

  const start = useCallback(async () => {
    dispatch({ type: 'ROOM_LOADED', room: await startRoom(code), now: Date.now() });
  }, [code]);

  const leave = useCallback(() => leaveRoom(code), [code]);
  const setMyScore = useCallback((userId, score) => dispatch({ type: 'MY_SCORE', userId, score }), []);

  return { state, connection, retry: state.room ? resync : join, start, leave, setMyScore };
}
