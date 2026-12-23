import { useEffect, useState } from 'react';
import Tile from '../components/Tile';

export const NEAR_MISS_MS = 1500;

const noop = () => {};

/**
 * After a timeout (multiplayer) or a give-up (solo): the correct tiles slide
 * into place in an overlay for 1.5 seconds, then it goes. Tap to close early.
 * `tiles` are display tiles in solution order. With reduced motion they just appear.
 */
export default function NearMiss({ tiles, mode = 'word', title = 'The answer was', onDone }) {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const id = setTimeout(() => setOpen(false), NEAR_MISS_MS);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!open) onDone?.();
  }, [open, onDone]);

  if (!open || tiles.length === 0) return null;

  return (
    <div className="near-miss" role="status" onClick={() => setOpen(false)}>
      <div className="near-miss__card card">
        <p className="label">{title}</p>
        <div className={`slots slots--${mode} near-miss__tiles`}>
          {tiles.map((tile, i) => (
            <span key={tile.id} className="near-miss__tile" style={{ '--i': i }}>
              <Tile tile={tile} onClick={noop} disabled />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The solution's tiles, in order, from a round's (coloured) tiles and the answer's tile ids. */
export const solutionTiles = (tiles, tileIds) => {
  const byId = new Map(tiles.map((t) => [String(t.id), t]));
  return (tileIds ?? []).map((id) => byId.get(String(id))).filter(Boolean);
};
