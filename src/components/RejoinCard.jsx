import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { fetchRoomState, leaveRoom } from '../api/rooms';
import { forgetRoom, recallRoom } from '../multiplayer/lastRoom';

/**
 * "You're still in room X": shown on Home when this browser remembers a room
 * that the server says is still open (lobby or a match in progress).
 */
export default function RejoinCard({ userId }) {
  const [room, setRoom] = useState(null); // { code, phase, players }
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const code = recallRoom(userId);
    if (!code) return undefined;
    let cancelled = false;
    fetchRoomState(code)
      .then((s) => {
        if (cancelled) return;
        if (s.phase === 'finished') forgetRoom(code);
        else setRoom({ code, phase: s.phase, players: s.room.players.length, hosting: s.viewer.isHost, watching: s.viewer.isHost && !s.viewer.isPlayer });
      })
      .catch(() => {
        // Gone, or we are no longer in it: nothing to offer.
        if (!cancelled) forgetRoom(code);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!room) return null;

  // A watching host mid-match has nothing to leave: just stop showing the card.
  const hide = () => {
    forgetRoom(room.code);
    setRoom(null);
  };

  const leave = async () => {
    setBusy(true);
    try {
      await leaveRoom(room.code);
    } catch {
      // Best effort: the server also handles players who just vanish.
    }
    forgetRoom(room.code);
    setRoom(null);
  };

  const live = room.phase !== 'lobby';
  return (
    <section className="card rejoin" aria-label="Your room">
      <div className="rejoin__text">
        <span className="label">
          {room.hosting ? "You're hosting · " : ''}
          {live ? 'Match in progress' : 'Waiting in the lobby'}
        </span>
        <p className="rejoin__code">Room {room.code}</p>
        <p className="rejoin__sub">
          {room.players} {room.players === 1 ? 'player' : 'players'}
        </p>
      </div>
      <div className="rejoin__actions">
        <Link className="btn btn--green" to={`/room/${room.code}`}>
          {room.watching ? 'Open' : 'Rejoin'}
        </Link>
        {room.watching && live ? (
          <button type="button" className="link-btn link-btn--ink" onClick={hide}>
            Hide
          </button>
        ) : (
          <button type="button" className="link-btn link-btn--ink" onClick={leave} disabled={busy}>
            {live ? 'Quit match' : 'Leave room'}
          </button>
        )}
      </div>
    </section>
  );
}
