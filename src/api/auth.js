// Sign-up and sign-in (Trivia-BE AuthController).
//
// register, login and Google sign-in all answer
//   { data: { token, user: { id, name, email, is_admin, is_guest: false, xp },
//             guest: null | { upgraded: true } | { merged: {...} } } }
// user.xp is the XP profile (src/xp/xp.js); GET /api/user also carries it on
// newer servers. It is normalised here, so user.xp is the client shape or null.
// Send the browser's guest token (if the session is a guest) as the Bearer
// token: the server then moves that guest's scores to the account, and the
// guest token stops working. Without one, send no auth header at all.
import { ApiError, apiRequest } from './client';
import { toXpProfile } from '../xp/xp';

const unwrap = (body) => body?.data ?? body;
const withXp = (user) => (user && typeof user === 'object' ? { ...user, xp: toXpProfile(user.xp) } : user);

async function signIn(path, payload, guestToken) {
  const body = unwrap(
    await apiRequest(path, { method: 'POST', body: { ...payload, device_name: 'web' }, token: guestToken ?? null }),
  );
  const token = body?.token ?? body?.access_token;
  if (!token) throw new ApiError('The server did not return a token.', 0);
  const user = body.user ? withXp(body.user) : await fetchMe(token);
  return { token, user, guest: body.guest ?? null };
}

export const login = (email, password, guestToken) => signIn('/api/login', { email, password }, guestToken);

export const register = ({ name, email, password, passwordConfirmation }, guestToken) =>
  signIn('/api/register', { name, email, password, password_confirmation: passwordConfirmation }, guestToken);

/** credential: the ID token from Google Identity Services. 503 until the server has GOOGLE_CLIENT_ID. */
export const googleSignIn = (credential, guestToken) => signIn('/api/auth/google', { credential }, guestToken);

export async function fetchMe(token) {
  return withXp(unwrap(await apiRequest('/api/user', token ? { token } : {})));
}

export async function logout() {
  await apiRequest('/api/logout', { method: 'POST' });
}
