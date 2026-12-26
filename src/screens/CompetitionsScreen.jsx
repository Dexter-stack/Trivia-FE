import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { fetchCompetitions } from '../api/competitions';
import { lagosTime, plural, STATUS_LABELS, TYPE_LABELS } from '../competition/competitionFormat';

/** /competitions: live, then upcoming, then recently ended team competitions. */
export default function CompetitionsScreen({ load = fetchCompetitions }) {
  const [state, setState] = useState({ status: 'loading', items: [], error: null });

  useEffect(() => {
    let live = true;
    load()
      .then((items) => live && setState({ status: 'ready', items, error: null }))
      .catch((err) => live && setState({ status: 'error', items: [], error: err?.message ?? 'Could not load competitions.' }));
    return () => {
      live = false;
    };
  }, [load]);

  return (
    <main className="app competitions">
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      <h1 className="title">Competitions</h1>
      <p className="subtitle">Play for your state, school or team. Everyone gets the same puzzles, once.</p>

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
          <p>No competitions right now. Check back soon!</p>
        </section>
      )}

      <ul className="competition-list">
        {state.items.map((c) => (
          <li key={c.code}>
            <Link className={`card competition-card competition-card--${c.status}`} to={`/competitions/${c.code}`}>
              <span className="competition-card__top">
                <span className={`pill pill--${c.status}`}>{STATUS_LABELS[c.status] ?? c.status}</span>
                <span className="competition-card__type">{TYPE_LABELS[c.type] ?? c.type}</span>
              </span>
              <span className="competition-card__name">{c.name}</span>
              <span className="competition-card__meta">
                {c.status === 'scheduled' ? `Starts ${lagosTime(c.startsAt)}` : c.status === 'live' ? `Ends ${lagosTime(c.endsAt)}` : lagosTime(c.endsAt)}
                {' · '}
                {plural(c.players, 'player')}
              </span>
              {c.prize && <span className="competition-card__prize">🎁 {c.prize}</span>}
              {c.winner && <span className="competition-card__winner">🏆 {c.winner.name}</span>}
              {c.myGroup && <span className="competition-card__mine">You play for {c.myGroup.name}</span>}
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
