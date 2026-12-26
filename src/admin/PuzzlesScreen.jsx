import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { listPuzzles } from '../api/adminPuzzles';
import { approvePuzzle, rejectPuzzle } from '../api/admin';
import { fetchCategories } from '../api/categories';
import AdminNav from './AdminNav';
import BottomSheet from '../components/BottomSheet';
import ConfirmSheet from './ConfirmSheet';
import PuzzlePreview from './PuzzlePreview';
import { pct, secs } from './adminFormat';

const STATUS = [
  { value: '', label: 'Any status' },
  { value: 'draft', label: 'Drafts' },
  { value: 'live', label: 'Live' },
  { value: 'off', label: 'Switched off' },
  { value: 'practice', label: 'Practice' },
];
const FLAGS = [
  { value: '', label: 'Any solve rate' },
  { value: 'hard', label: 'Too hard (<20%)' },
  { value: 'easy', label: 'Too easy (>95%)' },
];

/** The calls this screen makes (tests mock the modules). */
const puzzlesApi = {
  list: (q) => listPuzzles(q),
  approve: (id) => approvePuzzle(id),
  reject: (id) => rejectPuzzle(id),
  categories: () => fetchCategories(),
};

/**
 * Admins: every puzzle with its solve rate and average time, filterable by
 * category, difficulty, status and flag. Drafts can be previewed as players
 * see them and approved or rejected. ?status= and ?category= come from the
 * overview's attention links.
 */
export default function PuzzlesScreen({ api = puzzlesApi }) {
  const [params] = useSearchParams();
  const initial = { difficulty: '', status: params.get('status') ?? '', category: params.get('category') ?? '', flag: params.get('flag') ?? '', search: '' };
  const [filters, setFilters] = useState(initial);
  const [query, setQuery] = useState(initial); // applied filters (search waits for Enter)
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [categories, setCategories] = useState([]);
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    let live = true;
    Promise.resolve()
      .then(() => api.categories())
      .then((c) => live && setCategories((c?.categories ?? []).map((x) => x.name)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [api]);

  const load = useCallback(async () => {
    setError(null);
    try {
      setResult(
        await api.list({
          difficulty: query.difficulty || undefined,
          status: query.status || undefined,
          category: query.category || undefined,
          flag: query.flag || undefined,
          search: query.search,
          page,
        }),
      );
    } catch (err) {
      setError(err.message);
    }
  }, [api, query, page]);

  useEffect(() => {
    load();
  }, [load]);

  const apply = (next) => {
    setFilters(next);
    setQuery(next);
    setPage(1);
  };
  const replace = (puzzle) => {
    setResult((r) => r && { ...r, puzzles: r.puzzles.map((p) => (p.id === puzzle.id ? { ...p, ...puzzle } : p)) });
    setPreview((p) => (p && p.id === puzzle.id ? { ...p, ...puzzle } : p));
  };
  const categoryOptions = [...new Set([...categories, ...(query.category ? [query.category] : [])])].sort();

  return (
    <main className="app app--admin">
      <AdminNav
        title="Puzzles"
        action={
          <Link className="btn btn--green btn--small" to="/admin/puzzles/new">
            + New puzzle
          </Link>
        }
      />

      <form
        className="admin-filters admin-filters--puzzles"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          apply(filters);
        }}
      >
        <select aria-label="Category" value={filters.category} onChange={(e) => apply({ ...filters, category: e.target.value })}>
          <option value="">All categories</option>
          {categoryOptions.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select aria-label="Difficulty" value={filters.difficulty} onChange={(e) => apply({ ...filters, difficulty: e.target.value })}>
          <option value="">All difficulties</option>
          <option value="beginner">Beginner</option>
          <option value="standard">Standard</option>
        </select>
        <select aria-label="Status" value={filters.status} onChange={(e) => apply({ ...filters, status: e.target.value })}>
          {STATUS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <select aria-label="Solve rate" value={filters.flag} onChange={(e) => apply({ ...filters, flag: e.target.value })}>
          {FLAGS.map((s) => (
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
            {result.total} {result.total === 1 ? 'puzzle' : 'puzzles'} · flags need 30 attempts
          </p>
          <ul className="admin-list" aria-label="Puzzles">
            {result.puzzles.map((p) => (
              <li key={p.id} className={p.active ? undefined : 'is-retired'}>
                <div className="admin-row">
                  <Link to={`/admin/puzzles/${p.id}`} className="admin-list__link">
                    <span className="admin-list__tiles" aria-hidden="true">
                      {(p.answer_tiles ?? []).map((t) => t.value).join(' ')}
                    </span>
                    <span className="admin-list__main">
                      <b>{p.answer}</b>
                      <small>
                        {p.category} · {p.mode === 'complete_sentence' ? 'Sentence' : 'Word'} · {p.difficulty}
                      </small>
                      <StatsLine stats={p.stats} />
                    </span>
                    <span className="admin-pills">
                      {!p.active && <span className="pill pill--dark">{p.is_draft ? 'rejected' : 'off'}</span>}
                      {p.active && p.is_draft && <span className="pill pill--yellow">draft</span>}
                      {p.pool === 'practice' && <span className="pill pill--dark">practice</span>}
                      {p.stats?.flag && <span className="pill pill--pink">{p.stats.flag === 'hard' ? 'too hard' : 'too easy'}</span>}
                      {p.open_reports > 0 && <span className="pill pill--pink">⚑ {p.open_reports}</span>}
                    </span>
                  </Link>
                  <button type="button" className="btn btn--small btn--panel admin-row__btn" onClick={() => setPreview(p)} aria-label={`Preview ${p.answer}`}>
                    👁
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {result.lastPage > 1 && (
            <nav className="btn-row" aria-label="Pages">
              <button type="button" className="btn btn--small" onClick={() => setPage((n) => n - 1)} disabled={page <= 1}>
                ← Previous
              </button>
              <span className="note">
                Page {result.page} of {result.lastPage}
              </span>
              <button type="button" className="btn btn--small" onClick={() => setPage((n) => n + 1)} disabled={page >= result.lastPage}>
                Next →
              </button>
            </nav>
          )}
        </>
      )}

      <PreviewSheet puzzle={preview} onClose={() => setPreview(null)} api={api} onChange={replace} />
    </main>
  );
}

function StatsLine({ stats }) {
  if (!stats || stats.attempts === 0) return <small className="admin-muted">No plays yet</small>;
  return (
    <small className="admin-statline">
      {pct(stats.solve_rate)} solved · {secs(stats.avg_ms)} avg · {stats.attempts} {stats.attempts === 1 ? 'try' : 'tries'}
    </small>
  );
}

/** The player view of a puzzle, its answer, and Approve / Reject for drafts. */
function PreviewSheet({ puzzle, onClose, api, onChange }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [confirmReject, setConfirmReject] = useState(false);

  const act = async (call) => {
    setBusy(true);
    setError(null);
    try {
      onChange(await call(puzzle.id));
      setConfirmReject(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <BottomSheet open={!!puzzle && !confirmReject} onClose={onClose} title={puzzle ? `Preview: ${puzzle.answer}` : 'Preview'}>
        {puzzle && (
          <div className="admin-preview">
            <PuzzlePreview puzzle={puzzle} />
            <p className="admin-preview__answer">
              Answer: <b>{puzzle.answer}</b>
            </p>
            {puzzle.explanation && <p className="admin-muted">{puzzle.explanation}</p>}
            <StatsLine stats={puzzle.stats} />
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="btn-row">
              <Link className="btn btn--panel" to={`/admin/puzzles/${puzzle.id}`}>
                Edit
              </Link>
              {puzzle.is_draft && puzzle.active && (
                <>
                  <button type="button" className="btn btn--pink" onClick={() => setConfirmReject(true)} disabled={busy}>
                    Reject
                  </button>
                  <button type="button" className="btn btn--green" onClick={() => act(api.approve)} disabled={busy}>
                    Approve
                  </button>
                </>
              )}
            </div>
            {puzzle.is_draft && !puzzle.active && <p className="admin-muted">Rejected: switched off and kept as a draft.</p>}
            {!puzzle.is_draft && puzzle.active && <p className="admin-muted">Live: in games now.</p>}
          </div>
        )}
      </BottomSheet>
      <ConfirmSheet
        open={!!puzzle && confirmReject}
        title="Reject this draft?"
        message={puzzle ? `“${puzzle.answer}” will be switched off and kept as a draft. Nothing is deleted.` : ''}
        confirmLabel="Reject draft"
        busy={busy}
        error={error}
        onConfirm={() => act(api.reject)}
        onClose={() => setConfirmReject(false)}
      />
    </>
  );
}
