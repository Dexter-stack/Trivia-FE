import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from './auth';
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

    await expect(login('a@b.c', 'pw')).resolves.toEqual({ token: '1|abc', user: { id: 7, name: 'Ann', email: 'a@b.c' } });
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
