import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import AdminNav from './AdminNav';
import ConfirmSheet from './ConfirmSheet';
import PrizeFields, { NO_PRIZE, prizeBody, prizeFrom } from './PrizeFields';
import { adminApi } from '../api/admin';
import { formatDuration } from '../challenge/score';
import { lagosTime, STATUS_LABELS, TYPE_LABELS } from '../competition/competitionFormat';

/** "2027-01-10T18:00" in Nigeria time, for a datetime-local field (the server reads it as Nigeria time). */
export function toLagosInput(iso) {
  if (!iso) return '';
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Lagos',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

const EMPTY = {
  name: '',
  type: 'state',
  group_ids: [],
  categories: [],
  puzzles: 15,
  seconds: 30,
  starts_at: '',
  ends_at: '',
  top_n: 10,
  min_players: 5,
  sponsor_name: '',
};

const fromCompetition = (c) => ({
  name: c.name,
  type: c.type,
  group_ids: c.groups.map((g) => g.id),
  categories: c.categories ?? [],
  puzzles: c.puzzles,
  seconds: c.seconds,
  starts_at: toLagosInput(c.starts_at),
  ends_at: toLagosInput(c.ends_at),
  top_n: c.top_n,
  min_players: c.min_players,
  sponsor_name: c.sponsor_name ?? '',
});

/**
 * Admin: make or edit a competition (/admin/competitions/new or /:id).
 * Before the start everything can change; once live, only the name and
 * sponsor (never the prize). Schedule, reshuffle, duplicate, cancel (with a confirm), the
 * players (disqualify with a reason) and the results CSV.
 */
export default function AdminCompetitionScreen({ api = adminApi }) {
  const { id } = useParams();
  const isNew = id === undefined || id === 'new';
  const navigate = useNavigate();
  const [meta, setMeta] = useState(null);
  const [competition, setCompetition] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [prize, setPrize] = useState(NO_PRIZE);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');

  useEffect(() => {
    api
      .competitions()
      .then((r) => setMeta(r.meta))
      .catch((err) => setError(err.message));
  }, [api]);

  const load = useCallback(async () => {
    if (isNew) return;
    try {
      const c = await api.competition(id);
      setCompetition(c);
      setForm(fromCompetition(c));
      setPrize(prizeFrom(c));
    } catch (err) {
      setError(err.message);
    }
  }, [api, id, isNew]);

  useEffect(() => {
    load();
  }, [load]);

  const locked = competition?.locked ?? false;
  const over = ['ended', 'cancelled'].includes(competition?.status);
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.type === 'number' ? Number(e.target.value) : e.target.value }));

  const run = async (action, message) => {
    setBusy(true);
    setError(null);
    setErrors({});
    setSaved(null);
    try {
      const result = await action();
      if (result?.id && result.id !== competition?.id) {
        navigate(`/admin/competitions/${result.id}`);
      } else if (result?.id) {
        setCompetition(result);
        setForm(fromCompetition(result));
        setPrize(prizeFrom(result));
      }
      setSaved(message);
      return result;
    } catch (err) {
      setErrors(err.errors ?? {});
      setError(err.message);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const save = (e) => {
    e.preventDefault();
    const fields = locked
      ? { name: form.name, sponsor_name: form.sponsor_name || null }
      : { ...form, sponsor_name: form.sponsor_name || null, ...prizeBody(prize) };
    run(() => (isNew ? api.createCompetition(fields) : api.updateCompetition(competition.id, fields)), isNew ? 'Saved as a draft.' : 'Saved.');
  };

  return (
    <main className="app app--admin">
      <AdminNav title={isNew ? 'New competition' : (competition?.name ?? 'Competition')} action={<Link className="admin-back" to="/admin/competitions">All competitions</Link>} />
      {saved && (
        <p className="admin-saved" role="status">
          {saved}
        </p>
      )}
      {error && (
        <p className="form-error admin-error" role="alert">
          {error}
        </p>
      )}

      {competition && (
        <section className="card admin-comp-status" aria-label="Status">
          <p>
            <span className={`pill pill--${competition.status}`}>{STATUS_LABELS[competition.status]}</span> <b>{competition.code}</b> ·{' '}
            {competition.players} playing · {competition.entries} joined
          </p>
          {competition.winner && <p>🏆 Winner: {competition.winner.name}</p>}
          {competition.cancelled_reason && <p>Cancelled: {competition.cancelled_reason}</p>}
          {locked && !over && <p className="admin-muted">It has started: puzzles, groups, times and scoring rules are locked. You can still change the name and sponsor; the prize is locked.</p>}
          <div className="btn-row admin-comp-actions">
            {competition.status === 'draft' && (
              <button type="button" className="btn btn--green btn--small" disabled={busy} onClick={() => run(() => api.scheduleCompetition(competition.id), 'Scheduled: players can see it and join a group.')}>
                Schedule
              </button>
            )}
            {!locked && (
              <button type="button" className="btn btn--small" disabled={busy} onClick={() => run(() => api.reshuffleCompetition(competition.id), 'New puzzles dealt.')}>
                Reshuffle puzzles
              </button>
            )}
            <button type="button" className="btn btn--small" disabled={busy} onClick={() => run(() => api.duplicateCompetition(competition.id), 'Copied as a new draft.')}>
              Duplicate
            </button>
            {competition.status !== 'draft' && (
              <button type="button" className="btn btn--small" disabled={busy} onClick={() => api.downloadResults(competition.id, competition.code).catch((err) => setError(err.message))}>
                Export CSV
              </button>
            )}
            {!over && (
              <button type="button" className="btn btn--pink btn--small" disabled={busy} onClick={() => setCancelling(true)}>
                Cancel…
              </button>
            )}
          </div>
          {competition.status !== 'draft' && (
            <p className="admin-muted">
              Players&apos; page: <a href={competition.url}>{competition.url}</a>
            </p>
          )}
        </section>
      )}

      {(isNew || competition) && meta && (
        <form className="card form admin-comp-form" onSubmit={save} aria-label="Settings">
          <Field label="Name" error={errors.name}>
            <input value={form.name} onChange={set('name')} maxLength={80} required disabled={over} />
          </Field>
          <Field label="Groups compete as" error={errors.type}>
            <select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value, group_ids: [] }))} disabled={locked}>
              {meta.types.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABELS[t] ?? t}
                </option>
              ))}
            </select>
          </Field>
          <GroupPicker api={api} type={form.type} value={form.group_ids} onChange={(ids) => setForm((f) => ({ ...f, group_ids: ids }))} disabled={locked} error={errors.group_ids} />

          <fieldset className="admin-comp-cats" disabled={locked}>
            <legend>Categories (none ticked: every category)</legend>
            {meta.categories.map((cat) => (
              <label key={cat} className="admin-check">
                <input
                  type="checkbox"
                  checked={form.categories.includes(cat)}
                  onChange={(e) => setForm((f) => ({ ...f, categories: e.target.checked ? [...f.categories, cat] : f.categories.filter((x) => x !== cat) }))}
                />{' '}
                {cat}
              </label>
            ))}
          </fieldset>

          <div className="admin-comp-grid">
            <Field label="Puzzles" error={errors.puzzles}>
              <input type="number" min={meta.puzzles_min} max={meta.puzzles_max} value={form.puzzles} onChange={set('puzzles')} disabled={locked} />
            </Field>
            <Field label="Seconds each" error={errors.seconds}>
              <select value={form.seconds} onChange={(e) => setForm((f) => ({ ...f, seconds: Number(e.target.value) }))} disabled={locked}>
                {meta.seconds.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Top scorers counted" error={errors.top_n}>
              <input type="number" min={1} max={100} value={form.top_n} onChange={set('top_n')} disabled={locked} />
            </Field>
            <Field label="Minimum players" error={errors.min_players}>
              <input type="number" min={1} max={500} value={form.min_players} onChange={set('min_players')} disabled={locked} />
            </Field>
          </div>
          <Field label="Starts (Nigeria time)" error={errors.starts_at}>
            <input type="datetime-local" value={form.starts_at} onChange={set('starts_at')} required disabled={locked} />
          </Field>
          <Field label="Ends (Nigeria time)" error={errors.ends_at}>
            <input type="datetime-local" value={form.ends_at} onChange={set('ends_at')} required disabled={locked} />
          </Field>
          <PrizeFields value={prize} onChange={setPrize} errors={errors} locked={locked} />
          <Field label="Sponsor (optional)" error={errors.sponsor_name}>
            <input value={form.sponsor_name} onChange={set('sponsor_name')} maxLength={80} disabled={over} />
          </Field>
          {competition && !over && <Logo api={api} competition={competition} onChange={setCompetition} onError={setError} />}
          {!over && (
            <button type="submit" className="btn btn--green btn--block" disabled={busy}>
              {busy ? 'Saving…' : isNew ? 'Save draft' : 'Save'}
            </button>
          )}
        </form>
      )}

      {competition?.puzzle_list?.length > 0 && (
        <section className="card" aria-label="Puzzle list">
          <h2 className="label">Puzzles, in order</h2>
          <ol className="admin-comp-puzzles">
            {competition.puzzle_list.map((p) => (
              <li key={p.number}>
                <Link to={`/admin/puzzles/${p.id}`}>{p.answer}</Link> <small>{p.category} · {p.difficulty}</small>
              </li>
            ))}
          </ol>
        </section>
      )}

      {competition && competition.status !== 'draft' && <Entries api={api} competition={competition} />}

      <ConfirmSheet
        open={cancelling}
        title="Cancel this competition?"
        message="Players can't play it any more, nobody wins and there are no badges. This can't be undone."
        confirmLabel="Cancel competition"
        canConfirm={reason.trim().length >= 3}
        busy={busy}
        onClose={() => setCancelling(false)}
        onConfirm={async () => {
          const r = await run(() => api.cancelCompetition(competition.id, reason.trim()), 'Cancelled.');
          if (r) setCancelling(false);
        }}
      >
        <label className="field">
          <span>Reason (players see it)</span>
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
        </label>
      </ConfirmSheet>
    </main>
  );
}

function Field({ label, error, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {error && <small className="form-error">{Array.isArray(error) ? error[0] : error}</small>}
    </label>
  );
}

/** Tick the groups taking part, from the groups of the competition's type. */
function GroupPicker({ api, type, value, onChange, disabled, error }) {
  const [groups, setGroups] = useState([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let live = true;
    api
      .groups({ type, perPage: 500 })
      .then((r) => live && setGroups(r.items))
      .catch(() => live && setGroups([]));
    return () => {
      live = false;
    };
  }, [api, type]);

  const shown = useMemo(() => groups.filter((g) => g.full_name.toLowerCase().includes(search.toLowerCase())), [groups, search]);
  const all = shown.length > 0 && shown.every((g) => value.includes(g.id));

  return (
    <fieldset className="admin-comp-groups" disabled={disabled}>
      <legend>
        Groups taking part ({value.length} ticked)
      </legend>
      {groups.length > 8 && <input type="search" placeholder="Search groups" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search groups" />}
      {shown.length > 1 && (
        <label className="admin-check">
          <input type="checkbox" checked={all} onChange={(e) => onChange(e.target.checked ? [...new Set([...value, ...shown.map((g) => g.id)])] : value.filter((v) => !shown.some((g) => g.id === v)))} />{' '}
          <b>All shown</b>
        </label>
      )}
      <div className="admin-comp-groups__list">
        {shown.map((g) => (
          <label key={g.id} className="admin-check">
            <input type="checkbox" checked={value.includes(g.id)} onChange={(e) => onChange(e.target.checked ? [...value, g.id] : value.filter((v) => v !== g.id))} /> {g.full_name}
          </label>
        ))}
        {groups.length === 0 && (
          <p className="admin-muted">
            No groups of this type yet. <Link to="/admin/groups">Add some</Link>.
          </p>
        )}
      </div>
      {error && <small className="form-error">{Array.isArray(error) ? error[0] : error}</small>}
    </fieldset>
  );
}

function Logo({ api, competition, onChange, onError }) {
  const [busy, setBusy] = useState(false);
  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      onChange(await api.uploadLogo(competition.id, file));
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="field admin-comp-logo">
      <span>Sponsor logo (PNG, JPG or WebP, up to 2 MB; resized to 512 px)</span>
      {competition.sponsor_logo_url && <img src={competition.sponsor_logo_url} alt="Sponsor logo" width="48" height="48" />}
      <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => upload(e.target.files?.[0])} aria-label="Sponsor logo" />
      {competition.sponsor_logo_url && (
        <button type="button" className="btn btn--small" disabled={busy} onClick={() => api.removeLogo(competition.id).then(onChange).catch((err) => onError(err.message))}>
          Remove logo
        </button>
      )}
    </div>
  );
}

/** Everyone who joined, best first; disqualify (with a reason) or reinstate until results are final. */
function Entries({ api, competition }) {
  const [data, setData] = useState(null);
  const [search, setSearch] = useState('');
  const [target, setTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const final = competition.results_final || competition.status === 'cancelled';

  const load = useCallback(
    (q = '') =>
      api
        .entries(competition.id, q)
        .then(setData)
        .catch((err) => setError(err.message)),
    [api, competition.id],
  );
  useEffect(() => {
    load();
  }, [load]);

  const act = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      setData(await fn());
      setTarget(null);
      setReason('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card" aria-label="Players">
      <h2 className="label">Players</h2>
      <form
        className="admin-filters admin-filters--one"
        onSubmit={(e) => {
          e.preventDefault();
          load(search.trim());
        }}
      >
        <input type="search" placeholder="Name or id" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search players" />
        <button type="submit" className="btn btn--small">
          Search
        </button>
      </form>
      {error && !target && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {data?.rows.length === 0 && <p className="admin-muted">Nobody has joined yet.</p>}
      <ul className="admin-entries">
        {data?.rows.map((r) => (
          <li key={r.entry_id} className={r.counted ? undefined : 'is-retired'}>
            <span className="admin-list__main">
              <b>
                <Link to={`/admin/players/${r.user_id}`}>{r.name}</Link>
              </b>
              <small>
                {r.group.name} · {r.started ? `${r.points} pts · ${r.solved} solved · ${formatDuration(r.time_ms)}` : 'not started'}
                {!r.counted && r.not_counted ? ` · not counted (${r.not_counted})` : ''}
              </small>
              {r.disqualified_reason && <small>Disqualified: {r.disqualified_reason}</small>}
            </span>
            {!final &&
              (r.disqualified ? (
                <button type="button" className="btn btn--small" disabled={busy} onClick={() => act(() => api.reinstate(competition.id, r.entry_id))}>
                  Reinstate
                </button>
              ) : (
                <button type="button" className="btn btn--pink btn--small" disabled={busy} onClick={() => setTarget(r)}>
                  Disqualify…
                </button>
              ))}
          </li>
        ))}
      </ul>
      <ConfirmSheet
        open={target !== null}
        title={`Disqualify ${target?.name ?? ''}?`}
        message="Their score stops counting for their group, and they can't play on. You can reinstate them until the results are final."
        confirmLabel="Disqualify"
        canConfirm={reason.trim().length >= 3}
        busy={busy}
        error={target ? error : null}
        onClose={() => setTarget(null)}
        onConfirm={() => act(() => api.disqualify(competition.id, target.entry_id, reason.trim()))}
      >
        <label className="field">
          <span>Reason (admins only)</span>
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
        </label>
      </ConfirmSheet>
      {competition.status !== 'draft' && <p className="admin-muted">Times are in Nigeria time: {lagosTime(Date.parse(competition.starts_at))} to {lagosTime(Date.parse(competition.ends_at))}.</p>}
    </section>
  );
}
