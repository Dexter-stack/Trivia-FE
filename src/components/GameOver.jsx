import { Link } from 'react-router';
import { fmt } from '../ui/look';

export default function GameOver({ score, maxScore, onRestart, onPickCategory = null, children = null }) {
  return (
    <>
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      <section aria-label="Game over" style={{ textAlign: 'center', paddingTop: 24 }}>
        <p className="crown" aria-hidden="true">
          {score === maxScore ? '👑' : '⭐'}
        </p>
        <h2 className="title">All rounds complete</h2>
        <p className="score-big">
          <span aria-hidden="true">★</span> {fmt(score)}
        </p>
        <p className="subtitle">out of {fmt(maxScore)} possible</p>
      </section>
      {children}
      <div className="grow" />
      <button type="button" className="btn btn--green btn--big btn--block" onClick={onRestart}>
        Play Again
      </button>
      {onPickCategory && (
        <button type="button" className="btn btn--panel btn--block" onClick={onPickCategory}>
          Pick another category
        </button>
      )}
      <Link className="btn btn--block" to="/">
        Back to Home
      </Link>
    </>
  );
}
