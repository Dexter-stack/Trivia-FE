import { useCallback, useEffect, useState } from 'react';
import AdminNav from './AdminNav';
import BottomSheet from '../components/BottomSheet';
import PuzzlePreview from './PuzzlePreview';
import { adminApi } from '../api/admin';
import { listPuzzles } from '../api/adminPuzzles';
import { day } from './adminFormat';

const dailyApi = { ...adminApi, search: (q) => listPuzzles({ status: 'live', search: q, perPage: 20 }) };

/**
 * The next 14 daily puzzles. Today is fixed (people may have played it);
 * future days can swap to another live puzzle or move up or down a day.
 */
export default function AdminDailyScreen({ api = dailyApi }) {
  const [days, setDays] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null); // date whose preview is open
  const [swapFor, setSwapFor] = useState(null); // date being swapped

  const load = useCallback(async () => {
    setError(null);
    try {
      setDays(await api.daily());
    } catch (err) {
      setError(err.message);
    }
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (call) => {
    setBusy(true);
    setError(null);
    try {
      setDays(await call());
      return true;
    } catch (err) {
      setError(err?.errors ? Object.values(err.errors).flat()[0] : err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="app app--admin">
      <AdminNav title="Daily puzzle" />
      <p className="admin-muted">The next 14 days (Nigeria time). Today is fixed; change future days with Swap or the arrows.</p>
      {error && (
        <p className="form-error admin-error" role="alert">
          {error}
        </p>
      )}
      {!days && !error && (
        <p className="screen-message" role="status">
          Loading…
        </p>
      )}
      {days && (
        <ol className="admin-days" aria-label="Upcoming daily puzzles">
          {days.map((d, i) => {
            const canUp = !d.locked && i > 1;
            const canDown = !d.locked && i < days.length - 1;
            return (
              <li key={d.date} className={`admin-day${d.locked ? ' is-locked' : ''}`}>
                <div className="admin-day__head">
                  <span className="admin-day__date">
                    <b>{d.locked ? 'Today' : day(d.date)}</b>
                    <small>#{d.number}</small>
                  </span>
                  <button type="button" className="admin-day__puzzle" onClick={() => setOpen(open === d.date ? null : d.date)} aria-expanded={open === d.date} disabled={!d.puzzle}>
                    {d.puzzle ? (
                      <>
                        <b>{d.puzzle.answer}</b>
                        <small>
                          {d.puzzle.category} · {d.puzzle.difficulty}
                          {d.puzzle.times_used > 0 ? ` · used ${d.puzzle.times_used}× before` : ' · first time'}
                          {!d.puzzle.live && ' · not live!'}
                        </small>
                      </>
                    ) : (
                      <i>No puzzle yet</i>
                    )}
                  </button>
                  {d.locked ? (
                    <span className="pill pill--dark">fixed</span>
                  ) : (
                    <span className="admin-day__actions">
                      <button type="button" className="icon-btn" aria-label={`Move ${day(d.date)} up`} disabled={busy || !canUp} onClick={() => run(() => api.moveDaily(d.date, 'up'))}>
                        ↑
                      </button>
                      <button type="button" className="icon-btn" aria-label={`Move ${day(d.date)} down`} disabled={busy || !canDown} onClick={() => run(() => api.moveDaily(d.date, 'down'))}>
                        ↓
                      </button>
                      <button type="button" className="btn btn--small btn--blue" disabled={busy} onClick={() => setSwapFor(d.date)} aria-label={`Swap ${day(d.date)}`}>
                        Swap
                      </button>
                    </span>
                  )}
                </div>
                {open === d.date && d.puzzle && (
                  <div className="admin-day__preview">
                    <PuzzlePreview puzzle={d.puzzle} />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <SwapSheet
        date={swapFor}
        api={api}
        busy={busy}
        onClose={() => setSwapFor(null)}
        onPick={async (puzzle) => {
          if (await run(() => api.swapDaily(swapFor, puzzle.id))) setSwapFor(null);
        }}
      />
    </main>
  );
}

/** Find a live puzzle for a day. */
function SwapSheet({ date, api, busy, onClose, onPick }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);
  const [error, setError] = useState(null);

  const search = async (event) => {
    event?.preventDefault();
    setError(null);
    try {
      setFound((await api.search(q)).puzzles);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (!date) return;
    setQ('');
    setFound(null);
    Promise.resolve()
      .then(() => api.search(''))
      .then((r) => setFound(r.puzzles))
      .catch((err) => setError(err.message));
  }, [date, api]);

  return (
    <BottomSheet open={!!date} onClose={onClose} title={date ? `Swap ${day(date)}` : 'Swap'}>
      <form className="admin-filters admin-filters--one" role="search" onSubmit={search}>
        <input type="search" aria-label="Search live puzzles" placeholder="Search live puzzles…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="submit" className="btn btn--blue btn--small">
          Search
        </button>
      </form>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {found && found.length === 0 && <p className="admin-muted">No live puzzles match.</p>}
      {found && (
        <ul className="admin-pick" aria-label="Live puzzles">
          {found.map((p) => (
            <li key={p.id}>
              <button type="button" disabled={busy} onClick={() => onPick(p)}>
                <b>{p.answer}</b>
                <small>
                  {p.category} · {p.difficulty}
                </small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </BottomSheet>
  );
}
