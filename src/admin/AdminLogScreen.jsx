import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import AdminNav from './AdminNav';
import { adminApi } from '../api/admin';
import { when } from './adminFormat';

const LINK = { puzzle: (id) => `/admin/puzzles/${id}`, player: (id) => `/admin/players/${id}` };

/** Every admin change: who, what and when, newest first. */
export default function AdminLogScreen({ api = adminApi }) {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setResult(await api.log({ page }));
    } catch (err) {
      setError(err.message);
    }
  }, [api, page]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <main className="app app--admin">
      <AdminNav title="Log" />
      {error && (
        <p className="form-error admin-error" role="alert">
          {error}
        </p>
      )}
      {!result && !error && (
        <p className="screen-message" role="status">
          Loading…
        </p>
      )}
      {result && result.items.length === 0 && <p className="screen-message">No changes yet.</p>}
      {result && result.items.length > 0 && (
        <>
          <ul className="admin-log admin-log--full" aria-label="Changes">
            {result.items.map((e) => (
              <li key={e.id} className="card">
                <span className="admin-log__what">
                  <b>{e.action}</b>{' '}
                  {e.subject.id && LINK[e.subject.type] ? <Link to={LINK[e.subject.type](e.subject.id)}>{e.subject.label ?? `#${e.subject.id}`}</Link> : e.subject.label}
                </span>
                <small>
                  {e.admin.name} · {when(e.at)}
                </small>
                {e.changes && <Changes changes={e.changes} />}
              </li>
            ))}
          </ul>
          {result.lastPage > 1 && (
            <nav className="btn-row" aria-label="Pages">
              <button type="button" className="btn btn--small" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                ← Newer
              </button>
              <span className="note">
                Page {result.page} of {result.lastPage}
              </span>
              <button type="button" className="btn btn--small" disabled={page >= result.lastPage} onClick={() => setPage(page + 1)}>
                Older →
              </button>
            </nav>
          )}
        </>
      )}
    </main>
  );
}

const show = (v) => (v == null || v === '' ? '–' : typeof v === 'object' ? JSON.stringify(v) : String(v));

function Changes({ changes }) {
  return (
    <ul className="admin-changes">
      {Object.entries(changes).map(([field, value]) => (
        <li key={field}>
          <span>{field}:</span> {Array.isArray(value) && value.length === 2 ? `${show(value[0])} → ${show(value[1])}` : show(value)}
        </li>
      ))}
    </ul>
  );
}
