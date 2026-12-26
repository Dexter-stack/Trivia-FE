import { useState } from 'react';
import Avatar from '../components/Avatar';
import LobbyHowTo from '../howto/LobbyHowTo';
import SponsoredBy from './SponsoredBy';
import SponsoredPrize from './SponsoredPrize';
import LiveStart from './LiveStart';

/**
 * A live sponsored game's lobby (in the room screen). Players see the game,
 * when it starts and who's in, and wait: it starts by itself at its time or
 * when an admin starts it. No room code, QR code or invite here: players
 * join from the game's page. Admins (the host) also get Start.
 */
export default function SponsoredLobby({ room, meId, online, isHost, onStart, onLeave }) {
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(null);
  const s = room.sponsored;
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

  return (
    <>
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      <section className="card sponsored-head" aria-label="Game" style={s.brand?.colour ? { '--brand': s.brand.colour } : undefined}>
        <SponsoredBy brand={s.brand} />
        <h1 className="title sponsored-head__title">{s.title}</h1>
        {s.message && <p className="sponsored-head__message">{s.message}</p>}
        <LiveStart game={s} />
        <SponsoredPrize prize={s.prize} />
      </section>

      <section aria-label="Players">
        <div className="section-head" style={{ marginBottom: 10 }}>
          <h2>Players</h2>
          <span className="pill pill--yellow" aria-label={`${room.players.length} of ${room.maxPlayers} players`}>
            {room.players.length} / {room.maxPlayers}
          </span>
        </div>
        {empty && <p className="screen-message">Nobody has joined yet.</p>}
        <ul className="player-chips">
          {room.players.map((p) => {
            const offline = online && !online.includes(p.id);
            const cls = [p.id === meId && 'is-me', offline && 'is-off'].filter(Boolean).join(' ');
            return (
              <li key={p.id} className={cls || undefined}>
                <Avatar id={p.id} name={p.name} />
                {p.name}
                {p.id === meId && ' (you)'}
              </li>
            );
          })}
        </ul>
      </section>

      <LobbyHowTo />
      <div className="grow" />

      <div className="actionbar">
        <p className="match-info">
          <span>
            {room.roundsTotal} rounds · {room.roundSeconds} seconds each · everyone together
          </span>
        </p>
        {error && (
          <p className="form-error form-error--dark" role="alert">
            {error}
          </p>
        )}
        {isHost ? (
          <>
            <button type="button" className="btn btn--green btn--big btn--block" onClick={start} disabled={starting || empty}>
              {starting ? 'Starting…' : 'Start now'}
            </button>
            <p className="note">{empty ? 'Start unlocks once a player joins.' : 'You can start now, or let it start at its time.'}</p>
          </>
        ) : (
          <p className="note">Stay on this page: the game starts here for everyone at once.</p>
        )}
        <button type="button" className="link-btn" onClick={onLeave}>
          {isHost ? 'Back to the admin page' : 'Leave the lobby'}
        </button>
      </div>
    </>
  );
}
