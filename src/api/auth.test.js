import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchMe, googleSignIn, login, register } from './auth';
import { setToken } from './token';
import { jsonResponse } from '../test/fakeFetch';

beforeEach(() => vi.stubEnv('VITE_API_URL', 'https://api.test'));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  setToken(null);
});

describe('login', () => {
  it("reads Trivia-BE's { data: { token, user } } response and sends no stale token", async () => {
    setToken('old');
    const fetchMock = jsonResponse(200, { data: { token: '1|abc', user: { id: 7, name: 'Ann', email: 'a@b.c' } } });
    vi.stubGlobal('fetch', fetchMock);

    await expect(login('a@b.c', 'pw')).resolves.toEqual({ token: '1|abc', user: { id: 7, name: 'Ann', email: 'a@b.c', xp: null }, guest: null });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.test/api/login');
    expect(JSON.parse(init.body)).toEqual({ email: 'a@b.c', password: 'pw', device_name: 'web' });
    expect(init.headers).not.toHaveProperty('Authorization');
  });

  it('surfaces the 422 credentials error', async () => {
    vi.stubGlobal(
      'fetch',
      jsonResponse(422, {
        message: 'The provided credentials are incorrect.',
        errors: { email: ['The provided credentials are incorrect.'] },
      }),
    );
    await expect(login('a@b.c', 'bad')).rejects.toMatchObject({ status: 422, message: 'The provided credentials are incorrect.' });
  });
});

describe('sign-up and Google, from a guest session', () => {
  const account = { token: '2|acc', user: { id: 12, name: 'Sam', email: 's@x.y', is_admin: false, is_guest: false } };

  it('register sends the guest token so the guest becomes the account', async () => {
    const fetchMock = jsonResponse(201, { data: { ...account, guest: { upgraded: true } } });
    vi.stubGlobal('fetch', fetchMock);
    const res = await register({ name: 'Sam', email: 's@x.y', password: 'secret123', passwordConfirmation: 'secret123' }, 'guest-tok');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.test/api/register');
    expect(init.headers.Authorization).toBe('Bearer guest-tok');
    expect(JSON.parse(init.body)).toEqual({
      name: 'Sam', email: 's@x.y', password: 'secret123', password_confirmation: 'secret123', device_name: 'web',
    });
    expect(res).toEqual({ ...account, user: { ...account.user, xp: null }, guest: { upgraded: true } });
  });

  it('login and Google pass the guest token too, and report a merge', async () => {
    const merged = { merged: { rooms_moved: 2, rooms_kept_from_account: 0, rooms_taken_from_guest: 0 } };
    const fetchMock = jsonResponse(200, { data: { ...account, guest: merged } });
    vi.stubGlobal('fetch', fetchMock);
    expect((await login('s@x.y', 'pw', 'guest-tok')).guest).toEqual(merged);
    expect((await googleSignIn('google-id-token', 'guest-tok')).guest).toEqual(merged);
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe('https://api.test/api/auth/google');
    expect(JSON.parse(init.body)).toEqual({ credential: 'google-id-token', device_name: 'web' });
    expect(init.headers.Authorization).toBe('Bearer guest-tok');
  });

  it("surfaces Google's 503 when the server isn't configured", async () => {
    vi.stubGlobal('fetch', jsonResponse(503, { message: 'Google sign-in is not configured.' }));
    await expect(googleSignIn('x')).rejects.toMatchObject({ status: 503, message: 'Google sign-in is not configured.' });
  });
});

describe('XP profile on the user', () => {
  it('normalises user.xp from sign-in and from /api/user', async () => {
    const xp = {
      eligible: true, total_xp: 450, level: 3, xp_into_level: 50, xp_for_next_level: 500,
      rank_title: 'Learner', next_rank: { title: 'Sharp', level: 6, xp: 2500 }, message: null,
    };
    vi.stubGlobal('fetch', jsonResponse(200, { data: { token: '1|abc', user: { id: 7, name: 'Ann', xp } } }));
    const { user } = await login('a@b.c', 'pw');
    expect(user.xp).toEqual({
      eligible: true, total: 450, level: 3, into: 50, forNext: 500,
      rankTitle: 'Learner', nextRank: { title: 'Sharp', level: 6, xp: 2500 }, message: null,
    });

    vi.stubGlobal('fetch', jsonResponse(200, { id: 7, name: 'Ann', xp_total: 450, xp: { ...xp, total_xp: 460, xp_into_level: 60 } }));
    expect((await fetchMe('tok')).xp).toMatchObject({ total: 460, into: 60, level: 3 });

    // Older servers: /api/user without the profile.
    vi.stubGlobal('fetch', jsonResponse(200, { id: 7, name: 'Ann', xp_total: 450 }));
    expect((await fetchMe('tok')).xp).toBeNull();
  });
});
