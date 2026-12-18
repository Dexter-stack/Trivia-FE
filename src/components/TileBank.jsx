import Tile from './Tile';

export default function TileBank({ tiles, placedIds, onPlace, disabled }) {
  const remaining = tiles.filter((t) => !placedIds.includes(t.id));
  return (
    <section className="bank" aria-label="Tile bank">
      <h2 className="label">Tile bank</h2>
      <div className="bank__tiles">
        {remaining.length === 0 ? (
          <p className="bank__empty">All tiles placed.</p>
        ) : (
          remaining.map((tile) => <Tile key={tile.id} tile={tile} onClick={onPlace} disabled={disabled} />)
        )}
      </div>
    </section>
  );
}
