// /sponsored/{code} (rewritten here by vercel.json): the app's page, with
// this sponsored game's share preview in its Open Graph tags. If it can't be
// loaded, the page is served as it is.
import { injectMeta } from './_lib/challengeMeta.js';
import { loadSponsored, sponsoredMeta } from './_lib/sponsoredMeta.js';

export const config = { runtime: 'edge' };

export async function render(request, { apiUrl = process.env.VITE_API_URL, fetchImpl = fetch } = {}) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code') ?? url.pathname.split('/').pop();
  const origin = (process.env.VITE_SITE_URL || url.origin).replace(/\/+$/, '');

  const [page, game] = await Promise.all([fetchImpl(new URL('/index.html', url.origin)).then((r) => r.text()), loadSponsored(code, { apiUrl, fetchImpl })]);

  return new Response(game ? injectMeta(page, sponsoredMeta(game, origin)) : page, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=600',
    },
  });
}

export default function handler(request) {
  return render(request);
}
