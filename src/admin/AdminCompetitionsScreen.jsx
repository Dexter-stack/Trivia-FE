import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import AdminNav from './AdminNav';
import { adminApi } from '../api/admin';
import { lagosTime, STATUS_LABELS, TYPE_LABELS } from '../competition/competitionFormat';

/** Admin: every competition, newest first, with a button to make one. */
export default function AdminCompetitionsScreen({ api = adminApi }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api
      .competitions()
      .then((r) => setRows(r.items))
      .catch((err) => setError(err.message));
  }, [api]);

  return (
    <main className="app app--admin">
      <AdminNav
        title="Competitions"
        action={
          <Link className="btn btn--green btn--small" to="/admin/competitions/new">
            + New
          </Link>
        }
      />
      <p className="admin-muted">
        <Link to="/admin/groups">Groups</Link>: states, universities, faculties, departments and teams.
      </p>
      {error && (
        <p className="form-error admin-error" role="alert">
          {error}
        </p>
      )}
      {rows === null && !error && <p className="screen-message" role="status">Loading…</p>}
      {rows?.length === 0 && <p className="screen-message">No competitions yet. Make the first one!</p>}
      <ul className="admin-list" aria-label="Competitions">
        {rows?.map((c) => (
          <li key={c.id}>
            <Link className="admin-list__link" to={`/admin/competitions/${c.id}`}>
              <span className="admin-list__main">
                <b>{c.name}</b>
                <small>
                  {TYPE_LABELS[c.type] ?? c.type} · {lagosTime(Date.parse(c.starts_at))} · {c.groups} groups · {c.entries} players
                </small>
              </span>
              <span className={`pill pill--${c.status}`}>{STATUS_LABELS[c.status] ?? c.status}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
