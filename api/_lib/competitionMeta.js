// Share previews for competition links (/competitions/{code}, often with
// ?group={id} from an invite). Like challenge links: WhatsApp reads the Open
// Graph tags without running JavaScript, so api/competition.js serves
// index.html with these tags, and api/og.js draws the picture. Everything
// comes from the server's public competition page, so a link can't be made
// to say anything else. Tested in competitionMeta.test.js.

import { lagosTime, needsText } from '../../src/competition/competitionFormat.js';
import { CODE } from './challengeMeta.js';

const GROUP = /^\d{1,9}$/;
const h = (type, style, ...children) => ({ type, props: { style, children: children.length === 1 ? children[0] : children } });
const points = (n) => new Intl.NumberFormat('en-NG').format(n);

/** The API's competition (with the group's row as `focus`), or null if it can't be had quickly. */
export async function loadCompetition(code, group, { apiUrl, fetchImpl = fetch, timeoutMs = 2500 } = {}) {
  if (!apiUrl || !CODE.test(code ?? '')) return null;
  const query = GROUP.test(group ?? '') ? `?group=${group}` : '';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${apiUrl.replace(/\/+$/, '')}/api/competitions/${encodeURIComponent(code)}${query}`, {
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

/** One line on where the group (or the competition) stands. */
function standing(c) {
  const f = c.focus;
  if (c.status === 'cancelled') return 'This competition was cancelled.';
  if (c.status === 'ended') return c.winner ? `${c.winner.name} won!` : 'The results are in.';
  if (c.status === 'scheduled') return `Starts ${lagosTime(Date.parse(c.starts_at))} (Nigeria time).`;
  if (!f) return 'Live now!';
  return f.rank ? `${f.group.name} is #${f.rank} with ${points(f.score)} points.` : `${f.group.name} ${needsText(f.needs)}.`;
}

/** Title, description and links for a competition's preview. */
export function competitionMeta(c, origin) {
  const f = c.focus;
  const groupQuery = f ? `group=${f.group.id}` : '';
  return {
    title: f ? `Play for ${f.group.name} in ${c.name}` : `${c.name}: a team competition on Rebus`,
    description: `${standing(c)} ${c.puzzles} picture puzzles, ${c.seconds} seconds each, one go. Free to play.`,
    url: `${origin}/competitions/${c.code}${groupQuery ? `?${groupQuery}` : ''}`,
    image: `${origin}/api/og?competition=${encodeURIComponent(c.code)}${groupQuery ? `&${groupQuery}` : ''}`,
    imageAlt: `${c.name}${f ? `: ${f.group.name}` : ''}. ${standing(c)}`,
  };
}

/** The 1200x630 picture, as the plain element tree @vercel/og draws. */
export function competitionTree(c) {
  const f = c.focus;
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
        display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 24, padding: '26px 60px 30px', maxWidth: 1080,
        background: '#eceaff', borderRadius: 36, color: '#1f1452', boxShadow: '0 12px 0 #b9b4dc',
      },
      h('div', { display: 'flex', fontSize: 38 }, c.name),
      h('div', { display: 'flex', fontFamily: 'Lilita One', fontSize: f ? 96 : 72, lineHeight: 1.05, color: '#3524a8', textAlign: 'center' }, f ? f.group.name : 'Team competition'),
      h('div', { display: 'flex', fontSize: 40, marginTop: 6 }, standing(c)),
      h('div', { display: 'flex', fontFamily: 'Lilita One', fontSize: 52, color: '#f2606f', marginTop: 8 }, f ? 'Play for us!' : 'Play for your team!'),
    ),
    h('div', { display: 'flex', marginTop: 28, fontSize: 30, color: '#c9c2ff' }, c.prize ? `Prize: ${c.prize}` : 'Free to play · in your browser'),
  );
}
