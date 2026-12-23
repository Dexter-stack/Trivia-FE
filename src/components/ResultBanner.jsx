/** Without onNext (race rounds) the server moves everyone on, so show waitingText instead of a button. */
export default function ResultBanner({ status, solvedAnswer, points, alreadySolved, error, onNext, isLastRound, waitingText }) {
  if (status === 'correct') {
    return (
      <div className="banner banner--correct" role="status">
        <div>
          <p className="banner__title">{alreadySolved ? 'You already solved this round ✓' : `Correct! +${points}`}</p>
          {solvedAnswer && <p>{solvedAnswer}</p>}
          {!onNext && waitingText && <p className="banner__note">{waitingText}</p>}
        </div>
        {onNext && (
          <button type="button" className="btn btn--small" onClick={onNext}>
            {isLastRound ? 'See results' : 'Next round'}
            <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
    );
  }
  if (status === 'revealed') {
    return (
      <div className="banner banner--revealed" role="status">
        <div>
          <p className="banner__title">Answer shown</p>
          <p className="banner__note">No points this round.</p>
        </div>
        {onNext && (
          <button type="button" className="btn btn--small" onClick={onNext}>
            {isLastRound ? 'See results' : 'Next round'}
            <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
    );
  }
  if (status === 'wrong') {
    return (
      <div className="banner banner--wrong" role="status">
        <p className="banner__title">Not quite. Try again.</p>
      </div>
    );
  }
  if (status === 'error') {
    return (
      <div className="banner banner--error" role="alert">
        <p>Something went wrong: {error}</p>
      </div>
    );
  }
  return null;
}
