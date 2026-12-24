// /api/og?code={code}: the 1200x630 share image for a challenge, drawn from
// the server's challenge (so it can't be made to say anything else). Falls
// back to the site's usual share image.
import { ImageResponse } from '@vercel/og';
import { loadChallenge } from './_lib/challengeMeta.js';
import { ogTree } from './_lib/ogTree.js';

export const config = { runtime: 'edge' };

const lilita = fetch(new URL('./_fonts/lilita-one.woff', import.meta.url)).then((r) => r.arrayBuffer());
const nunito = fetch(new URL('./_fonts/nunito-800.woff', import.meta.url)).then((r) => r.arrayBuffer());

export default async function handler(request) {
  const url = new URL(request.url);
  const challenge = await loadChallenge(url.searchParams.get('code'), { apiUrl: process.env.VITE_API_URL });
  if (!challenge) return Response.redirect(new URL('/og-image.png', url.origin), 302);

  return new ImageResponse(ogTree(challenge), {
    width: 1200,
    height: 630,
    fonts: [
      { name: 'Lilita One', data: await lilita, weight: 400, style: 'normal' },
      { name: 'Nunito', data: await nunito, weight: 800, style: 'normal' },
    ],
    headers: { 'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=600' },
  });
}
