/** Decorative example: 🌽 + C=H reads HORN (not a puzzle in the game). */
export default function HeroTiles() {
  return (
    <div className="hero__tiles" aria-hidden="true">
      <span className="tile tile--object tile--c0">
        <span className="tile__face">🌽</span>
      </span>
      <span className="tile tile--letter tile--rule tile--c2">
        <span className="tile__face">C=H</span>
        <span className="tile__caption">swap</span>
      </span>
      <span className="hero__eq">=</span>
      <span className="hero__answer">HORN</span>
    </div>
  );
}
