// One Laravel Echo (Reverb) connection per signed-in token.
import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { apiBaseUrl } from '../api/client';
import { currentEcho, disconnectEcho, rememberEcho } from './connection';

export { disconnectEcho };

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
  const live = currentEcho(token);
  if (live) return live;
  disconnectEcho();
  const echo = new Echo(echoConfig(token));
  rememberEcho(echo, token);
  return echo;
}
