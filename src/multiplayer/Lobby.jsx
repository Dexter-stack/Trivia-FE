import { useState } from 'react';
import Avatar from '../components/Avatar';
import { POINTS_PER_ROUND } from '../game/scoring';

export default function Lobby({ room, meId, online, onStart, onLeave }) {
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const isHost = room.hostId === meId;
  const empty = room.players.length === 0;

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

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/room/${room.code}`);
      setCopied(true);
    } catch {
      // Clipboard blocked: the code is on screen anyway.
    }
  };

  return (
    <>
      <p className="brand">[ REBUS PUZZLE GAME ]</p>

      <section className="card code-card" aria-label="Lobby">
        <span className="label">Join with room code</span>
        <p className="code-chars" aria-label={`Room code ${room.code.split('').join(' ')}`}>
          {room.code.split('').map((c, i) => (
            <span key={i} aria-hidden="true">
              {c}
            </span>
          ))}
        </p>
        <button type="button" className="btn btn--blue btn--small" onClick={copyInvite}>
          {copied ? 'Link copied ✓' : 'Copy invite link'}
        </button>
      </section>

      <section aria-label="Players">
        <div className="section-head" style={{ marginBottom: 10 }}>
          <h2>Players</h2>
          <span className="pill pill--yellow" aria-label={`${room.players.length} of ${room.maxPlayers} players`}>
            {room.players.length} / {room.maxPlayers}
          </span>
        </div>
        {empty && <p className="screen-message">No players yet. Share the code above.</p>}
        <ul className="player-chips">
          {room.players.map((p) => {
            const offline = online && !online.includes(p.id);
            const cls = [p.id === meId && 'is-me', offline && 'is-off'].filter(Boolean).join(' ');
            return (
              <li key={p.id} className={cls || undefined}>
                <Avatar id={p.id} name={p.name} />
                {p.name}
                {p.id === meId && ' (you)'}
                {p.id === room.hostId && (
                  <span className="host-crown" aria-label="host" title="Host">
                    👑
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="grow" />

      <div className="actionbar">
        <p className="match-info">
          {room.roundsTotal && <span>{room.roundsTotal} rounds</span>}
          {room.roundSeconds && <span>{room.roundSeconds} sec each</span>}
          <span>+{POINTS_PER_ROUND} per solve</span>
        </p>
        {error && (
          <p className="form-error form-error--dark" role="alert">
            {error}
          </p>
        )}
        {isHost && (
          <button
            type="button"
            className="btn btn--green btn--big btn--block"
            onClick={start}
            disabled={starting || empty}
          >
            {starting ? 'Starting…' : 'Start Game'}
          </button>
        )}
        <p className="note">
          {isHost
            ? empty
              ? 'Start unlocks once a player joins.'
              : "Everyone in? Start when you're ready."
            : 'Only the host can start. Waiting for the host…'}
        </p>
        <button type="button" className="link-btn" onClick={onLeave}>
          Leave room
        </button>
      </div>
    </>
  );
}
