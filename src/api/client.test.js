import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest } from './client';
import { setToken } from './token';
import { jsonResponse } from '../test/fakeFetch';

const base = { baseUrl: 'https://api.test/' };

afterEach(() => setToken(null));

describe('apiRequest', () => {
  it('sends JSON with the bearer token and returns the parsed body', async () => {
    setToken('abc123');
    const fetchImpl = jsonResponse(200, { data: { ok: true } });
    const body = await apiRequest('/api/x', { ...base, method: 'POST', body: { a: 1 }, fetchImpl });

    expect(body).toEqual({ data: { ok: true } });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.test/api/x');
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"a":1}');
    expect(init.headers).toMatchObject({
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: 'Bearer abc123',
    });
  });

  it('omits Authorization when there is no token', async () => {
    const fetchImpl = jsonResponse(200, {});
    await apiRequest('/api/x', { ...base, fetchImpl });
    expect(fetchImpl.mock.calls[0][1].headers).not.toHaveProperty('Authorization');
  });

  it("uses Laravel's message and keeps status and validation errors", async () => {
    const fetchImpl = jsonResponse(422, { message: 'The tile ids field is required.', errors: { tile_ids: ['x'] } });
    const err = await apiRequest('/api/x', { ...base, fetchImpl }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 422, message: 'The tile ids field is required.', errors: { tile_ids: ['x'] } });
  });

  it('falls back to a friendly message when the body has none', async () => {
    const err = await apiRequest('/api/x', { ...base, fetchImpl: jsonResponse(429) }).catch((e) => e);
    expect(err).toMatchObject({ status: 429, message: 'Too many attempts. Slow down a little.' });
  });

  it('reports network failures as status 0', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const err = await apiRequest('/api/x', { ...base, fetchImpl }).catch((e) => e);
    expect(err).toMatchObject({ status: 0, message: 'Could not reach the server. Check your connection.' });
  });

  it('times out slow requests', async () => {
    const fetchImpl = vi.fn(
      (_url, { signal }) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))),
        ),
    );
    const err = await apiRequest('/api/x', { ...base, fetchImpl, timeoutMs: 5 }).catch((e) => e);
    expect(err).toMatchObject({ status: 0, message: 'The server took too long to respond.' });
  });

  it('fails clearly when VITE_API_URL is missing', async () => {
    const err = await apiRequest('/api/x', { baseUrl: '', fetchImpl: vi.fn() }).catch((e) => e);
    expect(err).toMatchObject({ status: 0, message: 'VITE_API_URL is not set.' });
  });
});
