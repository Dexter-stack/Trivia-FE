import { useCallback, useEffect, useState } from 'react';
import AdminNav from './AdminNav';
import ConfirmSheet from './ConfirmSheet';
import BottomSheet from '../components/BottomSheet';
import { adminApi } from '../api/admin';
import { TYPE_LABELS } from '../competition/competitionFormat';

const TYPES = ['state', 'university', 'faculty', 'department', 'custom'];
const PARENT = { faculty: 'university', department: 'faculty' };
const SAMPLE = 'type,name,university,faculty,state\nuniversity,Example University,,,Lagos\nfaculty,Science,Example University,,\ndepartment,Physics,Example University,Science,';

/**
 * Admin: the groups competitions are played between. States are fixed (the
 * 36 states and the FCT). A faculty sits in a university, a department in a
 * faculty. Add, rename, merge a duplicate into the one to keep (after a
 * confirm), or import many from CSV (checked first, saved only without errors).
 */
export default function AdminGroupsScreen({ api = adminApi }) {
  const [query, setQuery] = useState({ type: 'university', search: '', page: 1 });
  const [search, setSearch] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [merging, setMerging] = useState(null);
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setResult(await api.groups(query));
    } catch (err) {
      setError(err.message);
    }
  }, [api, query]);

  useEffect(() => {
    load();
  }, [load]);

  const done = (message) => {
    setSaved(message);
    setAdding(false);
    setEditing(null);
    setMerging(null);
    load();
  };

  return (
    <main className="app app--admin">
      <AdminNav
        title="Groups"
        action={
          <span className="btn-row">
            <button type="button" className="btn btn--small" onClick={() => setImporting(true)}>
              Import CSV
            </button>
            <button type="button" className="btn btn--green btn--small" onClick={() => setAdding(true)}>
              + Add
            </button>
          </span>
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
      <form
        className="admin-filters"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery({ ...query, search: search.trim(), page: 1 });
        }}
      >
        <select value={query.type} onChange={(e) => setQuery({ ...query, type: e.target.value, page: 1 })} aria-label="Type">
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {TYPE_LABELS[t]}
            </option>
          ))}
        </select>
        <input type="search" placeholder="Search names" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search groups" />
      </form>

      {result && result.items.length === 0 && <p className="screen-message">No groups here yet.</p>}
      <ul className="admin-list" aria-label="Groups">
        {result?.items.map((g) => (
          <li key={g.id}>
            <div className="admin-list__link admin-group">
              <span className="admin-list__main">
                <b>{g.name}</b>
                <small>
                  {g.parent ? `${g.parent.name} · ` : ''}
                  {g.players} {g.players === 1 ? 'player' : 'players'}
                  {g.children ? ` · ${g.children} inside` : ''}
                  {g.fixed ? ' · fixed list' : ''}
                </small>
              </span>
              {!g.fixed && (
                <span className="btn-row">
                  <button type="button" className="btn btn--small" onClick={() => setEditing(g)} aria-label={`Rename ${g.name}`}>
                    Rename
                  </button>
                  <button type="button" className="btn btn--small" onClick={() => setMerging(g)} aria-label={`Merge ${g.name}`}>
                    Merge…
                  </button>
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
      {result?.lastPage > 1 && (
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

      <GroupSheet api={api} open={adding} type={query.type === 'state' ? 'university' : query.type} onClose={() => setAdding(false)} onDone={(g) => done(`Added ${g.full_name}.`)} />
      {editing && <GroupSheet api={api} open group={editing} type={editing.type} onClose={() => setEditing(null)} onDone={(g) => done(`Renamed to ${g.full_name}.`)} />}
      {merging && <MergeSheet api={api} group={merging} onClose={() => setMerging(null)} onDone={(g) => done(`Merged into ${g.full_name}.`)} />}
      <ImportSheet api={api} open={importing} onClose={() => setImporting(false)} onDone={(n) => { setImporting(false); done(`Imported ${n} ${n === 1 ? 'group' : 'groups'}.`); }} />
    </main>
  );
}

/** Groups that can hold a group of `type` (universities for a faculty, faculties for a department). */
function useParents(api, type) {
  const [parents, setParents] = useState([]);
  useEffect(() => {
    const parentType = PARENT[type];
    if (!parentType) {
      setParents([]);
      return;
    }
    api
      .groups({ type: parentType, perPage: 500 })
      .then((r) => setParents(r.items))
      .catch(() => setParents([]));
  }, [api, type]);
  return parents;
}

function GroupSheet({ api, open, group = null, type: initialType, onClose, onDone }) {
  const [type, setType] = useState(initialType);
  const [name, setName] = useState(group?.name ?? '');
  const [parentId, setParentId] = useState(group?.parent?.id ? String(group.parent.id) : '');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const parents = useParents(api, type);

  useEffect(() => {
    if (open && !group) {
      setType(initialType);
      setName('');
      setParentId('');
      setErrors({});
    }
  }, [open, group, initialType]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const fields = { name: name.trim(), ...(PARENT[type] ? { parent_id: parentId ? Number(parentId) : null } : {}) };
      onDone(group ? await api.updateGroup(group.id, fields) : await api.createGroup({ type, ...fields }));
    } catch (err) {
      setErrors(err.errors ?? { name: [err.message] });
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={group ? `Rename ${group.name}` : 'Add a group'}>
      <form className="form" onSubmit={submit}>
        {!group && (
          <label className="field">
            <span>Type</span>
            <select value={type} onChange={(e) => { setType(e.target.value); setParentId(''); }}>
              {TYPES.filter((t) => t !== 'state').map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
        )}
        {PARENT[type] && (
          <label className="field">
            <span>In which {PARENT[type]}?</span>
            <select value={parentId} onChange={(e) => setParentId(e.target.value)} required>
              <option value="">Pick one…</option>
              {parents.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
            </select>
            {errors.parent_id && <small className="form-error">{errors.parent_id[0]}</small>}
          </label>
        )}
        <label className="field">
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
          {errors.name && <small className="form-error">{errors.name[0]}</small>}
        </label>
        <button type="submit" className="btn btn--green btn--block" disabled={busy || name.trim().length < 2}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </form>
    </BottomSheet>
  );
}

function MergeSheet({ api, group, onClose, onDone }) {
  const [options, setOptions] = useState([]);
  const [into, setInto] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .groups({ type: group.type, perPage: 500 })
      .then((r) => setOptions(r.items.filter((g) => g.id !== group.id)))
      .catch((err) => setError(err.message));
  }, [api, group]);

  const target = options.find((g) => String(g.id) === into);

  return (
    <ConfirmSheet
      open
      title={`Merge ${group.name}?`}
      message={`Everything in "${group.full_name}" moves to the group you keep: its players, competitions and what's inside it. Then "${group.name}" is hidden. This can't be undone.`}
      confirmLabel={target ? `Merge into ${target.name}` : 'Merge'}
      canConfirm={Boolean(target)}
      busy={busy}
      error={error}
      onClose={onClose}
      onConfirm={async () => {
        setBusy(true);
        setError(null);
        try {
          onDone(await api.mergeGroup(group.id, into));
        } catch (err) {
          setError(err.errors?.into_id?.[0] ?? err.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="field">
        <span>Keep this group</span>
        <select value={into} onChange={(e) => setInto(e.target.value)}>
          <option value="">Pick one…</option>
          {options.map((g) => (
            <option key={g.id} value={g.id}>
              {g.full_name}
            </option>
          ))}
        </select>
      </label>
    </ConfirmSheet>
  );
}

function ImportSheet({ api, open, onClose, onDone }) {
  const [csv, setCsv] = useState('');
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setReport(null);
      setError(null);
    }
  }, [open]);

  const send = async (dryRun) => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.importGroups(csv, dryRun);
      if (!dryRun && r.saved) {
        setCsv('');
        onDone(r.created);
      } else {
        setReport(r);
      }
    } catch (err) {
      setError(err.errors?.file?.[0] ?? err.message);
    } finally {
      setBusy(false);
    }
  };

  const readFile = (file) => {
    if (!file) return;
    file.text().then((text) => {
      setCsv(text);
      setReport(null);
    });
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Import groups from CSV">
      <div className="form admin-import">
        <p className="admin-muted">
          First line: <code>type,name,university,faculty,state</code>. Faculties name their university; departments name their university and faculty. Parents must exist already or come earlier in the file. Groups that already exist are skipped.
        </p>
        <label className="field">
          <span>CSV file</span>
          <input type="file" accept=".csv,text/csv,text/plain" onChange={(e) => readFile(e.target.files?.[0])} />
        </label>
        <label className="field">
          <span>Or paste it</span>
          <textarea rows={5} value={csv} placeholder={SAMPLE} onChange={(e) => { setCsv(e.target.value); setReport(null); }} />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {report && (
          <div className="admin-import__report" role="status">
            <p>
              <b>{report.created}</b> new · <b>{report.skipped}</b> already there · <b>{report.errors.length}</b> {report.errors.length === 1 ? 'problem' : 'problems'}
            </p>
            {report.errors.length > 0 && (
              <ul className="admin-import__errors">
                {report.errors.slice(0, 20).map((e) => (
                  <li key={`${e.line}-${e.message}`}>
                    Line {e.line}: {e.message}
                  </li>
                ))}
              </ul>
            )}
            {report.errors.length > 0 && <p className="admin-muted">Nothing was saved. Fix these lines and check again.</p>}
          </div>
        )}
        <div className="btn-row">
          <button type="button" className="btn" disabled={busy || !csv.trim()} onClick={() => send(true)}>
            Check
          </button>
          <button type="button" className="btn btn--green" disabled={busy || !report || report.errors.length > 0 || report.created === 0} onClick={() => send(false)}>
            Import {report?.created ? report.created : ''}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
