// Sanctum token auth for existing users.
//
// Assumed backend contract (Trivia-BE has no login route yet):
//   POST /api/login   { email, password, device_name }  ->  { token, user }
//   POST /api/logout  (revokes the current token)
//   GET  /api/user    ->  the signed-in user (this route exists)
import { apiRequest } from './client';

const unwrap = (body) => body?.data ?? body;

export async function login(email, password) {
  const body = unwrap(
    await apiRequest('/api/login', {
      method: 'POST',
      body: { email, password, device_name: 'web' },
      token: null,
    }),
  );
  const token = body?.token ?? body?.access_token;
  if (!token) throw new Error('The server did not return a token.');
  const user = body.user ?? (await fetchMe(token));
  return { token, user };
}

export async function fetchMe(token) {
  return unwrap(await apiRequest('/api/user', token ? { token } : {}));
}

export async function logout() {
  await apiRequest('/api/logout', { method: 'POST' });
}
