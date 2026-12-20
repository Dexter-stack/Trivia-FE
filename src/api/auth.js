// Sign-up and sign-in (Trivia-BE AuthController).
//
// register, login and Google sign-in all answer
//   { data: { token, user: { id, name, email, is_admin, is_guest: false },
//             guest: null | { upgraded: true } | { merged: {...} } } }
// Send the browser's guest token (if the session is a guest) as the Bearer
// token: the server then moves that guest's scores to the account, and the
// guest token stops working. Without one, send no auth header at all.
import { ApiError, apiRequest } from './client';

const unwrap = (body) => body?.data ?? body;

async function signIn(path, payload, guestToken) {
  const body = unwrap(
    await apiRequest(path, { method: 'POST', body: { ...payload, device_name: 'web' }, token: guestToken ?? null }),
  );
  const token = body?.token ?? body?.access_token;
  if (!token) throw new ApiError('The server did not return a token.', 0);
  const user = body.user ?? (await fetchMe(token));
  return { token, user, guest: body.guest ?? null };
}

export const login = (email, password, guestToken) => signIn('/api/login', { email, password }, guestToken);

export const register = ({ name, email, password, passwordConfirmation }, guestToken) =>
  signIn('/api/register', { name, email, password, password_confirmation: passwordConfirmation }, guestToken);

/** credential: the ID token from Google Identity Services. 503 until the server has GOOGLE_CLIENT_ID. */
export const googleSignIn = (credential, guestToken) => signIn('/api/auth/google', { credential }, guestToken);

export async function fetchMe(token) {
  return unwrap(await apiRequest('/api/user', token ? { token } : {}));
}

export async function logout() {
  await apiRequest('/api/logout', { method: 'POST' });
}
