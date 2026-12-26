import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { apiRequest } from '../api/client';

const SOON_MS = 24 * 60 * 60 * 1000;
const HEX = /^#[0-9A-F]{6}$/i;

/** GET /api/sponsored, keeping only what Home needs (no sponsored module in the first load). Tests mock it in src/test/setup.js. */
export async function fetchSponsoredLine() {
  const body = await apiRequest('/api/sponsored');
  const now = Date.now();
  const list = (body?.data ?? []).map((g) => ({
    code: g.code,
    title: g.title,
    status: g.status,
    isLive: g.type === 'live',
    startsAt: g.starts_at ? Date.parse(g.starts_at) : null,
    brand: g.brand ? { name: g.brand.name, logoUrl: g.brand.logo_url ?? null, colour: HEX.test(g.brand.colour ?? '') ? g.brand.colour : null } : null,
    prize: g.prize ?? null,
  }));
  const soon = (g) => g.status === 'scheduled' && (g.startsAt == null ? g.isLive : g.startsAt - now < SOON_MS);
  // A live game already being played can't be joined: not on Home.
  return list.find((g) => g.status === 'live' && !g.isLive) ?? list.find(soon) ?? null;
}

const shortTime = (ms) => new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).format(ms);

/** "6:30 pm", or "soon" with no time or once its time has passed (it waits for an admin to start it). */
function liveWhen(game) {
  return game.startsAt != null && game.startsAt > Date.now() ? shortTime(game.startsAt) : 'soon';
}

/** What the card's button says: a live game is joined before it starts. */
function goText(game) {
  if (game.status === 'live') return 'Play';
  return game.isLive ? 'Join' : 'Soon';
}

/** Home: one slim card while a public sponsored game is live or starts within a day (a live game without a time: until it starts). */
export default function SponsoredLine({ load = fetchSponsoredLine }) {
  const [game, setGame] = useState(null);

  useEffect(() => {
    let live = true;
    load()
      .then((g) => live && setGame(g))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [load]);

  if (!game) return null;
  return (
    <Link className="home-sponsored" to={`/sponsored/${game.code}`} style={game.brand?.colour ? { '--brand': game.brand.colour } : undefined}>
      {game.brand?.logoUrl ? <img className="home-sponsored__logo" src={game.brand.logoUrl} alt="" height="32" loading="lazy" /> : <span aria-hidden="true">🎁</span>}
      <span className="home-sponsored__text">
        <b>{game.title}</b>
        <small>
          {game.brand ? `Sponsored by ${game.brand.name}` : ''}
          {game.isLive && game.status === 'scheduled' ? ` · Live ${liveWhen(game)}` : ''}
          {game.prize ? ` · 🎁 ${game.prize}` : ''}
        </small>
      </span>
      <span className="home-sponsored__go">{goText(game)} →</span>
    </Link>
  );
}
