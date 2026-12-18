import { parseRule } from '../game/rules';

// Server-format rule tiles: "B=W" (swap) or apostrophes (drop letters).
const SWAP_TILE = /^[A-Z]=[A-Z]$/;
const DROP_TILE = /^'+$/;

/** Describes a tile for screen readers without giving away the object's word. */
function describe(tile, parsed) {
  if (!parsed) return tile.display;
  if (parsed.type === 'swap') return `${tile.display} swap ${parsed.from} for ${parsed.to}`;
  const parts = [];
  if (parsed.front) parts.push(`drop first ${parsed.front}`);
  if (parsed.back) parts.push(`drop last ${parsed.back}`);
  return `${tile.display} ${parts.join(', ')}`;
}

function dropCaption({ front, back }) {
  const parts = [];
  if (front) parts.push(front === 1 ? 'drop 1st' : `drop first ${front}`);
  if (back) parts.push(back === 1 ? 'drop last' : `drop last ${back}`);
  return parts.join(' · ');
}

export default function Tile({ tile, onClick, labelPrefix = '', disabled = false }) {
  const parsed = parseRule(tile.rule);
  const display = String(tile.display);
  const serverRule =
    tile.type === 'letter' && (SWAP_TILE.test(display) ? 'swap' : DROP_TILE.test(display) ? 'drop' : null);

  const front = parsed?.type === 'drop' ? "'".repeat(parsed.front) : '';
  const back = parsed?.type === 'drop' ? "'".repeat(parsed.back) : '';
  const caption =
    parsed?.type === 'swap'
      ? `${parsed.from}=${parsed.to}`
      : parsed?.type === 'drop'
        ? dropCaption(parsed)
        : serverRule;

  return (
    <button
      type="button"
      className={`tile tile--${tile.type} tile--c${tile.color ?? 0}${serverRule ? ' tile--rule' : ''}`}
      onClick={() => onClick(tile.id)}
      disabled={disabled}
      aria-label={`${labelPrefix}${describe(tile, parsed)}`}
    >
      <span className="tile__face" aria-hidden="true">
        {front && <span className="tile__mark">{front}</span>}
        {display}
        {back && <span className="tile__mark">{back}</span>}
      </span>
      {caption && (
        <span className="tile__caption" aria-hidden="true">
          {caption}
        </span>
      )}
    </button>
  );
}
