import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { listPuzzles } from '../api/adminPuzzles';

const STATUS = [
  { value: '', label: 'Active and retired' },
  { value: '1', label: 'Active only' },
  { value: '0', label: 'Retired only' },
  { value: 'draft', label: 'Drafts only' },
];

/** Admins: every puzzle, filterable, with links to edit or add one. */
export default function PuzzlesScreen() {
  const [filters, setFilters] = useState({
    difficulty: '',
    active: '',
    search: '',
  });
  const [query, setQuery] = useState(filters); // applied filters (search waits for Enter)
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setResult(
        await listPuzzles({
          difficulty: query.difficulty || undefined,
          active: query.active === '' || query.active === 'draft' ? undefined : query.active === '1',
          draft: query.active === 'draft' ? true : undefined,
          search: query.search,
          page,
        }),
      );
    } catch (err) {
      setError(err.message);
    }
  }, [query, page]);

  useEffect(() => {
    load();
  }, [load]);

  const apply = (next) => {
    setFilters(next);
    setQuery(next);
    setPage(1);
  };

  return (
    <main className="app app--admin">
      <div className="home-top">
        <Link to="/" className="icon-btn" aria-label="Home">
          ←
        </Link>
        <p className="brand">[ REBUS PUZZLE GAME ]</p>
        <span className="icon-btn icon-btn--ghost" aria-hidden="true" />
      </div>
      <div className="section-head">
        <h1 className="title">Puzzles</h1>
        <Link className="btn btn--green btn--small" to="/admin/puzzles/new">
          + New puzzle
        </Link>
      </div>

      <form
        className="admin-filters"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          apply(filters);
        }}
      >
        <select
          aria-label="Difficulty"
          value={filters.difficulty}
          onChange={(e) => apply({ ...filters, difficulty: e.target.value })}
        >
          <option value="">All difficulties</option>
          <option value="beginner">Beginner</option>
          <option value="standard">Standard</option>
        </select>
        <select
          aria-label="Status"
          value={filters.active}
          onChange={(e) => apply({ ...filters, active: e.target.value })}
        >
          {STATUS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <input
          type="search"
          aria-label="Search answers"
          placeholder="Search answers…"
          value={filters.search}
          onChange={(e) => setFilters({ ...filters, search: e.target.value })}
        />
        <button type="submit" className="btn btn--blue btn--small">
          Search
        </button>
      </form>

      {error ? (
        <div className="card form" role="alert">
          <h2>Couldn&apos;t load puzzles</h2>
          <p className="form__lead">{error}</p>
          <button type="button" className="btn btn--green btn--block" onClick={load}>
            Try again
          </button>
        </div>
      ) : !result ? (
        <p className="screen-message" role="status">
          Loading puzzles…
        </p>
      ) : result.puzzles.length === 0 ? (
        <p className="screen-message">No puzzles match.</p>
      ) : (
        <>
          <p className="note" style={{ textAlign: 'left' }}>
            {result.total} {result.total === 1 ? 'puzzle' : 'puzzles'}
          </p>
          <ul className="admin-list" aria-label="Puzzles">
            {result.puzzles.map((p) => (
              <li key={p.id} className={p.active ? undefined : 'is-retired'}>
                <Link to={`/admin/puzzles/${p.id}`} className="admin-list__link">
                  <span className="admin-list__tiles" aria-hidden="true">
                    {(p.answer_tiles ?? []).map((t) => t.value).join(' ')}
                  </span>
                  <span className="admin-list__main">
                    <b>{p.answer}</b>
                    <small>
                      {p.category} · {p.mode === 'complete_sentence' ? 'Sentence' : 'Word'}
                    </small>
                  </span>
                  <span className={`pill ${p.difficulty === 'beginner' ? 'pill--green' : 'pill--yellow'}`}>
                    {p.difficulty}
                  </span>
                  {!p.active && <span className="pill pill--dark">retired</span>}
                  {p.active && p.is_draft && <span className="pill pill--dark">draft</span>}
                </Link>
              </li>
            ))}
          </ul>
          {result.lastPage > 1 && (
            <nav className="btn-row" aria-label="Pages">
              <button
                type="button"
                className="btn btn--small"
                onClick={() => setPage((n) => n - 1)}
                disabled={page <= 1}
              >
                ← Previous
              </button>
              <span className="note">
                Page {result.page} of {result.lastPage}
              </span>
              <button
                type="button"
                className="btn btn--small"
                onClick={() => setPage((n) => n + 1)}
                disabled={page >= result.lastPage}
              >
                Next →
              </button>
            </nav>
          )}
        </>
      )}
    </main>
  );
}
