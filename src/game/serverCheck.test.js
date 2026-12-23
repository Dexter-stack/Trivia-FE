import { describe, expect, it } from 'vitest';
import { createServerCheck, createSoloCheck } from './serverCheck';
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

describe('createSoloCheck', () => {
  const solo = (fetchImpl) => createSoloCheck('01JGAME', opts(fetchImpl));

  it('posts tile ids to the solo round and maps a correct result with its reveal and XP', async () => {
    const fetchImpl = jsonResponse(200, {
      data: {
        correct: true,
        points: 60,
        score: 120,
        wrong_checks: 2,
        answer: { text: 'WEAR', tile_ids: ['b', 'a'], explanation: 'W + EAR.', fun_fact: 'Ears help balance.' },
        xp: {
          eligible: true,
          xp_earned: 100,
          reason: 'first_solve',
          breakdown: { correct_answer: 100, speed_bonus: 0, streak_bonus: 0, game_finished: 0 },
          new_total: 100,
          level: 2,
          xp_into_level: 0,
          xp_for_next_level: 300,
          level_up: true,
          message: null,
        },
      },
    });

    const result = await solo(fetchImpl)('3', ['b', 'a']);

    expect(result).toMatchObject({
      correct: true,
      points: 60,
      score: 120,
      answer: null,
      wrongChecks: 2,
      reveal: { round: 3, text: 'WEAR', tileIds: ['b', 'a'], explanation: 'W + EAR.', funFact: 'Ears help balance.' },
      xp: { eligible: true, earned: 100, level: 2, levelUp: true, breakdown: { correct: 100, speed: 0 } },
    });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.test/api/solo/01JGAME/rounds/3/check');
    expect(JSON.parse(init.body)).toEqual({ tile_ids: ['b', 'a'] });
  });

  it('maps a wrong attempt with nothing revealed', async () => {
    const fetchImpl = jsonResponse(200, { data: { correct: false, points: 0, score: 0, wrong_checks: 1 } });
    await expect(solo(fetchImpl)('1', ['a'])).resolves.toEqual({
      correct: false,
      points: 0,
      answer: null,
      score: 0,
      wrongChecks: 1,
      reveal: null,
      xp: null,
    });
  });

  it('treats 409 as already solved and passes on other errors', async () => {
    await expect(solo(jsonResponse(409, { message: 'You already solved this puzzle.' }))('1', ['a'])).resolves.toEqual({
      correct: true,
      points: 0,
      answer: null,
      alreadySolved: true,
    });
    await expect(solo(jsonResponse(429, { message: 'Too Many Attempts.' }))('1', ['a'])).rejects.toMatchObject({ status: 429 });
  });
});
