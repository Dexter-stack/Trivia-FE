import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { apiRequest } from '../api/client';

const SOON_MS = 24 * 60 * 60 * 1000;

/** GET /api/competitions, keeping only what Home needs (no competition module in the first load). */
export async function fetchCompetitionLine() {
  const body = await apiRequest('/api/competitions');
  const now = Date.now();
  const list = (body?.data ?? []).map((c) => ({ code: c.code, name: c.name, status: c.status, startsAt: Date.parse(c.starts_at) }));
  return list.find((c) => c.status === 'live') ?? list.find((c) => c.status === 'scheduled' && c.startsAt - now < SOON_MS) ?? null;
}

/** Home: one slim line while a competition is live or starts within a day. */
export default function CompetitionLine({ load = fetchCompetitionLine }) {
  const [competition, setCompetition] = useState(null);

  useEffect(() => {
    let live = true;
    load()
      .then((c) => live && setCompetition(c))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [load]);

  if (!competition) return null;
  return (
    <Link className="home-competition" to={`/competitions/${competition.code}`}>
      <span aria-hidden="true">🏆</span>
      <span className="home-competition__text">
        <b>{competition.name}</b> {competition.status === 'live' ? 'is live' : 'starts soon'}
      </span>
      <span className="home-competition__go">{competition.status === 'live' ? 'Play' : 'Join'} →</span>
    </Link>
  );
}
