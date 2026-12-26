import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { lazyScreen } from '../pwa/freshness';
import { howTo } from './howtoStore';

// Loaded when first opened, so the walkthrough isn't part of the first page load.
const HowToPlay = lazyScreen(() => import('./HowToPlay'));

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** The app's "How to play" modal (see howtoStore). Rendered once, in App. */
export default function HowToPlayDialog() {
  const { open, offerHide } = useSyncExternalStore(howTo.subscribe, howTo.get, howTo.get);
  if (!open) return null;
  return <Dialog offerHide={offerHide} />;
}

function Dialog({ offerHide }) {
  const dialogRef = useRef(null);
  const gotItRef = useRef(null);
  const [hide, setHide] = useState(false);

  const close = () => {
    if (offerHide && hide) howTo.setHidden(true);
    howTo.close();
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  // Focus moves into the dialog, stays there (Tab wraps), and goes back where it was on close.
  useEffect(() => {
    const before = document.activeElement;
    gotItRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const items = [...dialogRef.current.querySelectorAll(FOCUSABLE)].filter((el) => !el.disabled);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);

  return (
    <div className="modal-backdrop" onClick={close}>
      <div
        ref={dialogRef}
        className="modal card htp-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="htp-dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="htp-dialog-title">How to play</h2>
        <Suspense fallback={<p className="htp-loading">Loading…</p>}>
          <HowToPlay />
        </Suspense>
        <div className="htp-dialog__actions">
          {offerHide && (
            <label className="htp-dialog__hide">
              <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />
              Don&apos;t show again
            </label>
          )}
          <button ref={gotItRef} type="button" className="btn btn--green btn--block" onClick={close}>
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
