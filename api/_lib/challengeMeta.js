// Share previews for challenge links. WhatsApp and other apps read the
// page's Open Graph tags without running JavaScript, so /c/{code} is served
// by an edge function that puts this challenge's tags into index.html.
// Used by api/challenge.js and api/og.js; tested in challengeMeta.test.js.

import { formatDuration, scoreLine } from '../../src/challenge/score.js';

export const CODE = /^[A-Za-z0-9]{4,12}$/;

/** The API's challenge (public summary), or null if it can't be had quickly. */
export async function loadChallenge(code, { apiUrl, fetchImpl = fetch, timeoutMs = 2500 } = {}) {
  if (!apiUrl || !CODE.test(code ?? '')) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${apiUrl.replace(/\/+$/, '')}/api/challenges/${encodeURIComponent(code)}`, {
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

/** Title, description and links for a challenge's preview. */
export function challengeMeta(challenge, origin) {
  const { sender, rounds_total: total, round_seconds: seconds } = challenge;
  // Timed challenges (newer ones) carry the sender's total answer time.
  const time = challenge.timed ? formatDuration(sender.time_ms) : null;
  return {
    title: `${sender.name} got ${scoreLine(sender.solved, total, time ? sender.time_ms : null)} on Rebus. Can you beat that?`,
    description: `${total} picture puzzles, ${seconds} seconds each. Play free in your browser, no sign-up needed.`,
    url: `${origin}/c/${challenge.code}`,
    image: `${origin}/api/og?code=${encodeURIComponent(challenge.code)}`,
    imageAlt: `${sender.name}'s Rebus challenge: ${sender.solved} of ${total} solved${time ? ` in ${time}` : ''}.`,
  };
}

const escape = (text) =>
  String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** index.html with the preview tags (and <title>) set to `meta`, adding any that are missing. */
export function injectMeta(html, meta) {
  const tags = {
    'og:title': meta.title,
    'og:description': meta.description,
    'og:url': meta.url,
    'og:image': meta.image,
    'og:image:alt': meta.imageAlt,
    'twitter:title': meta.title,
    'twitter:description': meta.description,
    'twitter:image': meta.image,
    description: meta.description,
  };

  let out = html.replace(/<title>[^<]*<\/title>/, `<title>${escape(meta.title)}</title>`);
  for (const [key, value] of Object.entries(tags)) {
    const attr = key.startsWith('og:') ? 'property' : 'name';
    // One tag per key, whatever its attribute order or line breaks.
    const pattern = new RegExp(`<meta\\s+${attr}="${key.replace(/[.:]/g, '\\$&')}"[^>]*>`, 's');
    const tag = `<meta ${attr}="${key}" content="${escape(value)}" />`;
    out = pattern.test(out) ? out.replace(pattern, tag) : out.replace('</head>', `    ${tag}\n  </head>`);
  }
  return out;
}
