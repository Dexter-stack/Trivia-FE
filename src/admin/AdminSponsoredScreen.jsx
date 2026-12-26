import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import AdminNav from './AdminNav';
import ConfirmSheet from './ConfirmSheet';
import PrizeFields, { NO_PRIZE, prizeBody, prizeFrom } from './PrizeFields';
import { toLagosInput } from './AdminCompetitionScreen';
import { adminApi } from '../api/admin';
import { formatDuration } from '../challenge/score';
import { STATUS_LABELS } from '../competition/competitionFormat';

const EMPTY = {
  type: 'open_window',
  brand_id: '',
  title: '',
  message: '',
  rules: '',
  puzzle_source: 'category',
  category: '',
  puzzles: 10,
  seconds: 30,
  starts_at: '',
  ends_at: '',
  player_limit: '',
  visibility: 'public',
};

const fromGame = (g) => ({
  type: g.type ?? 'open_window',
  brand_id: String(g.brand?.id ?? ''),
  title: g.title,
  message: g.message ?? '',
  rules: g.rules ?? '',
  puzzle_source: g.puzzle_source,
  category: g.category ?? '',
  puzzles: g.puzzles,
  seconds: g.seconds,
  starts_at: toLagosInput(g.starts_at),
  ends_at: toLagosInput(g.ends_at),
  player_limit: g.player_limit ?? '',
  visibility: g.visibility,
});

const pickedFrom = (g) => (g?.puzzle_source === 'picked' ? (g.puzzle_list ?? []).map((p) => ({ id: p.id, answer: p.answer, category: p.category })) : []);
const first = (e) => (Array.isArray(e) ? e[0] : e);

/**
 * Admin: make or edit a sponsored game (/admin/sponsored/new or /:id).
 * Open window (play once between the start and the end) or Live (everyone
 * together in a room; the start time is optional, and an admin can start
 * it now or from the host view).
 * Before the start everything can change; once it starts only the title,
 * message and rules text (puzzles, timing, limit, visibility, brand and the
 * prize are locked). Schedule, reshuffle, duplicate, cancel (with a
 * confirm), and the brand report with its CSV.
 */
export default function AdminSponsoredScreen({ api = adminApi }) {
  const { id } = useParams();
  const isNew = id === undefined || id === 'new';
  const navigate = useNavigate();
  const [meta, setMeta] = useState(null);
  const [brands, setBrands] = useState(null);
  const [game, setGame] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [prize, setPrize] = useState(NO_PRIZE);
  const [picked, setPicked] = useState([]);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [startingNow, setStartingNow] = useState(false);
  const [reason, setReason] = useState('');

  useEffect(() => {
    api
      .sponsoredGames()
      .then((r) => setMeta(r.meta))
      .catch((err) => setError(err.message));
    api
      .brands()
      .then((r) => setBrands(r.items))
      .catch(() => setBrands([]));
  }, [api]);

  const show = (g) => {
    setGame(g);
    setForm(fromGame(g));
    setPrize(prizeFrom(g));
    setPicked(pickedFrom(g));
  };

  const load = useCallback(async () => {
    if (isNew) return;
    try {
      show(await api.sponsoredGame(id));
    } catch (err) {
      setError(err.message);
    }
  }, [api, id, isNew]);

  useEffect(() => {
    load();
  }, [load]);

  const locked = game?.locked ?? false;
  const live = form.type === 'live';
  const scheduled = game?.status === 'scheduled';
  const over = ['ended', 'cancelled'].includes(game?.status);
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const run = async (action, message) => {
    setBusy(true);
    setError(null);
    setErrors({});
    setSaved(null);
    try {
      const result = await action();
      if (result?.id && result.id !== game?.id) navigate(`/admin/sponsored/${result.id}`);
      else if (result?.id) show(result);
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
    const text = { title: form.title.trim(), message: form.message.trim() || null, rules: form.rules.trim() || null };
    const fields = locked
      ? text
      : {
          ...text,
          brand_id: Number(form.brand_id),
          type: form.type,
          puzzle_source: form.puzzle_source,
          category: form.puzzle_source === 'category' ? form.category || null : null,
          puzzles: form.puzzle_source === 'picked' ? picked.length : Number(form.puzzles),
          ...(form.puzzle_source === 'picked' ? { puzzle_ids: picked.map((p) => p.id) } : {}),
          seconds: Number(form.seconds),
          // Live: the start time is optional (empty: an admin starts it) and there's no end.
          starts_at: form.starts_at || null,
          ...(live ? {} : { ends_at: form.ends_at || null }),
          player_limit: form.player_limit === '' ? null : Number(form.player_limit),
          visibility: form.visibility,
          ...prizeBody(prize),
        };
    run(() => (isNew ? api.createSponsoredGame(fields) : api.updateSponsoredGame(game.id, fields)), isNew ? 'Saved as a draft.' : 'Saved.');
  };

  return (
    <main className="app app--admin">
      <AdminNav
        title={isNew ? 'New sponsored game' : (game?.title ?? 'Sponsored game')}
        action={
          <Link className="admin-back" to="/admin/sponsored">
            All games
          </Link>
        }
      />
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

      {game && (
        <section className="card admin-comp-status" aria-label="Status">
          <p>
            <span className={`pill pill--${game.status}`}>{STATUS_LABELS[game.status]}</span> <b>{game.code}</b> · {game.players} playing ·{' '}
            {game.visibility === 'invite' ? 'invite link only' : 'public'}
            {game.type === 'live' && ' · live game'}
          </p>
          {game.type === 'live' && scheduled && !game.started_at && (
            <p className="admin-muted">
              {game.room_players ?? 0} of {game.seats} in the lobby.{' '}
              {game.start_missed
                ? "Nobody had joined at the start time, so it's waiting for you: start it when you're ready, or set a new time."
                : game.starts_at
                  ? 'It starts by itself at its time, or start it now.'
                  : 'No start time: start it when you\'re ready.'}
            </p>
          )}
          {game.started_at && game.type === 'live' && <p className="admin-muted">Started {new Date(game.started_at).toLocaleString()}.</p>}
          {game.cancelled_reason && <p>Cancelled: {game.cancelled_reason}</p>}
          {locked && !over && <p className="admin-muted">It has started: puzzles, timing, the player limit, the brand and the prize are locked. You can still change the title, message and rules text.</p>}
          <div className="btn-row admin-comp-actions">
            {game.status === 'draft' && (
              <button type="button" className="btn btn--green btn--small" disabled={busy} onClick={() => run(() => api.scheduleSponsoredGame(game.id), 'Scheduled: players can see the countdown.')}>
                Schedule
              </button>
            )}
            {game.type === 'live' && scheduled && !game.started_at && (
              <button type="button" className="btn btn--green btn--small" disabled={busy || !game.room_players} onClick={() => setStartingNow(true)}>
                Start now
              </button>
            )}
            {game.type === 'live' && game.room_code && (game.status === 'scheduled' || game.status === 'live') && (
              <Link className="btn btn--small" to={`/room/${game.room_code}`}>
                Open host view
              </Link>
            )}
            {!locked && game.puzzle_source === 'category' && (
              <button type="button" className="btn btn--small" disabled={busy} onClick={() => run(() => api.reshuffleSponsoredGame(game.id), 'New puzzles dealt.')}>
                Reshuffle puzzles
              </button>
            )}
            <button type="button" className="btn btn--small" disabled={busy} onClick={() => run(() => api.duplicateSponsoredGame(game.id), 'Copied as a new draft.')}>
              Duplicate
            </button>
            {!over && (
              <button type="button" className="btn btn--pink btn--small" disabled={busy} onClick={() => setCancelling(true)}>
                Cancel…
              </button>
            )}
          </div>
          {game.status !== 'draft' && (
            <p className="admin-muted admin-break">
              {game.visibility === 'invite' ? 'Invite link' : "Players' page"}: <a href={game.url}>{game.url}</a>
            </p>
          )}
        </section>
      )}

      {(isNew || game) && meta && brands && (
        <form className="card form admin-comp-form" onSubmit={save} aria-label="Settings">
          <Field label="Brand" error={errors.brand_id}>
            <select value={form.brand_id} onChange={set('brand_id')} required disabled={locked}>
              <option value="">Pick a brand…</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
          {brands.length === 0 && (
            <p className="admin-muted">
              No brands yet. <Link to="/admin/brands">Add one first</Link>.
            </p>
          )}
          <Field label="Title" error={errors.title}>
            <input value={form.title} onChange={set('title')} maxLength={80} required disabled={over} />
          </Field>
          <Field label="Short message (optional)" error={errors.message}>
            <input value={form.message} onChange={set('message')} maxLength={200} disabled={over} />
          </Field>
          <Field label="Rules (optional)" error={errors.rules}>
            <textarea value={form.rules} onChange={set('rules')} maxLength={1000} rows={3} disabled={over} />
          </Field>

          <fieldset className="admin-radio" disabled={locked}>
            <legend>Type</legend>
            <label className="admin-check">
              <input type="radio" name="type" checked={!live} disabled={Boolean(game) && game.status !== 'draft'} onChange={() => setForm((f) => ({ ...f, type: 'open_window' }))} /> Open window: play once, any time
              between the start and the end
            </label>
            <label className="admin-check">
              <input type="radio" name="type" checked={live} disabled={Boolean(game) && game.status !== 'draft'} onChange={() => setForm((f) => ({ ...f, type: 'live' }))} /> Live: everyone starts together (up to{' '}
              {meta.room_max_players} players)
            </label>
            {errors.type && <small className="form-error">{first(errors.type)}</small>}
          </fieldset>

          <fieldset className="admin-radio" disabled={locked}>
            <legend>Puzzles</legend>
            <label className="admin-check">
              <input type="radio" name="source" checked={form.puzzle_source === 'category'} onChange={() => setForm((f) => ({ ...f, puzzle_source: 'category' }))} /> Random from a pack
            </label>
            <label className="admin-check">
              <input type="radio" name="source" checked={form.puzzle_source === 'picked'} onChange={() => setForm((f) => ({ ...f, puzzle_source: 'picked' }))} /> Hand-picked
            </label>
          </fieldset>

          {form.puzzle_source === 'category' ? (
            <div className="admin-comp-grid">
              <Field label="Pack" error={errors.category}>
                <select value={form.category} onChange={set('category')} disabled={locked}>
                  <option value="">All categories</option>
                  {meta.categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Rounds" error={errors.puzzles}>
                <input type="number" min={meta.puzzles_min} max={meta.puzzles_max} value={form.puzzles} onChange={set('puzzles')} disabled={locked} />
              </Field>
            </div>
          ) : (
            <PuzzlePicker api={api} value={picked} onChange={setPicked} max={meta.puzzles_max} disabled={locked} error={errors.puzzle_ids ?? errors.puzzles} />
          )}

          <div className="admin-comp-grid">
            <Field label="Seconds per round" error={errors.seconds}>
              <select value={form.seconds} onChange={set('seconds')} disabled={locked}>
                {meta.seconds.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Player limit (optional)" error={errors.player_limit}>
              <input
                type="number"
                min={1}
                max={live ? meta.room_max_players : undefined}
                value={form.player_limit}
                onChange={set('player_limit')}
                placeholder={live ? `Up to ${meta.room_max_players}` : 'No limit'}
                disabled={locked}
              />
            </Field>
          </div>
          <Field label={live ? 'Starts (Nigeria time, optional)' : 'Starts (Nigeria time)'} error={errors.starts_at}>
            <input type="datetime-local" value={form.starts_at} onChange={set('starts_at')} required={!live} disabled={locked} />
          </Field>
          {live && form.starts_at && !locked && (
            <button type="button" className="link-btn admin-clear-time" onClick={() => setForm((f) => ({ ...f, starts_at: '' }))}>
              Clear the start time
            </button>
          )}
          {!live && (
            <Field label="Ends (Nigeria time)" error={errors.ends_at}>
              <input type="datetime-local" value={form.ends_at} onChange={set('ends_at')} required disabled={locked} />
            </Field>
          )}
          <p className="admin-muted">
            {live
              ? 'Leave the start empty to start it yourself. With a time, it starts by itself then (you can still start it earlier). It ends after its last round.'
              : 'Players see these times in their own time zone.'}
          </p>

          <fieldset className="admin-radio" disabled={locked}>
            <legend>Who can play</legend>
            <label className="admin-check">
              <input type="radio" name="vis" checked={form.visibility === 'public'} onChange={() => setForm((f) => ({ ...f, visibility: 'public' }))} /> Public: on Home and the games list
            </label>
            <label className="admin-check">
              <input type="radio" name="vis" checked={form.visibility === 'invite'} onChange={() => setForm((f) => ({ ...f, visibility: 'invite' }))} /> By invite link only
            </label>
          </fieldset>

          <PrizeFields value={prize} onChange={setPrize} errors={errors} locked={locked} />

          {!over && (
            <button type="submit" className="btn btn--green btn--block" disabled={busy}>
              {busy ? 'Saving…' : isNew ? 'Save draft' : 'Save'}
            </button>
          )}
        </form>
      )}

      {game?.puzzle_list?.length > 0 && (
        <section className="card" aria-label="Puzzle list">
          <h2 className="label">Puzzles, in order</h2>
          <ol className="admin-comp-puzzles">
            {game.puzzle_list.map((p) => (
              <li key={p.number}>
                <Link to={`/admin/puzzles/${p.id}`}>{p.answer}</Link> <small>{p.category} · {p.difficulty}</small>
              </li>
            ))}
          </ol>
        </section>
      )}

      {game && game.status !== 'draft' && <Report api={api} game={game} />}

      <ConfirmSheet
        open={startingNow}
        title="Start the game now?"
        message={`${game?.room_players ?? 0} ${game?.room_players === 1 ? 'player is' : 'players are'} in the lobby. Everyone plays straight away; nobody else can join once it starts.`}
        confirmLabel="Start now"
        busy={busy}
        onClose={() => setStartingNow(false)}
        onConfirm={async () => {
          const r = await run(() => api.startSponsoredGame(game.id), 'Started: the first round is on.');
          if (r) setStartingNow(false);
        }}
      />

      <ConfirmSheet
        open={cancelling}
        title="Cancel this game?"
        message="Players can't play it any more. This can't be undone."
        confirmLabel="Cancel game"
        canConfirm={reason.trim().length >= 3}
        busy={busy}
        onClose={() => setCancelling(false)}
        onConfirm={async () => {
          const r = await run(() => api.cancelSponsoredGame(game.id, reason.trim()), 'Cancelled.');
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
      {error && <small className="form-error">{first(error)}</small>}
    </label>
  );
}

/** Hand-pick live puzzles by answer, in play order (one per round). */
function PuzzlePicker({ api, value, onChange, max, disabled, error }) {
  const [search, setSearch] = useState('');
  const [found, setFound] = useState(null);
  const [busy, setBusy] = useState(false);

  const find = async (e) => {
    e?.preventDefault();
    if (search.trim().length < 2) return;
    setBusy(true);
    try {
      setFound(await api.searchPuzzles(search.trim()));
    } catch {
      setFound([]);
    } finally {
      setBusy(false);
    }
  };
  const move = (i, by) => {
    const next = [...value];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };

  return (
    <fieldset className="admin-picker" disabled={disabled}>
      <legend>
        Hand-picked puzzles ({value.length} of up to {max}, one per round)
      </legend>
      <ol className="admin-picker__list">
        {value.map((p, i) => (
          <li key={p.id}>
            <span className="admin-list__main">
              <b>{p.answer}</b>
              <small>{p.category}</small>
            </span>
            <button type="button" className="icon-btn" aria-label={`Move ${p.answer} up`} disabled={i === 0} onClick={() => move(i, -1)}>
              ↑
            </button>
            <button type="button" className="icon-btn" aria-label={`Move ${p.answer} down`} disabled={i === value.length - 1} onClick={() => move(i, 1)}>
              ↓
            </button>
            <button type="button" className="icon-btn" aria-label={`Remove ${p.answer}`} onClick={() => onChange(value.filter((x) => x.id !== p.id))}>
              ✕
            </button>
          </li>
        ))}
      </ol>
      <div className="admin-filters admin-filters--one">
        <input type="search" placeholder="Find a live puzzle by answer" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && find(e)} aria-label="Find a puzzle" />
        <button type="button" className="btn btn--small" disabled={busy} onClick={find}>
          Find
        </button>
      </div>
      {found?.length === 0 && <p className="admin-muted">No live puzzles match.</p>}
      {found && found.length > 0 && (
        <ul className="admin-picker__found" aria-label="Matching puzzles">
          {found.map((p) => {
            const added = value.some((x) => x.id === p.id);
            return (
              <li key={p.id}>
                <span className="admin-list__main">
                  <b>{p.answer}</b>
                  <small>{p.category}</small>
                </span>
                <button type="button" className="btn btn--small" disabled={added || value.length >= max} onClick={() => onChange([...value, { id: p.id, answer: p.answer, category: p.category }])}>
                  {added ? 'Added' : 'Add'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {error && <small className="form-error">{first(error)}</small>}
    </fieldset>
  );
}

/** The brand report: reach, completion and the top 10, with the CSV. */
function Report({ api, game }) {
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let live = true;
    api
      .sponsoredReport(game.id)
      .then((r) => live && setReport(r))
      .catch((err) => live && setError(err.message));
    return () => {
      live = false;
    };
  }, [api, game.id, game.status]);

  return (
    <section className="card" aria-label="Brand report">
      <div className="section-head">
        <h2 className="label">Brand report</h2>
        <button type="button" className="btn btn--small" onClick={() => api.downloadSponsoredCsv(game.id, game.code).catch((err) => setError(err.message))}>
          Export CSV
        </button>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {report && (
        <>
          <ul className="admin-stats admin-stats--list">
            <Stat value={report.players} label="players" />
            <Stat value={report.completion_rate == null ? '–' : `${Math.round(report.completion_rate * 100)}%`} label={`finished (${report.finished})`} />
            <Stat value={report.shares} label="shares" />
            <Stat value={report.link_clicks} label="link clicks" />
            <Stat value={report.page_opens} label="page opens" />
          </ul>
          {report.top.length > 0 ? (
            <ol className="competition-top__list">
              {report.top.map((r) => (
                <li key={r.user_id}>
                  <span className="competition-top__rank">{r.rank}</span>
                  <span className="competition-top__name">{r.name}</span>
                  <span className="competition-top__pts">
                    {r.solved}/{game.puzzles} <small>{formatDuration(r.time_ms)}</small>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="admin-muted">No players yet.</p>
          )}
          <p className="admin-muted">
            {report.results_final ? 'Final results.' : 'Live numbers.'} Admins and test accounts aren&apos;t counted{report.not_counted ? ` (${report.not_counted} left out)` : ''}. The CSV has names and scores only: no emails or phone numbers.
          </p>
        </>
      )}
    </section>
  );
}

function Stat({ value, label }) {
  return (
    <li className="admin-stat">
      <span className="admin-stat__label">{label}</span>
      <b className="admin-stat__value">{value}</b>
    </li>
  );
}
