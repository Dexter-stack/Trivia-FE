import BottomSheet from '../components/BottomSheet';

/**
 * "Are you sure?" before suspending a player or switching something off.
 * `children` can add a field (e.g. the reason); `canConfirm` gates the button.
 */
export default function ConfirmSheet({ open, title, message, confirmLabel, onConfirm, onClose, busy = false, error = null, canConfirm = true, children }) {
  return (
    <BottomSheet open={open} onClose={onClose} title={title}>
      <form
        className="confirm-sheet"
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm();
        }}
      >
        <p>{message}</p>
        {children}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="btn-row">
          <button type="button" className="btn btn--panel" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--pink" disabled={busy || !canConfirm}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
