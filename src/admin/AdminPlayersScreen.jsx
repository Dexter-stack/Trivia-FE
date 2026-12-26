import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import AdminNav from './AdminNav';
import { adminApi } from '../api/admin';
import { fmt } from '../ui/look';

const FILTERS = [
  { value: 'all', label: 'Everyone' },
  { value: 'accounts', label: 'Accounts' },
  { value: 'guests', label: 'Guests' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'test', label: 'Test accounts' },
  { value: 'admins', label: 'Admins' },
];

/** Find players by name, email or id. */
export default function AdminPlayersScreen({ api = adminApi }) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState({ search: '', filter: 'all', page: 1 });
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setResult(await api.players(query));
    } catch (err) {
      setError(err.message);
    }
  }, [api, query]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <main className="app app--admin">
      <AdminNav title="Players" />
      <form
        className="admin-filters"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery({ ...query, search, page: 1 });
        }}
      >
        <select aria-label="Show" value={query.filter} onChange={(e) => setQuery({ ...query, filter: e.target.value, page: 1 })}>
          {FILTERS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
        <button type="submit" className="btn btn--blue btn--small">
          Search
        </button>
        <input type="search" aria-label="Search players" placeholder="Name, email or id…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </form>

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
      {result && result.items.length === 0 && <p className="screen-message">No players match.</p>}
      {result && result.items.length > 0 && (
        <>
          <p className="note" style={{ textAlign: 'left' }}>
            {fmt(result.total)} {result.total === 1 ? 'player' : 'players'}
          </p>
          <ul className="admin-list" aria-label="Players">
            {result.items.map((p) => (
              <li key={p.id} className={p.suspended ? 'is-retired' : undefined}>
                <Link to={`/admin/players/${p.id}`} className="admin-list__link">
                  <span className="admin-list__main">
                    <b>{p.name}</b>
                    <small>
                      {p.email ?? (p.is_guest ? 'Guest' : 'No email')} · #{p.id}
                    </small>
                    <small className="admin-statline">
                      {p.level ? `Lv ${p.level} · ` : ''}★ {fmt(p.stars)} · 🪙 {fmt(p.coins)} · last played {p.last_played ?? 'never'}
                    </small>
                  </span>
                  <PlayerPills p={p} />
                </Link>
              </li>
            ))}
          </ul>
          {result.lastPage > 1 && (
            <nav className="btn-row" aria-label="Pages">
              <button type="button" className="btn btn--small" disabled={query.page <= 1} onClick={() => setQuery({ ...query, page: query.page - 1 })}>
                ← Previous
              </button>
              <span className="note">
                Page {result.page} of {result.lastPage}
              </span>
              <button type="button" className="btn btn--small" disabled={query.page >= result.lastPage} onClick={() => setQuery({ ...query, page: query.page + 1 })}>
                Next →
              </button>
            </nav>
          )}
        </>
      )}
    </main>
  );
}

export function PlayerPills({ p }) {
  return (
    <span className="admin-pills">
      {p.is_admin && <span className="pill pill--yellow">admin</span>}
      {p.is_guest && <span className="pill pill--dark">guest</span>}
      {p.is_test && <span className="pill pill--dark">test</span>}
      {p.suspended && <span className="pill pill--pink">suspended</span>}
    </span>
  );
}
