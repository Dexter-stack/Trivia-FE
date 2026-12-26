import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import AdminNav from './AdminNav';
import { adminApi } from '../api/admin';
import { lagosTime, STATUS_LABELS } from '../competition/competitionFormat';

/** Admin: every sponsored game, newest first, with a button to make one. */
export default function AdminSponsoredGamesScreen({ api = adminApi }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api
      .sponsoredGames()
      .then((r) => setRows(r.items))
      .catch((err) => setError(err.message));
  }, [api]);

  return (
    <main className="app app--admin">
      <AdminNav
        title="Sponsored games"
        action={
          <Link className="btn btn--green btn--small" to="/admin/sponsored/new">
            + New
          </Link>
        }
      />
      <p className="admin-muted">
        Games run for a <Link to="/admin/brands">brand</Link>. Open window: everyone plays once, any time between the start and the end.
      </p>
      {error && (
        <p className="form-error admin-error" role="alert">
          {error}
        </p>
      )}
      {rows === null && !error && (
        <p className="screen-message" role="status">
          Loading…
        </p>
      )}
      {rows?.length === 0 && <p className="screen-message">No sponsored games yet.</p>}
      <ul className="admin-list" aria-label="Sponsored games">
        {rows?.map((g) => (
          <li key={g.id}>
            <Link className="admin-list__link" to={`/admin/sponsored/${g.id}`}>
              <span className="admin-list__main">
                <b>{g.title}</b>
                <small>
                  {g.brand} · {lagosTime(Date.parse(g.starts_at))} · {g.players} players{g.visibility === 'invite' ? ' · invite only' : ''}
                </small>
              </span>
              <span className={`pill pill--${g.status}`}>{STATUS_LABELS[g.status] ?? g.status}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
