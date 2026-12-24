// /c/{code} (rewritten here by vercel.json): the app's page, with this
// challenge's share preview in its Open Graph tags. If the challenge can't be
// loaded, the page is served as it is and the app shows the error.
import { challengeMeta, injectMeta, loadChallenge } from './_lib/challengeMeta.js';

export const config = { runtime: 'edge' };

export async function render(request, { apiUrl = process.env.VITE_API_URL, fetchImpl = fetch } = {}) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code') ?? url.pathname.split('/').pop();
  const origin = (process.env.VITE_SITE_URL || url.origin).replace(/\/+$/, '');

  const [page, challenge] = await Promise.all([
    fetchImpl(new URL('/index.html', url.origin)).then((r) => r.text()),
    loadChallenge(code, { apiUrl, fetchImpl }),
  ]);

  return new Response(challenge ? injectMeta(page, challengeMeta(challenge, origin)) : page, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      // The score can change hands; previews refresh within minutes.
      'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=600',
    },
  });
}

export default function handler(request) {
  return render(request);
}
