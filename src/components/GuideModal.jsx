import { useEffect, useRef } from 'react';

export default function GuideModal({ open, onClose }) {
  const closeRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    closeRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="guide-title">How to Read Rebus Clues</h2>
        <ul className="guide">
          <li>
            <strong>Read left to right.</strong> Say each tile out loud and join them up.
          </li>
          <li>
            <strong>Emoji = its everyday name.</strong> 📦 is BOX, 🌽 is CORN.
          </li>
          <li>
            <strong>Letter swap.</strong> A caption like <code>X=N</code> means replace X with N. 📦 with X=N
            becomes BON.
          </li>
          <li>
            <strong>Apostrophe before</strong> drops the first letter: <code>&apos;👂</code> gives AR. Two
            before drop the first two letters.
          </li>
          <li>
            <strong>Apostrophe after</strong> drops the last letter: <code>🐻&apos;</code> gives BEA. Two
            after drop the last two: <code>🕸️&apos;&apos;</code> gives W.
          </li>
          <li>
            <strong>Letters, numbers and words</strong> are read exactly as shown.
          </li>
          <li>
            <strong>Target Word</strong> rounds join everything into one word. <strong>Complete Sentence</strong>{' '}
            rounds use each tile as one word of the sentence.
          </li>
          <li>Some tiles are decoys. Use Hint if you are stuck.</li>
        </ul>
        <button ref={closeRef} type="button" className="btn btn--green btn--block" onClick={onClose}>
          Got it
        </button>
      </div>
    </div>
  );
}
