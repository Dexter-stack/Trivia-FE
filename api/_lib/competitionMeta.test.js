// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { competitionMeta, competitionTree, loadCompetition } from './competitionMeta.js';
import { render } from '../competition.js';
import { render as renderImage } from '../og.js';

const page = `<!DOCTYPE html><html><head><title>Rebus Puzzle Game</title>
<meta property="og:title" content="Guess the picture." />
<meta property="og:image" content="https://play.example.com/og-image.png" />
</head><body><div id="root"></div></body></html>`;

const competition = (extra = {}) => ({
  code: 'CUP123',
  name: 'Campus Cup',
  status: 'live',
  starts_at: '2027-01-10T17:00:00Z',
  puzzles: 15,
  seconds: 30,
  prize: null,
  winner: null,
  focus: { group: { id: 2, name: 'Unilag' }, rank: 2, score: 1240, needs: 0 },
  ...extra,
});

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const text = (node) => (typeof node === 'string' ? node : [node?.props?.children].flat().map(text).join(' '));

describe('competition share preview', () => {
  it('invites people to play for the group, with where it stands', () => {
    expect(competitionMeta(competition(), 'https://play.example.com')).toEqual({
      title: 'Play for Unilag in Campus Cup',
      description: 'Unilag is #2 with 1,240 points. 15 picture puzzles, 30 seconds each, one go. Free to play.',
      url: 'https://play.example.com/competitions/CUP123?group=2',
      image: 'https://play.example.com/api/og?competition=CUP123&group=2',
      imageAlt: 'Campus Cup: Unilag. Unilag is #2 with 1,240 points.',
    });
  });

  it('says when it starts, who needs players, and who won', () => {
    const origin = 'https://play.example.com';
    expect(competitionMeta(competition({ status: 'scheduled', focus: null }), origin)).toMatchObject({
      title: 'Campus Cup: a team competition on Rebus',
      description: expect.stringMatching(/^Starts Sun 10 Jan, 6:00 pm \(Nigeria time\)\./),
      url: `${origin}/competitions/CUP123`,
    });
    expect(competitionMeta(competition({ focus: { group: { id: 2, name: 'UI' }, rank: null, score: 0, needs: 3 } }), origin).description).toMatch(/^UI needs 3 more players\./);
    expect(competitionMeta(competition({ status: 'ended', winner: { name: 'Unilag' } }), origin).description).toMatch(/^Unilag won!/);
  });

  it('loads the competition with the group from the API, and gives up quietly', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ data: competition() }));
    expect(await loadCompetition('CUP123', '2', { apiUrl: 'https://api.example.com/', fetchImpl })).toEqual(competition());
    expect(fetchImpl.mock.calls[0][0]).toBe('https://api.example.com/api/competitions/CUP123?group=2');
    await loadCompetition('CUP123', '2&x=1', { apiUrl: 'https://api.example.com', fetchImpl });
    expect(fetchImpl.mock.calls[1][0]).toBe('https://api.example.com/api/competitions/CUP123');
    expect(await loadCompetition('../admin', null, { apiUrl: 'https://api.example.com', fetchImpl })).toBeNull();
    expect(await loadCompetition('CUP123', null, { apiUrl: 'https://api.example.com', fetchImpl: vi.fn().mockResolvedValue(json({}, 404)) })).toBeNull();
  });

  it('serves /competitions/{code} as the app page with the preview', async () => {
    const fetchImpl = vi.fn((url) => (String(url).endsWith('/index.html') ? Promise.resolve(new Response(page)) : Promise.resolve(json({ data: competition() }))));
    const res = await render(new Request('https://play.example.com/api/competition?code=CUP123&group=2'), { apiUrl: 'https://api.example.com', fetchImpl });
    const html = await res.text();
    expect(html).toContain('<title>Play for Unilag in Campus Cup</title>');
    expect(html).toContain('<meta property="og:image" content="https://play.example.com/api/og?competition=CUP123&amp;group=2" />');
    expect(fetchImpl.mock.calls.map(([u]) => String(u))).toContain('https://api.example.com/api/competitions/CUP123?group=2');
  });

  it('draws the group and its standing, without emoji', () => {
    const drawn = text(competitionTree(competition({ prize: 'Data bundles' })));
    expect(drawn).toContain('Unilag');
    expect(drawn).toContain('Unilag is #2 with 1,240 points.');
    expect(drawn).toContain('Prize: Data bundles');
    expect(drawn).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('draws the competition image as a PNG, or redirects to the default', async () => {
    const res = await renderImage(new Request('https://play.example.com/api/og?competition=CUP123&group=2'), {
      apiUrl: 'https://api.example.com',
      fetchImpl: vi.fn().mockResolvedValue(json({ data: competition() })),
    });
    expect(res.headers.get('content-type')).toBe('image/png');
    const png = new Uint8Array(await res.arrayBuffer());
    expect([...png.slice(1, 4)].map((ch) => String.fromCharCode(ch)).join('')).toBe('PNG');

    const missing = await renderImage(new Request('https://play.example.com/api/og?competition=NOPE99'), {
      apiUrl: 'https://api.example.com',
      fetchImpl: vi.fn().mockResolvedValue(json({}, 404)),
    });
    expect(missing.status).toBe(302);
  }, 20000);
});
