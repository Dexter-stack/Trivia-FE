// The challenge share image as the plain element tree @vercel/og draws
// (no JSX, so the edge function needs no build step).

import { formatDuration } from '../../src/challenge/score.js';

const h = (type, style, ...children) => ({ type, props: { style, children: children.length === 1 ? children[0] : children } });

/** The picture, as the plain element tree ImageResponse draws (tested without rendering). */
export function ogTree(challenge) {
  const { sender, rounds_total: total } = challenge;
  const time = challenge.timed ? formatDuration(sender.time_ms) : null;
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
        display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 26, padding: '28px 70px 34px',
        background: '#eceaff', borderRadius: 36, color: '#1f1452', boxShadow: '0 12px 0 #b9b4dc',
      },
      h('div', { display: 'flex', fontSize: 40 }, `${sender.name} got`),
      h('div', { display: 'flex', fontFamily: 'Lilita One', fontSize: 128, lineHeight: 1.05, color: '#3524a8' }, `${sender.solved}/${total}`),
      ...(time ? [h('div', { display: 'flex', fontSize: 40, marginTop: -4, marginBottom: 6 }, `in ${time}`)] : []),
      h('div', { display: 'flex', fontFamily: 'Lilita One', fontSize: 58, color: '#f2606f' }, 'Can you beat that?'),
    ),
    h('div', { display: 'flex', marginTop: 30, fontSize: 30, color: '#c9c2ff' }, 'Free to play · no sign-up needed'),
  );
}
