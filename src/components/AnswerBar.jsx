import Tile from './Tile';

/**
 * Placed tiles followed by dashed empty slots. `slots` is the expected tile
 * count when known (single player); otherwise a few open slots are shown.
 */
export default function AnswerBar({ tiles, mode, slots = null, onRemove, disabled, wrong = false }) {
  const noun = mode === 'sentence' ? 'sentence' : 'answer';
  const empty = disabled ? 0 : slots ? Math.max(0, slots - tiles.length) : Math.max(1, 3 - tiles.length);

  return (
    <section className={`card answer${wrong ? ' answer--wrong' : ''}`} aria-label="Your answer">
      <h2 className="label">
        Your {noun}
        {slots ? ` (${slots} tiles)` : ''}
      </h2>
      <div className={`slots slots--${mode}`}>
        {tiles.map((tile) => (
          <Tile key={tile.id} tile={tile} onClick={onRemove} disabled={disabled} labelPrefix="Remove " />
        ))}
        {Array.from({ length: empty }, (_, i) => (
          <span key={`slot-${i}`} className="slot" aria-hidden="true" />
        ))}
      </div>
      {!disabled && (
        <p className="answer__hint">
          {tiles.length === 0 ? 'Tap tiles below to build your answer.' : 'Tap a placed tile to remove it.'}
        </p>
      )}
    </section>
  );
}
