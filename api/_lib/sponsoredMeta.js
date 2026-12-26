// Share previews for sponsored game links (/sponsored/{code}). Like
// competition links: WhatsApp reads the Open Graph tags without running
// JavaScript, so api/sponsored.js serves index.html with these tags, and
// api/og.js?sponsored={code} draws the picture: our game's name, "Sponsored
// by" with the brand's logo, the title and where it stands. Everything
// comes from the server's public game page. No emoji in the picture (the
// renderer would fetch emoji art). Tested in sponsoredMeta.test.js.

import { lagosTime } from '../../src/competition/competitionFormat.js';
import { CODE } from './challengeMeta.js';

const HEX = /^#[0-9A-F]{6}$/i;
const h = (type, style, ...children) => ({ type, props: { style, children: children.length === 1 ? children[0] : children } });

/** The API's game page, or null if it can't be had quickly. */
export async function loadSponsored(code, { apiUrl, fetchImpl = fetch, timeoutMs = 2500 } = {}) {
  if (!apiUrl || !CODE.test(code ?? '')) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${apiUrl.replace(/\/+$/, '')}/api/sponsored/${encodeURIComponent(code)}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const body = await res.json();
    return body?.data?.code ? body.data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** One line on where the game stands. Previews have no viewer, so times are Nigeria time. */
function standing(g) {
  if (g.status === 'cancelled') return 'This game was cancelled.';
  if (g.status === 'ended') return g.board?.[0] ? `${g.board[0].name} topped the board.` : 'The results are in.';
  if (g.status === 'scheduled') {
    if (!g.starts_at) return 'Live game: starting soon.';
    return `${g.type === 'live' ? 'Live game: starts' : 'Starts'} ${lagosTime(Date.parse(g.starts_at))} (Nigeria time).`;
  }
  return g.type === 'live' ? 'Being played live right now.' : 'Live now!';
}

/** Title, description and links for a game's preview. */
export function sponsoredMeta(g, origin) {
  const by = g.brand?.name ? ` · Sponsored by ${g.brand.name}` : '';
  const prize = g.prize ? ` Prize: ${g.prize}.` : '';
  return {
    title: `${g.title}${by}`,
    description: `${standing(g)} ${g.puzzles} picture puzzles, ${g.seconds} seconds each, ${g.type === 'live' ? 'everyone together' : 'one go'}.${prize} Free to play on Rebus Puzzle Game.`,
    url: `${origin}/sponsored/${g.code}`,
    image: `${origin}/api/og?sponsored=${encodeURIComponent(g.code)}`,
    imageAlt: `${g.title}${by}. ${standing(g)}`,
  };
}

/** The 1200x630 picture, as the plain element tree @vercel/og draws. */
export function sponsoredTree(g) {
  const brand = g.brand ?? {};
  const accent = HEX.test(brand.colour ?? '') ? brand.colour : '#ffc94d';
  const logo = typeof brand.logo_url === 'string' && /^https?:\/\//.test(brand.logo_url) ? brand.logo_url : null;
  return h(
    'div',
    {
      width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      background: '#3524a8', color: '#fff', fontFamily: 'Nunito', padding: 30,
    },
    h('div', { display: 'flex', fontFamily: 'Lilita One', fontSize: 34, color: '#c9c2ff', letterSpacing: 2 }, '[ REBUS PUZZLE GAME ]'),
    h(
      'div',
      {
        display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 22, padding: '24px 60px 30px', maxWidth: 1080,
        background: '#eceaff', borderRadius: 36, color: '#1f1452', boxShadow: '0 12px 0 #b9b4dc', borderTop: `14px solid ${accent}`,
      },
      h(
        'div',
        { display: 'flex', alignItems: 'center', fontSize: 30, color: '#4a3f8a' },
        'Sponsored by',
        ...(logo ? [{ type: 'img', props: { src: logo, height: 64, width: 160, style: { objectFit: 'contain', marginLeft: 16 } } }] : []),
        h('div', { display: 'flex', marginLeft: 14, fontFamily: 'Lilita One', fontSize: 38, color: '#1f1452' }, brand.name ?? ''),
      ),
      h('div', { display: 'flex', fontFamily: 'Lilita One', fontSize: 80, lineHeight: 1.05, color: '#3524a8', textAlign: 'center', marginTop: 10 }, g.title),
      h('div', { display: 'flex', fontSize: 38, marginTop: 8 }, standing(g)),
    ),
    h('div', { display: 'flex', marginTop: 26, fontSize: 30, color: '#c9c2ff' }, g.prize ? `Prize: ${g.prize}` : 'Free to play · in your browser'),
  );
}
