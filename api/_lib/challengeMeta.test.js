// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { challengeMeta, injectMeta, loadChallenge } from './challengeMeta.js';
import { ogTree } from './ogTree.js';
import { render } from '../challenge.js';
import { render as renderImage } from '../og.js';

const page = `<!DOCTYPE html>
<html>
  <head>
    <title>Rebus Puzzle Game</title>
    <meta
      name="description"
      content="Default description"
    />
    <meta property="og:title" content="Guess the picture." />
    <meta property="og:url" content="https://play.example.com/" />
    <meta property="og:image" content="https://play.example.com/og-image.png" />
    <meta name="twitter:image" content="https://play.example.com/og-image.png" />
  </head>
  <body><div id="root"></div></body>
</html>`;

const challenge = {
  code: 'K7P2QX',
  sender: { name: 'Ada "A" <b>', solved: 8, points: 600 },
  rounds_total: 10,
  round_seconds: 30,
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('challenge share preview', () => {
  it('describes the challenge, with absolute links', () => {
    const meta = challengeMeta({ ...challenge, sender: { name: 'Ada', solved: 8 } }, 'https://play.example.com');
    expect(meta).toEqual({
      title: 'Ada got 8/10 on Rebus. Can you beat that?',
      description: '10 picture puzzles, 30 seconds each. Play free in your browser, no sign-up needed.',
      url: 'https://play.example.com/c/K7P2QX',
      image: 'https://play.example.com/api/og?code=K7P2QX',
      imageAlt: "Ada's Rebus challenge: 8 of 10 solved.",
    });
  });

  it('replaces the page\'s tags (escaped), once each, and adds missing ones', () => {
    const html = injectMeta(page, challengeMeta(challenge, 'https://play.example.com'));

    expect(html).toContain('<title>Ada &quot;A&quot; &lt;b&gt; got 8/10 on Rebus. Can you beat that?</title>');
    expect(html).toContain('<meta property="og:url" content="https://play.example.com/c/K7P2QX" />');
    expect(html).toContain('<meta property="og:image" content="https://play.example.com/api/og?code=K7P2QX" />');
    expect(html).toContain('<meta name="twitter:title" content="Ada');
    expect(html.match(/name="description"/g)).toHaveLength(1);
    expect(html.match(/property="og:image"/g)).toHaveLength(1);
    expect(html).not.toContain('Default description');
    expect(html).not.toContain('<b>');
    expect(html).toContain('<div id="root"></div>');
  });

  it('loads the challenge from the API, and gives up quietly', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ data: challenge }));
    expect(await loadChallenge('K7P2QX', { apiUrl: 'https://api.example.com/', fetchImpl })).toEqual(challenge);
    expect(fetchImpl.mock.calls[0][0]).toBe('https://api.example.com/api/challenges/K7P2QX');

    expect(await loadChallenge('../admin', { apiUrl: 'https://api.example.com', fetchImpl })).toBeNull();
    expect(await loadChallenge('K7P2QX', { apiUrl: '', fetchImpl })).toBeNull();
    expect(await loadChallenge('K7P2QX', { apiUrl: 'https://api.example.com', fetchImpl: vi.fn().mockResolvedValue(json({}, 404)) })).toBeNull();
    expect(await loadChallenge('K7P2QX', { apiUrl: 'https://api.example.com', fetchImpl: vi.fn().mockRejectedValue(new Error('down')) })).toBeNull();
  });

  it('serves /c/{code} as the app page with the preview, or as it is', async () => {
    const fetchImpl = vi.fn((url) => (String(url).endsWith('/index.html') ? Promise.resolve(new Response(page)) : Promise.resolve(json({ data: challenge }))));
    const res = await render(new Request('https://play.example.com/api/challenge?code=K7P2QX'), { apiUrl: 'https://api.example.com', fetchImpl });

    expect(res.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    const html = await res.text();
    expect(html).toContain('got 8/10 on Rebus');
    expect(html).toContain('https://play.example.com/api/og?code=K7P2QX');

    const down = vi.fn((url) => (String(url).endsWith('/index.html') ? Promise.resolve(new Response(page)) : Promise.reject(new Error('down'))));
    const plain = await render(new Request('https://play.example.com/api/challenge?code=K7P2QX'), { apiUrl: 'https://api.example.com', fetchImpl: down });
    expect(await plain.text()).toBe(page);
  });

  it('draws the score on the share image', () => {
    const text = JSON.stringify(ogTree({ sender: { name: 'Ada', solved: 8 }, rounds_total: 10 }));
    expect(text).toContain('Ada got');
    expect(text).toContain('8/10');
    expect(text).toContain('Can you beat that?');
  });

  it('adds the sender\'s time on timed challenges only', () => {
    const timed = { ...challenge, timed: true, sender: { name: 'Ada', solved: 8, time_ms: 160_000 } };
    expect(challengeMeta(timed, 'https://play.example.com')).toMatchObject({
      title: 'Ada got 8/10 in 2m 40s on Rebus. Can you beat that?',
      imageAlt: "Ada's Rebus challenge: 8 of 10 solved in 2m 40s.",
    });
    expect(JSON.stringify(ogTree(timed))).toContain('in 2m 40s');

    const old = { ...timed, timed: false };
    expect(challengeMeta(old, 'https://play.example.com').title).toBe('Ada got 8/10 on Rebus. Can you beat that?');
    expect(JSON.stringify(ogTree(old))).not.toContain(' in ');
  });

  it('draws the share image as a PNG on the Node.js runtime, or redirects to the default', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ data: { ...challenge, sender: { name: 'Ada', solved: 8 } } }));
    const res = await renderImage(new Request('https://play.example.com/api/og?code=K7P2QX'), { apiUrl: 'https://api.example.com', fetchImpl });
    expect(res.headers.get('content-type')).toBe('image/png');
    const png = new Uint8Array(await res.arrayBuffer());
    expect([...png.slice(1, 4)].map((c) => String.fromCharCode(c)).join('')).toBe('PNG');

    const missing = await renderImage(new Request('https://play.example.com/api/og?code=K7P2QX'), {
      apiUrl: 'https://api.example.com',
      fetchImpl: vi.fn().mockResolvedValue(json({}, 404)),
    });
    expect(missing.status).toBe(302);
    expect(missing.headers.get('location')).toBe('https://play.example.com/og-image.png');
  }, 20000);
});
