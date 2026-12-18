/** Sticky bottom bar: Check Answer, then Hint (solo only), Clear and the rebus guide. */
export default function Controls({ onCheck, onHint, onClear, onGuide, canCheck, checking, hintOpen, disabled }) {
  return (
    <div className="actionbar">
      <button type="button" className="btn btn--green btn--big btn--block" onClick={onCheck} disabled={!canCheck}>
        {checking ? 'Checking…' : 'Check Answer'}
      </button>
      <div className="actionbar__row" style={{ '--cols': onHint ? 3 : 2 }}>
        {onHint && (
          <button type="button" className="btn btn--yellow" onClick={onHint} aria-expanded={hintOpen}>
            Hint
          </button>
        )}
        <button type="button" className="btn" onClick={onClear} disabled={disabled}>
          Clear
        </button>
        <button type="button" className="btn btn--blue" onClick={onGuide} aria-label="How to Read Rebus Clues">
          How to Read
        </button>
      </div>
    </div>
  );
}
