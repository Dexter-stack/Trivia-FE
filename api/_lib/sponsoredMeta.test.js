// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { loadSponsored, sponsoredMeta, sponsoredTree } from './sponsoredMeta.js';
import { render } from '../sponsored.js';
import { render as renderImage } from '../og.js';

const page = `<!DOCTYPE html><html><head><title>Rebus Puzzle Game</title>
<meta property="og:title" content="Guess the picture." />
<meta property="og:image" content="https://play.example.com/og-image.png" />
</head><body><div id="root"></div></body></html>`;

const game = (extra = {}) => ({
  code: 'ACME234567',
  title: 'Acme Quiz Night',
  status: 'live',
  starts_at: '2027-01-10T17:00:00Z',
  puzzles: 10,
  seconds: 30,
  prize: null,
  brand: { name: 'Acme Data', logo_url: null, colour: '#123ABC' },
  board: [],
  ...extra,
});

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const nodes = (node) => (node && typeof node === 'object' ? [node, ...[node.props?.children].flat().flatMap(nodes)] : []);
const text = (node) => (node == null ? '' : typeof node === 'string' ? node : [node.props?.children].flat().map(text).join(' '));

describe('sponsored game share preview', () => {
  it('names the game and the brand, with no prize line when there is no prize', () => {
    expect(sponsoredMeta(game(), 'https://play.example.com')).toEqual({
      title: 'Acme Quiz Night · Sponsored by Acme Data',
      description: 'Live now! 10 picture puzzles, 30 seconds each, one go. Free to play on Rebus Puzzle Game.',
      url: 'https://play.example.com/sponsored/ACME234567',
      image: 'https://play.example.com/api/og?sponsored=ACME234567',
      imageAlt: 'Acme Quiz Night · Sponsored by Acme Data. Live now!',
    });
  });

  it('adds the prize only when there is one, and says when it starts or who topped the board', () => {
    const origin = 'https://play.example.com';
    expect(sponsoredMeta(game({ prize: '₦5,000 airtime' }), origin).description).toContain('Prize: ₦5,000 airtime.');
    expect(sponsoredMeta(game({ status: 'scheduled' }), origin).description).toMatch(/^Starts Sun 10 Jan, 6:00 pm \(Nigeria time\)\./);
    expect(sponsoredMeta(game({ status: 'ended', board: [{ name: 'Ada' }] }), origin).description).toMatch(/^Ada topped the board\./);
    expect(sponsoredMeta(game({ type: 'live', status: 'scheduled', starts_at: null }), origin).description).toMatch(/^Live game: starting soon\. .* everyone together\./);
    expect(sponsoredMeta(game({ type: 'live', status: 'scheduled' }), origin).description).toMatch(/^Live game: starts Sun 10 Jan, 6:00 pm \(Nigeria time\)\./);
  });

  it('loads the game from the API, and gives up quietly', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ data: game() }));
    expect(await loadSponsored('ACME234567', { apiUrl: 'https://api.example.com/', fetchImpl })).toEqual(game());
    expect(fetchImpl.mock.calls[0][0]).toBe('https://api.example.com/api/sponsored/ACME234567');
    expect(await loadSponsored('../admin', { apiUrl: 'https://api.example.com', fetchImpl })).toBeNull();
    expect(await loadSponsored('ACME234567', { apiUrl: 'https://api.example.com', fetchImpl: vi.fn().mockResolvedValue(json({}, 404)) })).toBeNull();
  });

  it('serves /sponsored/{code} as the app page with the preview', async () => {
    const fetchImpl = vi.fn((url) => (String(url).endsWith('/index.html') ? Promise.resolve(new Response(page)) : Promise.resolve(json({ data: game() }))));
    const res = await render(new Request('https://play.example.com/api/sponsored?code=ACME234567'), { apiUrl: 'https://api.example.com', fetchImpl });
    const html = await res.text();
    expect(html).toContain('<title>Acme Quiz Night · Sponsored by Acme Data</title>');
    expect(html).toContain('<meta property="og:image" content="https://play.example.com/api/og?sponsored=ACME234567" />');
  });

  it('draws our game name, Sponsored by with the logo, and the title, without emoji', () => {
    const tree = sponsoredTree(game({ brand: { name: 'Acme Data', logo_url: 'https://api.example.com/storage/brands/a.png', colour: '#123ABC' } }));
    const drawn = text(tree);
    expect(drawn).toContain('[ REBUS PUZZLE GAME ]');
    expect(drawn).toContain('Sponsored by');
    expect(drawn).toContain('Acme Data');
    expect(drawn).toContain('Acme Quiz Night');
    expect(drawn).toContain('Free to play');
    expect(drawn).not.toMatch(/Prize/);
    expect(drawn).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(nodes(tree).find((n) => n.type === 'img')?.props.src).toBe('https://api.example.com/storage/brands/a.png');
    // A logo that isn't an absolute URL is left out.
    expect(nodes(sponsoredTree(game({ brand: { name: 'X', logo_url: 'javascript:alert(1)' } }))).some((n) => n.type === 'img')).toBe(false);
  });

  it('draws the image as a PNG, or redirects to the default', async () => {
    const res = await renderImage(new Request('https://play.example.com/api/og?sponsored=ACME234567'), {
      apiUrl: 'https://api.example.com',
      fetchImpl: vi.fn().mockResolvedValue(json({ data: game({ prize: 'Data bundle' }) })),
    });
    expect(res.headers.get('content-type')).toBe('image/png');
    expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(5000);

    const missing = await renderImage(new Request('https://play.example.com/api/og?sponsored=NOPE123456'), {
      apiUrl: 'https://api.example.com',
      fetchImpl: vi.fn().mockResolvedValue(json({}, 404)),
    });
    expect(missing.status).toBe(302);
  }, 20000);
});
