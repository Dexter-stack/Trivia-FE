import { DIFFICULTY_LABELS } from './difficulty';
import { FRIENDLY_LABEL, poolLabel } from './roomSettings';

/** "Friendly game: doesn't count for boards", only for unranked rooms. */
export function FriendlyBadge({ room, className = '' }) {
  if (room.isRanked !== false) return null;
  return <p className={`friendly-badge ${className}`.trim()}>{FRIENDLY_LABEL}</p>;
}

/** The host's choices: name, category (or Mix · difficulty), rounds and seconds. */
export default function RoomSettingsInfo({ room, className = 'room-settings' }) {
  const pool = poolLabel(room.category, room.category ? null : DIFFICULTY_LABELS[room.difficulty]);
  const parts = [
    pool,
    room.roundsTotal && `${room.roundsTotal} ${room.roundsTotal === 1 ? 'round' : 'rounds'}`,
    room.roundSeconds && `${room.roundSeconds} sec each`,
  ].filter(Boolean);

  return (
    <div className={className} aria-label="Room settings">
      {room.name && <p className="room-settings__name">{room.name}</p>}
      <p className="room-settings__line">{parts.join(' · ')}</p>
      <FriendlyBadge room={room} />
    </div>
  );
}
