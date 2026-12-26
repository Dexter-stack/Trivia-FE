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
    startsAt: Date.parse(g.starts_at),
    brand: g.brand ? { name: g.brand.name, logoUrl: g.brand.logo_url ?? null, colour: HEX.test(g.brand.colour ?? '') ? g.brand.colour : null } : null,
    prize: g.prize ?? null,
  }));
  return list.find((g) => g.status === 'live') ?? list.find((g) => g.status === 'scheduled' && g.startsAt - now < SOON_MS) ?? null;
}

/** Home: one slim card while a public sponsored game is live or starts within a day. */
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
          {game.prize ? ` · 🎁 ${game.prize}` : ''}
        </small>
      </span>
      <span className="home-sponsored__go">{game.status === 'live' ? 'Play' : 'Soon'} →</span>
    </Link>
  );
}
