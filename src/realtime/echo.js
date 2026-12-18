// One Laravel Echo (Reverb) connection per signed-in token.
import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { apiBaseUrl } from '../api/client';

let instance = null;
let instanceToken = null;

export function echoConfig(token, env = import.meta.env) {
  const scheme = env.VITE_REVERB_SCHEME || 'https';
  const port = Number(env.VITE_REVERB_PORT) || (scheme === 'https' ? 443 : 80);
  return {
    broadcaster: 'reverb',
    // The backend docs call it VITE_REVERB_APP_KEY; accept either name.
    key: env.VITE_REVERB_APP_KEY || env.VITE_REVERB_KEY,
    wsHost: env.VITE_REVERB_HOST,
    wsPort: port,
    wssPort: port,
    forceTLS: scheme === 'https',
    enabledTransports: ['ws', 'wss'],
    // Assumes Trivia-BE registers broadcasting routes under /api with auth:sanctum.
    authEndpoint: `${(env.VITE_API_URL ?? apiBaseUrl()).replace(/\/+$/, '')}/api/broadcasting/auth`,
    bearerToken: token,
    Pusher,
  };
}

export function getEcho(token) {
  if (instance && instanceToken === token) return instance;
  disconnectEcho();
  instance = new Echo(echoConfig(token));
  instanceToken = token;
  return instance;
}

export function disconnectEcho() {
  instance?.disconnect();
  instance = null;
  instanceToken = null;
}
