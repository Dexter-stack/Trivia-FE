import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import AdminNav from './AdminNav';
import ConfirmSheet from './ConfirmSheet';
import { adminApi } from '../api/admin';
import { REASON_LABELS, when } from './adminFormat';

/**
 * Open reports, grouped by puzzle (most reported first). Edit the puzzle,
 * then mark the reports fixed; or dismiss them; or switch the puzzle off
 * (after a confirm), which closes its reports.
 */
export default function AdminReportsScreen({ api = adminApi }) {
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [done, setDone] = useState(null);
  const [switchOff, setSwitchOff] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setGroups(await api.reports());
    } catch (err) {
      setError(err.message);
    }
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  const resolve = async (group, action) => {
    setBusy(group.puzzle.id);
    setError(null);
    try {
      const r = await api.resolveReports(group.puzzle.id, action);
      const verb = { fixed: 'marked fixed', dismissed: 'dismissed', switch_off: 'closed, and the puzzle is switched off' }[action];
      setDone(`${group.puzzle.answer}: ${r.resolved} ${r.resolved === 1 ? 'report' : 'reports'} ${verb}.`);
      setGroups((gs) => gs.filter((g) => g.puzzle.id !== group.puzzle.id));
      setSwitchOff(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="app app--admin">
      <AdminNav title="Reports" />
      {done && (
        <p className="admin-saved" role="status">
          {done}
        </p>
      )}
      {error && (
        <p className="form-error admin-error" role="alert">
          {error}
        </p>
      )}
      {!groups && !error && (
        <p className="screen-message" role="status">
          Loading…
        </p>
      )}
      {groups && groups.length === 0 && <p className="screen-message">No open reports. 🎉</p>}
      {groups && groups.length > 0 && (
        <ul className="admin-reports" aria-label="Reported puzzles">
          {groups.map((g) => (
            <li key={g.puzzle.id} className="card">
              <div className="admin-reports__head">
                <span>
                  <b>{g.puzzle.answer}</b>
                  <small>
                    {g.puzzle.category} · {g.count} {g.count === 1 ? 'report' : 'reports'} · last {when(g.last_at)}
                    {!g.puzzle.active && ' · already off'}
                  </small>
                </span>
              </div>
              <p className="admin-reasons">
                {Object.entries(g.reasons).map(([r, n]) => (
                  <span key={r} className="pill pill--dark">
                    {REASON_LABELS[r] ?? r} ×{n}
                  </span>
                ))}
              </p>
              <ul className="admin-report-notes">
                {g.reports.slice(0, 5).map((r) => (
                  <li key={r.id}>
                    <span>
                      <b>{REASON_LABELS[r.reason] ?? r.reason}</b>
                      {r.note ? `: “${r.note}”` : ''}
                    </span>
                    <small>
                      {r.by ? `${r.by.name}${r.by.is_guest ? ' (guest)' : ''}` : 'Signed-out player'} · {r.mode} · {when(r.at)}
                    </small>
                  </li>
                ))}
                {g.reports.length > 5 && <li className="admin-muted">and {g.reports.length - 5} more</li>}
              </ul>
              <div className="btn-row admin-reports__actions">
                <Link className="btn btn--small btn--blue" to={`/admin/puzzles/${g.puzzle.id}`}>
                  Edit puzzle
                </Link>
                <button type="button" className="btn btn--small btn--green" disabled={busy === g.puzzle.id} onClick={() => resolve(g, 'fixed')}>
                  Mark fixed
                </button>
                <button type="button" className="btn btn--small btn--panel" disabled={busy === g.puzzle.id} onClick={() => resolve(g, 'dismissed')}>
                  Dismiss
                </button>
                <button type="button" className="btn btn--small btn--pink" disabled={busy === g.puzzle.id} onClick={() => setSwitchOff(g)}>
                  Switch off…
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ConfirmSheet
        open={!!switchOff}
        title="Switch this puzzle off?"
        message={switchOff ? `“${switchOff.puzzle.answer}” leaves every game, and any future daily day using it picks another puzzle. Its ${switchOff.count} open ${switchOff.count === 1 ? 'report closes' : 'reports close'}. You can switch it back on in the editor.` : ''}
        confirmLabel="Switch off"
        busy={!!busy}
        onConfirm={() => resolve(switchOff, 'switch_off')}
        onClose={() => setSwitchOff(null)}
      />
    </main>
  );
}
