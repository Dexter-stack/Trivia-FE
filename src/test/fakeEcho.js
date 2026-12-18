// In-memory stand-in for a Laravel Echo instance: records presence channels
// and lets tests fire events and connection changes.
export function createFakeEcho(initialState = 'connected') {
  const channels = {};
  const bindings = [];

  const echo = {
    left: [],
    join(name) {
      const ch = {
        name,
        listeners: {},
        cbs: {},
        here(cb) {
          ch.cbs.here = cb;
          return ch;
        },
        joining(cb) {
          ch.cbs.joining = cb;
          return ch;
        },
        leaving(cb) {
          ch.cbs.leaving = cb;
          return ch;
        },
        error(cb) {
          ch.cbs.error = cb;
          return ch;
        },
        listen(event, cb) {
          ch.listeners[event] = cb;
          return ch;
        },
      };
      channels[name] = ch;
      return ch;
    },
    leave(name) {
      delete channels[name];
      echo.left.push(name);
    },
    connector: {
      pusher: {
        connection: {
          state: initialState,
          bind: (event, cb) => bindings.push([event, cb]),
          unbind: (event, cb) => {
            const i = bindings.findIndex(([e, c]) => e === event && c === cb);
            if (i >= 0) bindings.splice(i, 1);
          },
        },
      },
    },
    channel: (name) => channels[name],
    emit(name, event, payload) {
      channels[name].listeners[`.${event}`](payload);
    },
    setConnection(current) {
      echo.connector.pusher.connection.state = current;
      bindings.filter(([e]) => e === 'state_change').forEach(([, cb]) => cb({ current }));
    },
  };
  return echo;
}
