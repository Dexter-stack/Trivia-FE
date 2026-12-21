import { useState } from 'react';
import { howTo } from '../howto/howtoStore';
import QrCode from '../components/QrCode';
import { DIFFICULTY_LABELS } from './difficulty';
import { inviteHost, inviteUrl as shareUrl } from './share';

// Rebus bits drifting in the background (decoration only).
const FLOATERS = ['🐻', 'B=W', '4', 'U', '📦', "'", '🐝', '2', '✏️', 'X=N', '🌙', '?'];

// Spread the floaters around the edges without randomness (stable between renders).
const floaterStyle = (i) => ({
  left: `${(i * 23 + 3) % 94}%`,
  top: `${26 + ((i * 37) % 64)}%`,
  fontSize: `${1.6 + ((i * 7) % 4) * 0.6}rem`,
  animationDuration: `${9 + (i % 5) * 1.7}s`,
  animationDelay: `${-i * 1.3}s`,
});

/**
 * The admin host's lobby, made for a projector or big screen: how to join
 * (site, room code, QR code), the players popping in as they join, and Start.
 */
export default function HostLobby({ room, onStart, onLeave }) {
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(null);
  const empty = room.players.length === 0;
  const inviteUrl = shareUrl(room);
  const spelled = room.code.split('').join(' ');

  const start = async () => {
    setStarting(true);
    setError(null);
    try {
      await onStart();
    } catch (err) {
      setError(err.message);
      setStarting(false);
    }
  };

  return (
    <div className="stage">
      <div className="floaters" aria-hidden="true">
        {FLOATERS.map((f, i) => (
          <span key={i} style={floaterStyle(i)}>
            {f}
          </span>
        ))}
      </div>

      <header className="join-banner" aria-label="How to join">
        <p className="join-banner__where">
          Join at <b>{inviteHost(room)}</b>
          <br />
          enter the game PIN and your name
        </p>
        <div className="join-banner__code">
          <span>Game PIN:</span>
          <strong aria-label={`Game PIN ${spelled}`}>
            {room.code.slice(0, 3)} {room.code.slice(3)}
          </strong>
        </div>
        <QrCode value={inviteUrl} label={`Scan to join room ${room.code}`} />
      </header>

      <div className="stage__head">
        <span className="pill pill--teal">You&apos;re hosting</span>
        <h1 className="stage__brand">[ REBUS PUZZLE GAME ]</h1>
        <div className="stage__start">
          <button type="button" className="btn btn--green" onClick={start} disabled={starting || empty}>
            {starting ? 'Starting…' : 'Start Game'}
          </button>
          {empty && <small>Start unlocks once a player joins.</small>}
        </div>
      </div>
      {error && (
        <p className="form-error form-error--dark" role="alert" style={{ textAlign: 'center' }}>
          {error}
        </p>
      )}

      <section className="stage__players" aria-label="Players">
        {empty ? (
          <p className="stage__waiting">No players yet. Share the PIN above.</p>
        ) : (
          <ul>
            {room.players.map((p) => (
              <li key={p.id} className={`name-tile${p.connected === false ? ' is-off' : ''}`}>
                {p.name}
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="stage__foot">
        <span className="stage__foot-links">
          <button type="button" className="link-btn" onClick={onLeave}>
            Back to home
          </button>
          <button type="button" className="link-btn" onClick={() => howTo.open()}>
            How to play
          </button>
        </span>
        <span className="stage__meta">
          {room.difficulty && `${DIFFICULTY_LABELS[room.difficulty] ?? room.difficulty} · `}
          {room.roundsTotal} {room.roundsTotal === 1 ? 'round' : 'rounds'} · {room.roundSeconds} sec each
        </span>
        <span className="stage__count" aria-label={`${room.players.length} of ${room.maxPlayers} players`}>
          <span aria-hidden="true">👤</span> {room.players.length}
        </span>
      </footer>
    </div>
  );
}
