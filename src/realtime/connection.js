// The live Echo connection, kept apart from echo.js so that signing in or out
// does not pull laravel-echo and pusher-js into the first page load.
let instance = null;
let instanceToken = null;

export function currentEcho(token) {
  return instance && instanceToken === token ? instance : null;
}

export function rememberEcho(echo, token) {
  instance = echo;
  instanceToken = token;
}

export function disconnectEcho() {
  instance?.disconnect();
  instance = null;
  instanceToken = null;
}
