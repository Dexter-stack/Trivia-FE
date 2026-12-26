// /api/og?code={code}: the 1200x630 share image for a challenge (or
// ?competition={code}&group={id} for a competition, ?sponsored={code} for a
// sponsored game), drawn from
// the server's challenge (so it can't be made to say anything else). Falls
// back to the site's usual share image.
//
// Runs on the Node.js runtime, not the edge: the image renderer and fonts
// (about 1.3 MB) are over the plan's 1 MB edge function limit.
import { readFile } from 'node:fs/promises';
import { ImageResponse } from '@vercel/og';
import { loadChallenge } from './_lib/challengeMeta.js';
import { competitionTree, loadCompetition } from './_lib/competitionMeta.js';
import { loadSponsored, sponsoredTree } from './_lib/sponsoredMeta.js';
import { ogTree } from './_lib/ogTree.js';

export const config = { runtime: 'nodejs' };

// Loaded once per instance. vercel.json includes api/_fonts with this function.
const font = (file) => readFile(new URL(`./_fonts/${file}`, import.meta.url));
let fonts;
const loadFonts = () =>
  (fonts ??= Promise.all([font('lilita-one.woff'), font('nunito-800.woff')]).then(([lilita, nunito]) => [
    { name: 'Lilita One', data: lilita, weight: 400, style: 'normal' },
    { name: 'Nunito', data: nunito, weight: 800, style: 'normal' },
  ]));

/** The image for request.url's ?code, or a redirect to the default share image. */
export async function render(request, { apiUrl = process.env.VITE_API_URL, fetchImpl = fetch } = {}) {
  const url = new URL(request.url);
  let tree = null;
  if (url.searchParams.has('sponsored')) {
    const game = await loadSponsored(url.searchParams.get('sponsored'), { apiUrl, fetchImpl });
    tree = game ? sponsoredTree(game) : null;
  } else if (url.searchParams.has('competition')) {
    const competition = await loadCompetition(url.searchParams.get('competition'), url.searchParams.get('group'), { apiUrl, fetchImpl });
    tree = competition ? competitionTree(competition) : null;
  } else {
    const challenge = await loadChallenge(url.searchParams.get('code'), { apiUrl, fetchImpl });
    tree = challenge ? ogTree(challenge) : null;
  }
  if (!tree) return Response.redirect(new URL('/og-image.png', url.origin), 302);

  return new ImageResponse(tree, {
    width: 1200,
    height: 630,
    fonts: await loadFonts(),
    headers: { 'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=600' },
  });
}

export function GET(request) {
  return render(request);
}
