import { useState } from 'react';
import SharePanel from '../components/SharePanel';
import { createChallenge } from '../api/challenges';
import { challengeText } from './share';

/**
 * "Challenge a friend" after a game: makes (or fetches) the challenge link
 * for this game on the server, then offers Share and Copy. source is
 * { roomCode } or { soloGameId }. askName: a signed-out solo player, who
 * needs a name for the challenge. gameSolved: a solo game's solves, to
 * explain a lower challenge score (only solves inside the time limit count).
 */
export default function ChallengeButton({ source, askName = false, create = createChallenge, gameSolved = null }) {
  const [challenge, setChallenge] = useState(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  if (challenge) {
    const { solved } = challenge.sender;
    // A solo game has no timer: the challenge counts only the solves made in time.
    const slower = challenge.timed && challenge.source === 'solo' && gameSolved != null && gameSolved > solved;
    return (
      <>
        {slower && (
          <p className="challenge-make__note" role="note">
            {solved} of your {gameSolved} solves were inside {challenge.roundSeconds} seconds, so your challenge score is {solved}/
            {challenge.roundsTotal}.
          </p>
        )}
        <SharePanel text={challengeText(challenge)} label="Your challenge link" shareLabel="Send to friends" kind="challenge" />
      </>
    );
  }

  const make = async (event) => {
    event?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setChallenge(await create({ ...source, ...(askName ? { name: name.trim() } : {}) }));
    } catch (err) {
      setError(err?.errors?.name?.[0] ?? err?.message ?? 'Could not make the challenge.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card challenge-make" aria-label="Challenge a friend" onSubmit={make}>
      <p className="challenge-make__text">
        <span aria-hidden="true">⚔️ </span>Send these same puzzles to your friends and see who does better.
      </p>
      {askName && (
        <label className="field">
          <span>Your name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={16} autoComplete="nickname" required />
        </label>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn--pink btn--block" disabled={busy || (askName && name.trim().length < 2)}>
        {busy ? 'Making your link…' : 'Challenge a friend'}
      </button>
    </form>
  );
}
