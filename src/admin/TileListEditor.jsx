import Tile from '../components/Tile';
import { toTile } from '../multiplayer/adapters';
import { withColors } from '../ui/look';
import { LIMITS, TILE_TYPES } from './puzzleForm';

const noop = () => {};

/**
 * Edits an ordered list of { type, value } tiles: answer tiles (the order is
 * the solution) or decoys. Shows them as players will see them.
 */
export default function TileListEditor({ label, heading = label, tiles, onChange, min = 0, max, errors = {}, errorKey, hint }) {
  const set = (i, patch) => onChange(tiles.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const move = (i, by) => {
    const next = [...tiles];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };
  const remove = (i) => onChange(tiles.filter((_, j) => j !== i));
  const add = () => onChange([...tiles, { type: tiles.at(-1)?.type ?? 'emoji', value: '' }]);
  const preview = withColors(tiles.filter((t) => t.value.trim()).map((t, i) => toTile({ id: i, ...t })));
  const listError = errors[errorKey]?.[0];

  return (
    <fieldset className="tile-editor">
      <legend>
        {heading}{' '}
        <span className="tile-editor__count">
          {tiles.length} / {max}
        </span>
      </legend>
      {hint && <p className="admin-help">{hint}</p>}
      <ol className="tile-editor__rows">
        {tiles.map((t, i) => {
          const err = errors[`${errorKey}.${i}.value`]?.[0] ?? errors[`${errorKey}.${i}.type`]?.[0];
          const n = i + 1;
          return (
            <li key={i}>
              <span className="tile-editor__n" aria-hidden="true">
                {n}
              </span>
              <select
                aria-label={`${label} ${n} type`}
                value={t.type}
                onChange={(e) => set(i, { type: e.target.value })}
              >
                {TILE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
              <input
                aria-label={`${label} ${n} value`}
                value={t.value}
                maxLength={LIMITS.tileValue}
                onChange={(e) => set(i, { value: e.target.value })}
                aria-invalid={err ? 'true' : undefined}
                placeholder={
                  t.type === 'emoji' ? '🐻' : t.type === 'letter' ? "B=W or '" : t.type === 'number' ? '4' : 'WORD'
                }
              />
              <button
                type="button"
                className="icon-btn icon-btn--small"
                aria-label={`Move ${label} ${n} up`}
                onClick={() => move(i, -1)}
                disabled={i === 0}
              >
                ↑
              </button>
              <button
                type="button"
                className="icon-btn icon-btn--small"
                aria-label={`Move ${label} ${n} down`}
                onClick={() => move(i, 1)}
                disabled={i === tiles.length - 1}
              >
                ↓
              </button>
              <button
                type="button"
                className="icon-btn icon-btn--small"
                aria-label={`Remove ${label} ${n}`}
                onClick={() => remove(i)}
                disabled={tiles.length <= min}
              >
                ✕
              </button>
              {err && <small className="form-error tile-editor__err">{err}</small>}
            </li>
          );
        })}
      </ol>
      {listError && <p className="form-error">{listError}</p>}
      <button type="button" className="btn btn--small btn--panel" onClick={add} disabled={tiles.length >= max}>
        + Add tile
      </button>
      {preview.length > 0 && (
        <div className="bank__tiles tile-editor__preview" aria-label={`${label} preview`}>
          {preview.map((tile) => (
            <Tile key={tile.id} tile={tile} onClick={noop} disabled />
          ))}
        </div>
      )}
    </fieldset>
  );
}
