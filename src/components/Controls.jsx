/** Sticky bottom bar: Check Answer, then Hint and Give up (solo only), Clear and the rebus guide. */
export default function Controls({ onCheck, onHint, onGiveUp, onClear, onGuide, canCheck, checking, hintOpen, disabled }) {
  const cols = 2 + (onHint ? 1 : 0) + (onGiveUp ? 1 : 0);
  return (
    <div className="actionbar">
      <button type="button" className="btn btn--green btn--big btn--block" onClick={onCheck} disabled={!canCheck}>
        {checking ? 'Checking…' : 'Check Answer'}
      </button>
      <div className="actionbar__row" style={{ '--cols': cols }}>
        {onHint && (
          <button type="button" className="btn btn--yellow" onClick={onHint} aria-expanded={hintOpen}>
            Hint
          </button>
        )}
        {onGiveUp && (
          <button type="button" className="btn btn--pink" onClick={onGiveUp} disabled={disabled}>
            Give up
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
