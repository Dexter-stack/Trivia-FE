import Tile from './Tile';

/** eliminatedIds: decoys removed by a lifeline, shown greyed out and not clickable. */
export default function TileBank({ tiles, placedIds, onPlace, disabled, eliminatedIds = [] }) {
  const remaining = tiles.filter((t) => !placedIds.includes(t.id));
  return (
    <section className="bank" aria-label="Tile bank">
      <h2 className="label">Tile bank</h2>
      <div className="bank__tiles">
        {remaining.length === 0 ? (
          <p className="bank__empty">All tiles placed.</p>
        ) : (
          remaining.map((tile) =>
            eliminatedIds.includes(tile.id) ? (
              <span key={tile.id} className="bank__gone" title="Not in the answer">
                <Tile tile={tile} onClick={onPlace} disabled />
                <span className="sr-only"> (removed: not in the answer)</span>
              </span>
            ) : (
              <Tile key={tile.id} tile={tile} onClick={onPlace} disabled={disabled} />
            ),
          )
        )}
      </div>
    </section>
  );
}
