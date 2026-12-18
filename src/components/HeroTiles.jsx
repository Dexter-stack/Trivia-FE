/** Decorative example: 🐻 + B=W reads WEAR. */
export default function HeroTiles() {
  return (
    <div className="hero__tiles" aria-hidden="true">
      <span className="tile tile--object tile--c0">
        <span className="tile__face">🐻</span>
      </span>
      <span className="tile tile--letter tile--rule tile--c2">
        <span className="tile__face">B=W</span>
        <span className="tile__caption">swap</span>
      </span>
      <span className="hero__eq">=</span>
      <span className="hero__answer">WEAR</span>
    </div>
  );
}
