// Subscribes to presence channel `room.{code}` and turns everything it hears
// into roomReducer actions.
import { EVENT_ADAPTERS, memberId } from '../multiplayer/adapters';

/**
 * @param {object} echo       Laravel Echo instance
 * @param {string} code       room code
 * @param {object} handlers
 * @param {(action: object) => void} handlers.dispatch
 * @param {(status: string) => void} [handlers.onStatus]   connection state changes
 * @param {() => void} [handlers.onReconnect]              connection came back after a drop
 * @returns {() => void} unsubscribe
 */
export function subscribeToRoom(echo, code, { dispatch, onStatus, onReconnect }) {
  const name = `room.${code}`;
  const channel = echo
    .join(name)
    .here((members) => dispatch({ type: 'PRESENCE_HERE', ids: members.map(memberId) }))
    .joining((m) => dispatch({ type: 'PRESENCE_JOINING', id: memberId(m) }))
    .leaving((m) => dispatch({ type: 'PRESENCE_LEAVING', id: memberId(m) }))
    .error(() => onStatus?.('auth_failed'));

  for (const [event, adapt] of Object.entries(EVENT_ADAPTERS)) {
    // Leading dot: Trivia-BE sets broadcastAs() to the bare class name.
    channel.listen(`.${event}`, (payload) => {
      try {
        dispatch(adapt(payload ?? {}, Date.now()));
      } catch (err) {
        console.error(`Could not handle ${event}`, err, payload);
      }
    });
  }

  const connection = echo.connector?.pusher?.connection;
  // Any return to "connected" after the first connection is a reconnect:
  // events may have been missed, so the caller should resync.
  let hasConnected = connection?.state === 'connected';
  const onChange = ({ current }) => {
    onStatus?.(current);
    if (current !== 'connected') return;
    if (hasConnected) onReconnect?.();
    hasConnected = true;
  };
  connection?.bind('state_change', onChange);
  if (connection?.state) onStatus?.(connection.state);

  return () => {
    connection?.unbind('state_change', onChange);
    echo.leave(name);
  };
}
