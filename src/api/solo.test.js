import { describe, expect, it } from 'vitest';
import { getSoloHint, giveUpSolo, startSolo, toSoloGame } from './solo';
import { jsonResponse } from '../test/fakeFetch';

const opts = (fetchImpl) => ({ baseUrl: 'https://api.test', token: null, fetchImpl });

const SERVER_GAME = {
  data: {
    id: '01JGAME',
    difficulty: 'mixed',
    score: 0,
    max_score: 120,
    rounds: [
      {
        number: 1,
        mode: 'target_word',
        category: 'Everyday',
        prompt: 'What you do with clothes',
        slots: 2,
        tiles: [
          { id: 'a1', type: 'emoji', value: '👂' },
          { id: 'b2', type: 'letter', value: 'W' },
        ],
      },
      { number: 2, mode: 'complete_sentence', category: 'Nature', prompt: null, slots: 1, tiles: [{ id: 'c3', type: 'word', value: 'SUN' }] },
    ],
  },
};

describe('solo API', () => {
  it('starts a game signed out and maps it for the UI', async () => {
    const fetchImpl = jsonResponse(201, SERVER_GAME);
    const game = await startSolo({}, opts(fetchImpl));

    expect(game).toEqual({
      id: '01JGAME',
      category: null,
      score: 0,
      maxScore: 120,
      rounds: [
        {
          id: '1',
          number: 1,
          mode: 'word',
          category: 'Everyday',
          prompt: 'What you do with clothes',
          slots: 2,
          tiles: [
            { id: 'a1', type: 'object', display: '👂' },
            { id: 'b2', type: 'letter', display: 'W' },
          ],
        },
        { id: '2', number: 2, mode: 'sentence', category: 'Nature', prompt: null, slots: 1, tiles: [{ id: 'c3', type: 'word', display: 'SUN' }] },
      ],
    });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.test/api/solo');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBeUndefined();
  });

  it('sends the difficulty and the saved token when there is one', async () => {
    const fetchImpl = jsonResponse(201, SERVER_GAME);
    await startSolo({ difficulty: 'beginner' }, { ...opts(fetchImpl), token: 'tok' });

    const [, init] = fetchImpl.mock.calls[0];
    expect(JSON.parse(init.body)).toEqual({ difficulty: 'beginner' });
    expect(init.headers.Authorization).toBe('Bearer tok');
  });

  it('sends a category instead of a difficulty', async () => {
    const fetchImpl = jsonResponse(201, SERVER_GAME);
    await startSolo({ category: 'Football', difficulty: 'beginner' }, opts(fetchImpl));
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toEqual({ category: 'Football' });
  });

  it('rejects a malformed game', () => {
    expect(() => toSoloGame({ data: { id: 'x', rounds: [] } })).toThrow('Unexpected response from the server.');
  });

  it('fetches a hint', async () => {
    const fetchImpl = jsonResponse(200, { data: { hint: { text: '👂 is an EAR.', rules: ['letter_swap'] } } });
    await expect(getSoloHint('01JGAME', 3, opts(fetchImpl))).resolves.toEqual({ text: '👂 is an EAR.', rules: ['letter_swap'] });
    expect(fetchImpl.mock.calls[0][0]).toBe('https://api.test/api/solo/01JGAME/rounds/3/hint');
  });

  it('gives up and maps the revealed answer', async () => {
    const fetchImpl = jsonResponse(200, {
      data: { score: 60, answer: { text: 'WEAR', tile_ids: ['b2', 'a1'], explanation: 'W + EAR.', fun_fact: null } },
    });
    await expect(giveUpSolo('01JGAME', 1, opts(fetchImpl))).resolves.toEqual({
      score: 60,
      reveal: { round: 1, text: 'WEAR', tileIds: ['b2', 'a1'], explanation: 'W + EAR.', funFact: null },
    });
    expect(fetchImpl.mock.calls[0][0]).toBe('https://api.test/api/solo/01JGAME/rounds/1/give-up');
  });
});
