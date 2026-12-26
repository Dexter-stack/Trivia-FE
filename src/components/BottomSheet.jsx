import { useEffect, useId, useRef } from 'react';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A sheet that slides up from the bottom (centred on wide screens): a modal
 * dialog that keeps focus inside, closes on Escape, a tap outside or ✕, and
 * hands focus back to whatever opened it. No slide with reduced motion.
 */
export default function BottomSheet({ open, onClose, title, dark = false, children }) {
  const sheetRef = useRef(null);
  const titleId = useId();
  // The latest onClose, so a new handler each render doesn't re-run the
  // focus effect (which would pull focus back to the first field mid-typing).
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    const sheet = sheetRef.current;
    // The first field or button inside, else the close button.
    const first = sheet?.querySelector('.sheet__body')?.querySelector(FOCUSABLE) ?? sheet?.querySelector(FOCUSABLE);
    first?.focus();

    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab' || !sheet) return;
      const items = [...sheet.querySelectorAll(FOCUSABLE)];
      if (items.length === 0) return;
      const [head, tail] = [items[0], items[items.length - 1]];
      if (e.shiftKey && document.activeElement === head) {
        e.preventDefault();
        tail.focus();
      } else if (!e.shiftKey && document.activeElement === tail) {
        e.preventDefault();
        head.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="modal-backdrop sheet-backdrop" onClick={onClose}>
      <div
        ref={sheetRef}
        className={dark ? 'modal card sheet sheet--dark' : 'modal card sheet'}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet__head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="sheet__close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="sheet__body">{children}</div>
      </div>
    </div>
  );
}
