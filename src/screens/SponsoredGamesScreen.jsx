import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { fetchSponsoredGames } from '../api/sponsored';
import { localTime, plural, STATUS_LABELS } from '../competition/competitionFormat';
import SponsoredBy from '../sponsored/SponsoredBy';

/** /sponsored: public sponsored games, live first, then upcoming, then recently ended. */
export default function SponsoredGamesScreen({ load = fetchSponsoredGames }) {
  const [state, setState] = useState({ status: 'loading', items: [], error: null });

  useEffect(() => {
    let live = true;
    load()
      .then((items) => live && setState({ status: 'ready', items, error: null }))
      .catch((err) => live && setState({ status: 'error', items: [], error: err?.message ?? 'Could not load the games.' }));
    return () => {
      live = false;
    };
  }, [load]);

  return (
    <main className="app competitions">
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      <h1 className="title">Sponsored games</h1>
      <p className="subtitle">Special games from brands we work with. One go each.</p>

      {state.status === 'loading' && (
        <p className="subtitle" role="status">
          Loading…
        </p>
      )}
      {state.status === 'error' && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
      {state.status === 'ready' && state.items.length === 0 && (
        <section className="card" role="status">
          <p>No sponsored games right now. Check back soon!</p>
        </section>
      )}

      <ul className="competition-list">
        {state.items.map((g) => (
          <li key={g.code}>
            <Link className={`card competition-card competition-card--${g.status} sponsored-card`} to={`/sponsored/${g.code}`} style={g.brand?.colour ? { '--brand': g.brand.colour } : undefined}>
              <span className="competition-card__top">
                <span className={`pill pill--${g.status}`}>{STATUS_LABELS[g.status] ?? g.status}</span>
              </span>
              <span className="competition-card__name">{g.title}</span>
              <SponsoredBy brand={g.brand} size="strip" />
              <span className="competition-card__meta">
                {g.status === 'scheduled' ? `Starts ${localTime(g.startsAt)}` : g.status === 'live' ? `Ends ${localTime(g.endsAt)}` : localTime(g.endsAt)}
                {' · '}
                {plural(g.players, 'player')}
              </span>
              {g.prize && <span className="competition-card__prize">🎁 {g.prize.text}</span>}
            </Link>
          </li>
        ))}
      </ul>

      <div className="grow" />
      <Link className="btn btn--block" to="/">
        Back to Home
      </Link>
    </main>
  );
}
