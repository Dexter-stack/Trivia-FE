import { describe, expect, it } from 'vitest';
import { createServerCheck } from './serverCheck';
import { jsonResponse } from '../test/fakeFetch';

const opts = (fetchImpl) => ({ baseUrl: 'https://api.test', token: 'tok', fetchImpl });

describe('createServerCheck', () => {
  it('posts tile ids to the room answer endpoint and maps the result', async () => {
    const fetchImpl = jsonResponse(200, { data: { round: 2, correct: true, points: 84, score: 312 } });
    const check = createServerCheck('AB 12', opts(fetchImpl));

    await expect(check('r01', ['t3', 't1'])).resolves.toEqual({
      correct: true,
      points: 84,
      answer: null,
      score: 312,
      round: 2,
    });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.test/api/rooms/AB%2012/answer');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ tile_ids: ['t3', 't1'] });
    expect(init.headers.Authorization).toBe('Bearer tok');
  });

  it('maps a wrong attempt', async () => {
    const check = createServerCheck('ROOM', opts(jsonResponse(200, { data: { round: 1, correct: false, points: 0, score: 0 } })));
    await expect(check('r01', ['t1'])).resolves.toMatchObject({ correct: false, points: 0, score: 0 });
  });

  it('treats 409 as "already solved" (e.g. solved, then reloaded the page)', async () => {
    const check = createServerCheck('ROOM', opts(jsonResponse(409, { message: 'You already answered this round correctly.' })));
    await expect(check('r01', ['t1'])).resolves.toEqual({ correct: true, points: 0, answer: null, alreadySolved: true });
  });

  it('passes on other server rule errors (round closed)', async () => {
    const check = createServerCheck('ROOM', opts(jsonResponse(422, { message: 'This round is closed.' })));
    await expect(check('r01', ['t1'])).rejects.toMatchObject({ status: 422, message: 'This round is closed.' });
  });

  it('rejects a malformed response', async () => {
    const check = createServerCheck('ROOM', opts(jsonResponse(200, { nope: true })));
    await expect(check('r01', ['t1'])).rejects.toThrow('Unexpected response from the server.');
  });
});
