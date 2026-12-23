/**
 * The round's hint from the server: what the pictures and rule tiles mean,
 * never the answer itself (the server swaps out any hint that would give it away).
 * @param {{ hint: { status: 'loading'|'ready'|'error', text: string|null, error: string|null } | null, onClose: () => void }} props
 */
export default function HintPanel({ hint, onClose }) {
  return (
    <section className="hint card" aria-label="Hint" aria-busy={hint?.status === 'loading'}>
      <div className="hint__head">
        <h2 className="label">Hint: what the tiles mean</h2>
        <button type="button" className="btn btn--yellow btn--small" onClick={onClose}>
          Close
        </button>
      </div>
      {(!hint || hint.status === 'loading') && <p className="hint__text">Getting your hint…</p>}
      {hint?.status === 'error' && (
        <p className="hint__text" role="alert">
          {hint.error} Close and open the hint to try again.
        </p>
      )}
      {hint?.status === 'ready' && <p className="hint__text">{hint.text}</p>}
      <p className="hint__note">Not every tile belongs in the answer.</p>
    </section>
  );
}
