import { FriendlyBadge } from './RoomSettingsInfo';
import { ROUND_CHOICES, SECONDS_CHOICES } from './roomSettings';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import Avatar from '../components/Avatar';
import Confetti from '../components/Confetti';
import AccountPrompt from '../components/AccountPrompt';
import XpCard from '../xp/XpCard';
import ChallengeButton from '../challenge/ChallengeButton';
import { createRoom } from '../api/rooms';
import { standings } from './roomReducer';
import { fmt, ordinal } from '../ui/look';

function PodiumSpot({ player, place }) {
  if (!player) return <div className={`podium__spot podium__spot--${place}`} />;
  return (
    <div className={`podium__spot podium__spot--${place}`}>
      <Avatar id={player.id} name={player.name} large />
      <span className="podium__name">{player.name}</span>
      <div className="podium__block">
        <span className="podium__place">{place}</span>
        <span className="podium__pts">{fmt(player.score)} pts</span>
      </div>
    </div>
  );
}

export default function Results({
  players,
  meId,
  winnerIds,
  roundsTotal,
  room = null, // its settings, for the friendly label and Play Again
  canHost = false,
  guestFrom = null,
  xp = null, // this player's XP entry for the whole game
  sponsored = false, // a live sponsored game: no friendly label, challenge link or Play Again
  children = null, // shown under the player's stars (a sponsored game's brand and share)
}) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const ranked = standings(players);
  const winners = winnerIds
    ? ranked.filter((p) => winnerIds.includes(p.id))
    : ranked.filter((p) => p.rank === 1 && p.score > 0);
  const me = ranked.find((p) => p.id === meId);
  const [first, second, third] = ranked;

  const headline =
    winners.length === 0
      ? 'No winner this time'
      : winners.length === 1
        ? `${winners[0].name} wins!`
        : `${winners.map((w) => w.name).join(' & ')} tie!`;

  // Play again (signed-in members): a fresh room with the same settings, you hosting.
  const playAgain = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await createRoom({
        category: room?.category ?? null,
        difficulty: room?.difficulty ?? undefined,
        // Older rooms may have counts the form no longer offers: let the server default those.
        rounds: ROUND_CHOICES.includes(roundsTotal) ? roundsTotal : undefined,
        seconds: SECONDS_CHOICES.includes(room?.roundSeconds) ? room.roundSeconds : undefined,
        name: room?.name ?? undefined,
      });
      navigate(`/room/${next.code}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <>
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      {winners.length > 0 && <Confetti delay={2.2} />}
      <section aria-label="Final results">
        <p className="crown" aria-hidden="true">
          👑
        </p>
        <h2 className="title results__headline">{headline}</h2>
        {roundsTotal && <p className="subtitle">{roundsTotal} {roundsTotal === 1 ? 'round' : 'rounds'} complete</p>}
        {room && !sponsored && <FriendlyBadge room={room} className="friendly-badge--center" />}
        <div className="podium podium--reveal">
          <PodiumSpot player={second} place={2} />
          <PodiumSpot player={first} place={1} />
          <PodiumSpot player={third} place={3} />
        </div>
      </section>

      {me && (
        <section className="card me-card" aria-label="Your result">
          <Avatar id={me.id} name={me.name} large />
          <div className="me-card__text">
            <p className="me-card__title">You finished {ordinal(me.rank)}</p>
            <p className="me-card__sub">out of {ranked.length} players</p>
          </div>
          <span className="pill pill--dark">★ {fmt(me.score)}</span>
        </section>
      )}

      {xp?.eligible && <XpCard entry={xp} scope="game" />}

      {/* Players (not a watching host): send these puzzles to friends. */}
      {children}

      {me && room?.code && !sponsored && <ChallengeButton source={{ roomCode: room.code }} />}

      {ranked.length > 3 && (
        <ol className="rest-list" aria-label="Leaderboard">
          {ranked.slice(3).map((p) => (
            <li key={p.id}>
              <span>
                {p.rank}. {p.name}
                {p.id === meId && ' (you)'}
              </span>
              <span>{fmt(p.score)}</span>
            </li>
          ))}
        </ol>
      )}

      {/* Guests only: keep this match's score by signing up (guestFrom = where to come back to). */}
      {guestFrom && (
        <AccountPrompt
          from={guestFrom}
          text="You're playing as a guest. Create an account to keep this match's score, earn stars and level up, and get on the leaderboard."
        />
      )}

      <div className="grow" />
      {error && (
        <p className="form-error form-error--dark" role="alert">
          {error}
        </p>
      )}
      {canHost && !sponsored && (
        <button type="button" className="btn btn--green btn--big btn--block" onClick={playAgain} disabled={busy}>
          {busy ? 'Creating room…' : 'Play Again'}
        </button>
      )}
      <div className="btn-row">
        <Link className="btn btn--blue" to="/leaderboard">
          Leaderboard
        </Link>
        <Link className="btn" to="/">
          Back to Home
        </Link>
      </div>
    </>
  );
}
