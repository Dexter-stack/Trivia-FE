// Hints often start with the emoji itself ("📦 is a BOX"), already shown in the left column.
const withoutLeadingSymbol = (hint, symbol) =>
  hint.startsWith(symbol) ? hint.slice(symbol.length).trimStart().replace(/^./, (c) => c.toUpperCase()) : hint;

export default function HintPanel({ tiles, onClose }) {
  return (
    <section className="hint card" aria-label="Hints">
      <div className="hint__head">
        <h2 className="label">Hint: what every tile means</h2>
        <button type="button" className="btn btn--yellow btn--small" onClick={onClose}>
          Close
        </button>
      </div>
      <ul className="hint__list">
        {tiles.map((tile) => (
          <li key={tile.id}>
            <span className="hint__symbol" aria-hidden="true">
              {tile.display}
            </span>
            <span>{withoutLeadingSymbol(tile.hint, tile.display)}</span>
          </li>
        ))}
      </ul>
      <p className="hint__note">Not every tile belongs in the answer.</p>
    </section>
  );
}
