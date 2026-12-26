import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import AdminNav from './AdminNav';
import { adminApi } from '../api/admin';
import { MODE_LABELS, pct, when } from './adminFormat';
import { fmt } from '../ui/look';

const RANGES = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
];

/**
 * The admin overview: what needs attention first, then players, games,
 * return rates, the daily puzzle, shares and guest sign-ups for the chosen
 * range (Lagos days). Admins and test accounts are left out by the server.
 */
export default function AdminOverviewScreen({ api = adminApi }) {
  const [range, setRange] = useState('7d');
  const [state, setState] = useState({ status: 'loading', data: null, error: null });

  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading', error: null }));
    try {
      setState({ status: 'ready', data: await api.overview(range), error: null });
    } catch (err) {
      setState({ status: 'error', data: null, error: err.message });
    }
  }, [api, range]);

  useEffect(() => {
    load();
  }, [load]);

  const o = state.data;

  return (
    <main className="app app--admin">
      <AdminNav title="Overview" />

      <div className="segmented" role="radiogroup" aria-label="Range">
        {RANGES.map((r) => (
          <button key={r.value} type="button" role="radio" aria-checked={range === r.value} className={range === r.value ? 'is-on' : undefined} onClick={() => setRange(r.value)}>
            {r.label}
          </button>
        ))}
      </div>

      {state.status === 'error' && (
        <div className="card form" role="alert">
          <h2>Couldn&apos;t load the overview</h2>
          <p className="form__lead">{state.error}</p>
          <button type="button" className="btn btn--green btn--block" onClick={load}>
            Try again
          </button>
        </div>
      )}
      {!o && state.status === 'loading' && (
        <p className="screen-message" role="status">
          Loading…
        </p>
      )}

      {o && (
        <>
          <section className="card admin-attention" aria-label="Needs attention">
            <h2 className="label">Needs attention</h2>
            {o.attention.length === 0 ? (
              <p className="admin-muted">Nothing right now. 🎉</p>
            ) : (
              <ul>
                {o.attention.map((a) => (
                  <li key={`${a.key}-${a.label}`}>
                    <Link to={a.link}>{a.label}</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="admin-stats" aria-label="Numbers">
            <Stat label="New players" value={o.players.new} sub={`${fmt(o.players.new_accounts)} accounts · ${fmt(o.players.new_guests)} guests`} />
            <Stat label="Active players" value={o.players.active} sub="played at least once" />
            <Stat label="Day-1 return" value={pct(o.return.day1.rate)} sub={rateSub(o.return.day1, 'next day')} />
            <Stat label="Day-7 return" value={pct(o.return.day7.rate)} sub={rateSub(o.return.day7, 'a week later')} />
            <Stat label="Daily completion" value={pct(o.daily.completion_rate)} sub={`${fmt(o.daily.finished)} of ${fmt(o.daily.started)} finished · ${fmt(o.daily.solved)} solved`} />
            <Stat label="Shares" value={o.shares.total} sub={`daily ${fmt(o.shares.by_kind.daily)} · challenge ${fmt(o.shares.by_kind.challenge)} · room ${fmt(o.shares.by_kind.room)} · ${fmt(o.shares.challenge_links)} challenge links made`} />
            <Stat label="Guest sign-ups" value={o.guest_signups} sub="guests who made an account" />
          </div>

          <section className="card" aria-label="Games finished">
            <h2 className="label">Games finished · {fmt(o.games.total)}</h2>
            <ul className="admin-bars">
              {Object.keys(MODE_LABELS).map((m) => (
                <li key={m}>
                  <span>{MODE_LABELS[m]}</span>
                  <span className="admin-bars__bar" style={{ '--w': `${o.games.total ? ((o.games[m] ?? 0) / o.games.total) * 100 : 0}%` }} aria-hidden="true" />
                  <b>{fmt(o.games[m] ?? 0)}</b>
                </li>
              ))}
            </ul>
            <p className="admin-muted">Offline practice isn&apos;t counted: it never reaches the server.</p>
          </section>

          <p className="admin-muted admin-foot">
            {o.from === o.to ? o.to : `${o.from} to ${o.to}`} (Nigeria time) · updated {when(o.generated_at)} · admins and test accounts left out
          </p>
        </>
      )}
    </main>
  );
}

function rateSub(r, when) {
  if (!r.cohort) return 'no new players to measure yet';
  return `${fmt(r.returned)} of ${fmt(r.cohort)} came back ${when}`;
}

function Stat({ label, value, sub }) {
  return (
    <div className="admin-stat">
      <span className="admin-stat__label">{label}</span>
      <b className="admin-stat__value">{typeof value === 'number' ? fmt(value) : value}</b>
      {sub && <small>{sub}</small>}
    </div>
  );
}
