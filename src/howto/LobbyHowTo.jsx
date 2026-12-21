import { useState } from 'react';
import HowToPlay from './HowToPlay';
import { howTo } from './howtoStore';

/**
 * The walkthrough in the waiting lobby, playing while players wait. "Skip"
 * folds it into a "How to play" button that brings it back. It starts folded
 * for players who chose "Don't show again". It never covers Start (that stays
 * in the lobby's sticky action bar), and it goes when the lobby does, the
 * moment the host starts the game.
 */
export default function LobbyHowTo() {
  const [shown, setShown] = useState(() => !howTo.isHidden());

  if (!shown) {
    return (
      <button type="button" className="btn btn--panel btn--small lobby-howto__open" onClick={() => setShown(true)}>
        <span aria-hidden="true">❓ </span>How to play
      </button>
    );
  }
  return (
    <div className="lobby-howto">
      <div className="lobby-howto__head">
        <h2>While you wait</h2>
        <button type="button" className="link-btn" onClick={() => setShown(false)}>
          Skip
        </button>
      </div>
      <HowToPlay />
    </div>
  );
}
