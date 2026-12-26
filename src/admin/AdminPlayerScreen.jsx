import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import AdminNav from './AdminNav';
import ConfirmSheet from './ConfirmSheet';
import { PlayerPills } from './AdminPlayersScreen';
import { adminApi } from '../api/admin';
import { useAuth } from '../auth/AuthContext';
import { MODE_LABELS, when } from './adminFormat';
import { fmt } from '../ui/look';

/**
 * One player: level, stars, coins, streak and recent games; rename, mark
 * as a test account, suspend (with a reason, after a confirm) or unsuspend.
 * No password or sign-in details are ever sent to the app.
 */
export default function AdminPlayerScreen({ api = adminApi }) {
  const { id } = useParams();
  const { user: me } = useAuth();
  const [p, setP] = useState(null);
  const [error, setError] = useState(null);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState(null);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const [suspending, setSuspending] = useState(false);
  const [reason, setReason] = useState('');
  const [sheetError, setSheetError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const player = await api.player(id);
      setP(player);
      setName(player.name);
    } catch (err) {
      setError(err.message);
    }
  }, [api, id]);

  useEffect(() => {
    load();
  }, [load]);

  const update = async (call, message) => {
    setBusy(true);
    setSaved(null);
    try {
      const player = await call();
      setP(player);
      setName(player.name);
      setSaved(message);
      return true;
    } catch (err) {
      if (err?.errors?.name) setNameError(err.errors.name[0]);
      else setError(err?.errors ? Object.values(err.errors).flat()[0] : err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!p) {
    return (
      <main className="app app--admin">
        <AdminNav title="Player" />
        {error ? (
          <p className="form-error admin-error" role="alert">
            {error}
          </p>
        ) : (
          <p className="screen-message" role="status">
            Loading…
          </p>
        )}
      </main>
    );
  }

  const self = me?.id === p.id;

  return (
    <main className="app app--admin">
      <AdminNav title={p.name} action={<Link className="link-btn" to="/admin/players">All players</Link>} />
      <section className="card admin-player" aria-label="Profile">
        <PlayerPills p={p} />
        <dl className="admin-dl">
          <dt>Email</dt>
          <dd>{p.email ?? '–'}</dd>
          <dt>Level</dt>
          <dd>{p.xp.level ? `Lv ${p.xp.level} · ${p.xp.rank_title}` : 'Guests have no level'}</dd>
          <dt>Stars</dt>
          <dd>★ {fmt(p.stars)}</dd>
          <dt>Coins</dt>
          <dd>🪙 {fmt(p.coins)}</dd>
          <dt>Streak</dt>
          <dd>
            🔥 {p.streak.current} (best {p.streak.best}, {p.streak.freezes} freezes)
          </dd>
          <dt>Joined</dt>
          <dd>
            {when(p.joined_at)}
            {p.from_guest_at ? ' · signed up from a guest' : ''}
          </dd>
          <dt>Last played</dt>
          <dd>{p.last_played ?? 'never'}</dd>
        </dl>
        {p.suspended && (
          <p className="admin-suspended" role="status">
            Suspended {when(p.suspended_at)}: {p.suspended_reason}
          </p>
        )}
      </section>

      {error && (
        <p className="form-error admin-error" role="alert">
          {error}
        </p>
      )}
      {saved && (
        <p className="admin-saved" role="status">
          {saved}
        </p>
      )}

      <section className="card form" aria-label="Manage">
        <form
          className="admin-rename"
          onSubmit={(e) => {
            e.preventDefault();
            setNameError(null);
            update(() => api.updatePlayer(p.id, { name: name.trim() }), 'Renamed.');
          }}
        >
          <label className="field">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={16} aria-invalid={!!nameError} />
          </label>
          {nameError && <p className="form-error">{nameError}</p>}
          <button type="submit" className="btn btn--blue btn--small" disabled={busy || name.trim() === p.name}>
            Rename
          </button>
        </form>
        <label className="admin-check">
          <input type="checkbox" checked={p.is_test} disabled={busy} onChange={(e) => update(() => api.updatePlayer(p.id, { is_test: e.target.checked }), e.target.checked ? 'Marked as a test account: left out of stats.' : 'No longer a test account.')} />
          Test account (left out of stats)
        </label>
        {p.suspended ? (
          <button type="button" className="btn btn--green btn--block" disabled={busy} onClick={() => update(() => api.unsuspend(p.id), 'Unsuspended: they can sign in again.')}>
            Unsuspend
          </button>
        ) : (
          <button type="button" className="btn btn--pink btn--block" disabled={busy || p.is_admin || self} onClick={() => setSuspending(true)}>
            Suspend…
          </button>
        )}
        {(p.is_admin || self) && !p.suspended && <p className="admin-muted">Admins can&apos;t be suspended.</p>}
      </section>

      <section className="card" aria-label="Recent games">
        <h2 className="label">Recent games</h2>
        {p.recent_games.length === 0 ? (
          <p className="admin-muted">No finished games yet.</p>
        ) : (
          <ul className="admin-games">
            {p.recent_games.map((g, i) => (
              <li key={`${g.mode}-${g.at}-${i}`}>
                <span className="pill pill--dark">{MODE_LABELS[g.mode] ?? g.mode}</span>
                <span>
                  {g.label}
                  <small>{when(g.at)}</small>
                </span>
                <b>{g.result}</b>
              </li>
            ))}
          </ul>
        )}
      </section>

      {p.history.length > 0 && (
        <section className="card" aria-label="Admin history">
          <h2 className="label">Admin history</h2>
          <ul className="admin-log">
            {p.history.map((h) => (
              <li key={h.id}>
                <b>{h.action.replace('player.', '').replace('_', ' ')}</b> by {h.admin.name} · {when(h.at)}
              </li>
            ))}
          </ul>
        </section>
      )}

      <ConfirmSheet
        open={suspending}
        title={`Suspend ${p.name}?`}
        message="They’ll be signed out everywhere and can’t play or sign in until you unsuspend them."
        confirmLabel="Suspend"
        busy={busy}
        error={sheetError}
        canConfirm={reason.trim().length >= 3}
        onClose={() => setSuspending(false)}
        onConfirm={async () => {
          setSheetError(null);
          setBusy(true);
          try {
            setP(await api.suspend(p.id, reason.trim()));
            setSaved('Suspended.');
            setSuspending(false);
            setReason('');
          } catch (err) {
            setSheetError(err?.errors ? Object.values(err.errors).flat()[0] : err.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="field">
          <span>Reason (for the log)</span>
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} required />
        </label>
      </ConfirmSheet>
    </main>
  );
}
