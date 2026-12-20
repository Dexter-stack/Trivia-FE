import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { useRoom } from '../multiplayer/useRoom';
import ConnectionBanner from '../multiplayer/ConnectionBanner';
import Lobby from '../multiplayer/Lobby';
import HostLobby from '../multiplayer/HostLobby';
import RaceRound from '../multiplayer/RaceRound';
import HostRound from '../multiplayer/HostRound';
import RoundResults from '../multiplayer/RoundResults';
import Results from '../multiplayer/Results';
import { forgetRoom, rememberRoom } from '../multiplayer/lastRoom';

export default function RoomScreen() {
  const code = useParams().code.toUpperCase();
  const navigate = useNavigate();
  const { user, token } = useAuth();
  const isAdmin = Boolean(user?.is_admin);
  const { state, connection, retry, start, leave, setMyScore } = useRoom(code, token, { isAdmin });
  const [leaving, setLeaving] = useState(false);
  const { phase, room, round } = state;
  const meId = user?.id;
  const myScore = room?.players.find((p) => p.id === meId)?.score ?? 0;
  // The admin host watches and runs the match but doesn't play.
  const hostOnly = state.viewer
    ? state.viewer.isHost && !state.viewer.isPlayer
    : Boolean(room) && room.hostId === meId && !room.players.some((p) => p.id === meId);
  // Remember the room while it is open so Home can offer "Rejoin"; forget it once it's over or unreachable.
  useEffect(() => {
    if (phase === 'finished' || phase === 'error') forgetRoom(code);
    else if (phase !== 'loading' && meId != null) rememberRoom(code, meId);
  }, [phase, code, meId]);

  const onScore = useCallback((score) => setMyScore(meId, score), [meId, setMyScore]);

  const onLeave = async () => {
    if (leaving) return;
    // The host isn't a player, so there is nothing to leave: the room stays
    // open and Home offers to reopen it.
    if (hostOnly) {
      navigate('/');
      return;
    }
    if (room.status === 'playing' && !window.confirm('Leave the match? You keep your score but stop playing.')) return;
    setLeaving(true);
    try {
      await leave();
      forgetRoom(code);
    } catch {
      // Leaving is best effort: the server also handles players who just vanish.
    }
    navigate('/');
  };

  if (phase === 'loading') {
    return (
      <main className="app">
        <p className="brand">[ REBUS PUZZLE GAME ]</p>
        <p className="screen-message" role="status">
          Joining room {code}…
        </p>
      </main>
    );
  }
  if (phase === 'error') {
    return (
      <main className="app">
        <p className="brand">[ REBUS PUZZLE GAME ]</p>
        <div className="card form" role="alert">
          <h2>Can&apos;t open room {code}</h2>
          <p className="form__lead">{state.error}</p>
          <button type="button" className="btn btn--green btn--block" onClick={retry}>
            Try again
          </button>
          <Link className="btn btn--block" to="/">
            Back to home
          </Link>
        </div>
      </main>
    );
  }

  const live = phase !== 'finished' && (
    <ConnectionBanner status={connection} syncError={state.syncError} onRetry={retry} />
  );

  return (
    <main
      className={`app${phase === 'round' || phase === 'lobby' ? ' app--game' : ''}${
        hostOnly ? (phase === 'lobby' ? ' app--stage' : ' app--host') : ''
      }`}
    >
      {live}

      {phase === 'lobby' && hostOnly && <HostLobby room={room} onStart={start} onLeave={onLeave} />}
      {phase === 'lobby' && !hostOnly && (
        <Lobby room={room} meId={meId} online={state.online} onStart={start} onLeave={onLeave} />
      )}

      {phase === 'round' && hostOnly && (
        <HostRound
          round={round}
          roundsTotal={room.roundsTotal}
          players={room.players}
          solvedBy={state.solvedBy}
          onLeave={onLeave}
        />
      )}

      {phase === 'round' && !hostOnly && (
        <RaceRound
          key={round.number}
          round={round}
          roomCode={room.code}
          roundsTotal={room.roundsTotal}
          solvedCount={state.solvedBy.length}
          score={myScore}
          onScore={onScore}
          onLeave={onLeave}
          solvedEarlier={state.me?.round === round.number && state.me.solved ? { points: state.me.points } : null}
        />
      )}

      {phase === 'between' && (
        <RoundResults
          intermission={state.intermission}
          players={room.players}
          meId={meId}
          clockOffset={round?.clockOffset}
          answer={hostOnly ? state.answer : null}
          round={round}
        />
      )}

      {phase === 'finished' && (
        <Results
          players={room.players}
          meId={meId}
          winnerIds={state.winnerIds}
          roundsTotal={room.roundsTotal}
          difficulty={room.difficulty}
          canHost={isAdmin}
          guestFrom={user?.is_guest ? `/room/${code}` : null}
        />
      )}
    </main>
  );
}
