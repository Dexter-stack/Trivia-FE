import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { createPuzzle, getPuzzle, updatePuzzle } from '../api/adminPuzzles';
import TileListEditor from './TileListEditor';
import { HINT_RULES, LIMITS, changes, emptyForm, fromPuzzle, toPayload, validate } from './puzzleForm';

/** Characters as the server counts them (an emoji is one). */
const chars = (s) => [...s].length;

function TextField({ id, label, value, onChange, max, error, counter = false, optional = false, ...rest }) {
  return (
    <div className="field admin-field">
      <label htmlFor={id}>
        <span>
          {label}
          {optional && <em> (optional)</em>}
        </span>
        {counter && (
          <small className={`admin-count${chars(value) > max ? ' is-over' : ''}`}>
            {chars(value)} / {max}
          </small>
        )}
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={counter ? undefined : max}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        {...rest}
      />
      {error && (
        <small id={`${id}-error`} className="form-error">
          {error}
        </small>
      )}
    </div>
  );
}

function Choice({ legend, name, value, options, onChange }) {
  return (
    <fieldset className="difficulty admin-choice">
      <legend>{legend}</legend>
      <div className="difficulty__options">
        {options.map((o) => (
          <label key={o.value} className={`difficulty__option${value === o.value ? ' is-on' : ''}`}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            <span className="difficulty__name">{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Create (/admin/puzzles/new) or edit (/admin/puzzles/:id) a puzzle. */
export default function PuzzleEditScreen() {
  const { id } = useParams();
  const creating = id === undefined;
  const navigate = useNavigate();
  const location = useLocation();
  const [original, setOriginal] = useState(creating ? emptyForm() : null);
  const [form, setForm] = useState(creating ? emptyForm() : null);
  const [meta, setMeta] = useState(null); // { slug, source, edited_at }
  const [loadError, setLoadError] = useState(null);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(location.state?.created ? { kind: 'ok', text: 'Puzzle created.' } : null); // { kind: ok|error, text }
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (creating) return undefined;
    let live = true;
    getPuzzle(id)
      .then((p) => {
        if (!live) return;
        setOriginal(fromPuzzle(p));
        setForm(fromPuzzle(p));
        setMeta({ slug: p.slug, source: p.source, editedAt: p.edited_at });
      })
      .catch((err) => live && setLoadError(err.message));
    return () => {
      live = false;
    };
  }, [id, creating]);

  if (loadError) {
    return (
      <main className="app app--admin">
        <div className="card form" role="alert">
          <h2>Couldn&apos;t load this puzzle</h2>
          <p className="form__lead">{loadError}</p>
          <Link className="btn btn--block" to="/admin/puzzles">
            Back to puzzles
          </Link>
        </div>
      </main>
    );
  }
  if (!form) return <p className="screen-message">Loading puzzle…</p>;

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const err = (key) => errors[key]?.[0];
  const toggleRule = (rule) =>
    set('hintRules')(
      form.hintRules.includes(rule) ? form.hintRules.filter((r) => r !== rule) : [...form.hintRules, rule],
    );

  const save = async (e) => {
    e.preventDefault();
    setMessage(null);
    const problems = validate(form);
    setErrors(problems);
    if (Object.keys(problems).length) {
      setMessage({ kind: 'error', text: 'Please fix the highlighted fields.' });
      return;
    }
    const body = creating ? toPayload(form) : changes(original, form);
    if (!creating && Object.keys(body).length === 0) {
      setMessage({ kind: 'ok', text: 'Nothing changed.' });
      return;
    }
    setBusy(true);
    try {
      const saved = creating ? await createPuzzle(body) : await updatePuzzle(id, body);
      if (creating) {
        setMessage({ kind: 'ok', text: 'Puzzle created.' });
        navigate(`/admin/puzzles/${saved.id}`, {
          replace: true,
          state: { created: true },
        });
        return;
      }
      setOriginal(fromPuzzle(saved));
      setForm(fromPuzzle(saved));
      setMeta({
        slug: saved.slug,
        source: saved.source,
        editedAt: saved.edited_at,
      });
      setMessage({ kind: 'ok', text: 'Saved.' });
    } catch (error) {
      // 422: errors keyed like "explanation" or "answer_tiles.0.value"; 409: tiles in use by a live round.
      setErrors(error.errors ?? {});
      setMessage({
        kind: 'error',
        text: error.errors ? 'Please fix the highlighted fields.' : error.message,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="app app--admin">
      <div className="home-top">
        <Link to="/admin/puzzles" className="icon-btn" aria-label="Back to puzzles">
          ←
        </Link>
        <p className="brand">[ REBUS PUZZLE GAME ]</p>
        <span className="icon-btn icon-btn--ghost" aria-hidden="true" />
      </div>
      <h1 className="title">{creating ? 'New puzzle' : `Edit ${original.answer || 'puzzle'}`}</h1>
      {meta && (
        <p className="subtitle">
          {meta.slug} · {meta.source === 'admin' ? 'added by an admin' : 'from the seed list'}
          {meta.editedAt && ` · edited ${new Date(meta.editedAt).toLocaleDateString()}`}
        </p>
      )}

      <form
        className="card form admin-form"
        onSubmit={save}
        noValidate
        aria-label={creating ? 'New puzzle' : 'Edit puzzle'}
      >
        <Choice
          legend="Mode"
          name="mode"
          value={form.mode}
          onChange={set('mode')}
          options={[
            { value: 'target_word', label: 'Target Word' },
            { value: 'complete_sentence', label: 'Complete Sentence' },
          ]}
        />
        <Choice
          legend="Difficulty"
          name="difficulty"
          value={form.difficulty}
          onChange={set('difficulty')}
          options={[
            { value: 'beginner', label: 'Beginner' },
            { value: 'standard', label: 'Standard' },
          ]}
        />
        <TextField
          id="pz-category"
          label="Category"
          value={form.category}
          onChange={set('category')}
          max={LIMITS.category}
          error={err('category')}
        />
        <TextField
          id="pz-prompt"
          label="Clue"
          optional
          value={form.prompt}
          onChange={set('prompt')}
          max={LIMITS.prompt}
          error={err('prompt')}
        />
        <TextField
          id="pz-answer"
          label="Answer"
          value={form.answer}
          onChange={set('answer')}
          max={LIMITS.answer}
          error={err('answer')}
        />

        <TileListEditor
          label="Answer tile"
          heading="Answer tiles"
          tiles={form.answerTiles}
          onChange={set('answerTiles')}
          min={1}
          max={LIMITS.answerTiles}
          errors={errors}
          errorKey="answer_tiles"
          hint="In solution order. Rules such as B=W or ' are letter tiles."
        />
        <TileListEditor
          label="Decoy"
          heading="Decoys"
          tiles={form.decoys}
          onChange={set('decoys')}
          max={LIMITS.decoys}
          errors={errors}
          errorKey="decoys"
          hint="Extra tiles that aren't part of the answer. They're shuffled in with it."
        />

        <TextField
          id="pz-explanation"
          label="Explanation"
          value={form.explanation}
          onChange={set('explanation')}
          max={LIMITS.explanation}
          counter
          error={err('explanation')}
          placeholder="🌽 is CORN. Swap the C for an H: CORN becomes HORN."
        />
        <TextField
          id="pz-funfact"
          label="Fun fact"
          optional
          value={form.funFact}
          onChange={set('funFact')}
          max={LIMITS.funFact}
          counter
          error={err('fun_fact')}
        />
        <TextField
          id="pz-hint"
          label="Hint"
          value={form.hintText}
          onChange={set('hintText')}
          max={LIMITS.hint}
          error={err('hint.text') ?? err('hint')}
        />
        <fieldset className="admin-rules">
          <legend>Rules used (shown with the hint)</legend>
          {HINT_RULES.map((r) => (
            <label key={r.value} className="admin-check">
              <input type="checkbox" checked={form.hintRules.includes(r.value)} onChange={() => toggleRule(r.value)} />
              {r.label}
            </label>
          ))}
        </fieldset>

        <label className="admin-check admin-active">
          <input type="checkbox" checked={form.active} onChange={(e) => set('active')(e.target.checked)} />
          <span>
            <b>Active</b> · used in new matches. Untick to retire it.
          </span>
        </label>

        {message && (
          <p
            className={message.kind === 'ok' ? 'admin-saved' : 'form-error'}
            role={message.kind === 'ok' ? 'status' : 'alert'}
          >
            {message.text}
          </p>
        )}
        <button type="submit" className="btn btn--green btn--big btn--block" disabled={busy}>
          {busy ? 'Saving…' : creating ? 'Create puzzle' : 'Save changes'}
        </button>
      </form>
    </main>
  );
}
