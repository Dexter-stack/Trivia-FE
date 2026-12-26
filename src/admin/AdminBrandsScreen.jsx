import { useCallback, useEffect, useState } from 'react';
import AdminNav from './AdminNav';
import BottomSheet from '../components/BottomSheet';
import { adminApi } from '../api/admin';

const TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_BYTES = 2 * 1024 * 1024;
const HEX = /^#[0-9A-F]{6}$/i;
const first = (e) => (Array.isArray(e) ? e[0] : e);

/** A quick check before uploading (the server checks the real file again and re-encodes it). */
export function logoProblem(file) {
  if (!file) return null;
  if (!TYPES.includes(file.type)) return 'Use a PNG, JPG or WebP image (no SVG).';
  if (file.size > MAX_BYTES) return 'The logo can be at most 2 MB.';
  return null;
}

/** Admin: the brands sponsored games are run for. The contact stays in the admin area. */
export default function AdminBrandsScreen({ api = adminApi }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null); // brand | 'new' | null

  const load = useCallback(
    () =>
      api
        .brands()
        .then((r) => setRows(r.items))
        .catch((err) => setError(err.message)),
    [api],
  );
  useEffect(() => {
    load();
  }, [load]);

  return (
    <main className="app app--admin">
      <AdminNav
        title="Brands"
        action={
          <button type="button" className="btn btn--green btn--small" onClick={() => setEditing('new')}>
            + New brand
          </button>
        }
      />
      {error && (
        <p className="form-error admin-error" role="alert">
          {error}
        </p>
      )}
      {rows === null && !error && (
        <p className="screen-message" role="status">
          Loading…
        </p>
      )}
      {rows?.length === 0 && <p className="screen-message">No brands yet. Add the first one!</p>}
      <ul className="admin-list" aria-label="Brands">
        {rows?.map((b) => (
          <li key={b.id}>
            <button type="button" className="admin-list__link admin-brand-row" onClick={() => setEditing(b)} style={b.colour ? { '--brand': b.colour } : undefined}>
              {b.logo_url ? <img className="admin-brand-row__logo" src={b.logo_url} alt="" height="32" /> : <span className="admin-brand-row__logo admin-brand-row__logo--none" aria-hidden="true" />}
              <span className="admin-list__main">
                <b>{b.name}</b>
                <small>
                  {b.games} {b.games === 1 ? 'game' : 'games'}
                  {b.website ? ` · ${b.website.replace(/^https:\/\//, '')}` : ''}
                </small>
              </span>
              {b.colour && <span className="admin-brand-row__swatch" aria-label={`Colour ${b.colour}`} />}
            </button>
          </li>
        ))}
      </ul>
      <BrandSheet
        api={api}
        brand={editing === 'new' ? null : editing}
        open={editing !== null}
        onClose={() => setEditing(null)}
        onDone={() => {
          setEditing(null);
          load();
        }}
      />
    </main>
  );
}

function BrandSheet({ api, brand, open, onClose, onDone }) {
  const [form, setForm] = useState({ name: '', colour: '', website: '', contact: '' });
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [current, setCurrent] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({ name: brand?.name ?? '', colour: brand?.colour ?? '', website: brand?.website ?? '', contact: brand?.contact ?? '' });
    setCurrent(brand?.logo_url ?? null);
    setFile(null);
    setErrors({});
  }, [open, brand]);

  // A preview of the picked file, before it's uploaded.
  useEffect(() => {
    if (!file) {
      setPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const pick = (picked) => {
    const problem = logoProblem(picked);
    setErrors((e) => ({ ...e, logo: problem }));
    setFile(problem ? null : picked);
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const fields = {
        name: form.name.trim(),
        colour: form.colour ? form.colour.toUpperCase() : null,
        website: form.website.trim() || null,
        contact: form.contact.trim() || null,
      };
      const saved = brand ? await api.updateBrand(brand.id, fields) : await api.createBrand(fields);
      if (file) await api.uploadBrandLogo(saved.id, file);
      onDone();
    } catch (err) {
      setErrors(err.errors ?? { name: [err.message] });
    } finally {
      setBusy(false);
    }
  };

  const removeLogo = async () => {
    setBusy(true);
    try {
      await api.removeBrandLogo(brand.id);
      setCurrent(null);
    } catch (err) {
      setErrors({ logo: [err.message] });
    } finally {
      setBusy(false);
    }
  };

  const shown = preview ?? current;

  return (
    <BottomSheet open={open} onClose={onClose} title={brand ? `Edit ${brand.name}` : 'New brand'}>
      <form className="form" onSubmit={submit} aria-label="Brand">
        <label className="field">
          <span>Name</span>
          <input value={form.name} onChange={set('name')} maxLength={80} required />
          {errors.name && <small className="form-error">{first(errors.name)}</small>}
        </label>
        <div className="admin-brand-colour">
          <label className="field">
            <span>Brand colour</span>
            <input value={form.colour} onChange={set('colour')} placeholder="#1A2B3C" maxLength={7} pattern="#[0-9A-Fa-f]{6}" />
          </label>
          <input
            type="color"
            aria-label="Pick the brand colour"
            value={HEX.test(form.colour) ? form.colour : '#5B4BDB'}
            onChange={(e) => setForm((f) => ({ ...f, colour: e.target.value.toUpperCase() }))}
          />
        </div>
        {errors.colour && <small className="form-error">{first(errors.colour)}</small>}
        <label className="field">
          <span>Website (https://…)</span>
          <input type="url" value={form.website} onChange={set('website')} maxLength={300} placeholder="https://" />
          {errors.website && <small className="form-error">{first(errors.website)}</small>}
        </label>
        <label className="field">
          <span>Contact (admins only, never shown to players)</span>
          <input value={form.contact} onChange={set('contact')} maxLength={300} />
        </label>
        <div className="field admin-brand-logo">
          <span>Logo (PNG, JPG or WebP, up to 2 MB; resized to 512 px)</span>
          <div className="admin-brand-logo__preview" style={HEX.test(form.colour) ? { '--brand': form.colour } : undefined}>
            {shown ? <img src={shown} alt="Logo preview" /> : <span className="admin-muted">No logo</span>}
            {preview && <small>Preview: uploads when you save</small>}
          </div>
          <input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Logo file" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
          {errors.logo && <small className="form-error">{first(errors.logo)}</small>}
          {brand && current && !preview && (
            <button type="button" className="btn btn--small" disabled={busy} onClick={removeLogo}>
              Remove logo
            </button>
          )}
        </div>
        <button type="submit" className="btn btn--green btn--block" disabled={busy}>
          {busy ? 'Saving…' : 'Save brand'}
        </button>
      </form>
    </BottomSheet>
  );
}
