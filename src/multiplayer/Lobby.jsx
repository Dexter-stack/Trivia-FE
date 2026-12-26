import { useState } from 'react';
import Avatar from '../components/Avatar';
import QrCode from '../components/QrCode';
import { inviteUrl } from './share';
import { POINTS_PER_ROUND } from '../game/scoring';
import LobbyHowTo from '../howto/LobbyHowTo';
import RoomSettingsInfo from './RoomSettingsInfo';
import { trackShare } from '../api/reports';

function HostNotice({ notice, meId }) {
  if (!notice) return null;
  const why = notice.reason === 'disconnected' ? 'The host dropped out' : 'The host left';
  return (
    <p className="host-notice" role="status">
      {notice.hostId === meId ? `${why}: you're the host now.` : `${why}: ${notice.hostName ?? 'another player'} is hosting now.`}
    </p>
  );
}

export default function Lobby({ room, meId, online, notice = null, onStart, onLeave }) {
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
      await navigator.clipboard.writeText(inviteUrl(room));
      trackShare('room');
      setCopied(true);
    } catch {
      // Clipboard blocked: the code is on screen anyway.
    }
  };

  return (
    <>
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      <HostNotice notice={notice} meId={meId} />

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
        {isHost && (
          <div className="code-card__share">
            <QrCode value={inviteUrl(room)} size={120} label={`Scan to join room ${room.code}`} />
            <p className="code-card__url">{inviteUrl(room).replace(/^https?:\/\//, '')}</p>
          </div>
        )}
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
                {p.isGuest && <span className="guest-tag">guest</span>}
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

      {/* Below the players; Start stays in the sticky action bar, so this never covers it. */}
      <LobbyHowTo />

      <div className="grow" />

      <div className="actionbar">
        <RoomSettingsInfo room={room} className="room-settings room-settings--dark" />
        <p className="match-info">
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
