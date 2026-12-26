import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { useRoom } from '../multiplayer/useRoom';
import { feverOf } from '../multiplayer/roomReducer';
import ConnectionBanner from '../multiplayer/ConnectionBanner';
import Lobby from '../multiplayer/Lobby';
import HostLobby from '../multiplayer/HostLobby';
import RaceRound from '../multiplayer/RaceRound';
import HostRound from '../multiplayer/HostRound';
import RoundResults from '../multiplayer/RoundResults';
import Results from '../multiplayer/Results';
import { forgetRoom, rememberRoom } from '../multiplayer/lastRoom';
import { profileFromEntry } from '../xp/xp';
import NearMiss, { solutionTiles } from '../game/NearMiss';
import { withColors } from '../ui/look';
import { useRoomSounds } from '../sound/useRoomSounds';
import { howTo } from '../howto/howtoStore';
import SponsoredLobby from '../sponsored/SponsoredLobby';
import SponsoredBy from '../sponsored/SponsoredBy';
import SharePanel from '../components/SharePanel';
import { sponsoredShareText } from '../sponsored/sponsoredFormat';

const SPONSORED_REFRESH_MS = 30_000;

export default function RoomScreen() {
  const code = useParams().code.toUpperCase();
  const navigate = useNavigate();
  const { user, token, setXp } = useAuth();
  // Any signed-in member can host (guests can't).
  const canHost = Boolean(user) && !user.is_guest;
  const meId = user?.id;
  const { state, connection, retry, start, leave, setMyScore } = useRoom(code, token, { canHost, meId });
  const [leaving, setLeaving] = useState(false);
  const { phase, room, round } = state;
  const myScore = room?.players.find((p) => p.id === meId)?.score ?? 0;
  // A live sponsored game: run by the admins, joined from its page.
  const sponsored = room?.sponsored ?? null;
  // The host can change hands in the lobby (HostChanged), so this follows room.hostId.
  // A sponsored game's room is run by any admin (the server says so in /state).
  const isHost = Boolean(room) && (room.hostId === meId || (Boolean(sponsored) && Boolean(state.viewer?.isHost)));
  const isPlaying = Boolean(room) && room.players.some((p) => p.id === meId);
  // A host who doesn't play (admins by default) gets the big-screen views.
  const hostOnly = isHost && !isPlaying;
  // Remember the room while it is open so Home can offer "Rejoin"; forget it once it's over or unreachable.
  useEffect(() => {
    if (phase === 'finished' || phase === 'error' || phase === 'closed') forgetRoom(code);
    else if (phase !== 'loading' && meId != null) rememberRoom(code, meId);
  }, [phase, code, meId]);

  useRoomSounds(state, meId);

  // Just joined (from the PIN or code form): offer "How to play" once, unless the
  // player chose "Don't show again". The flag is cleared so a reload doesn't repeat it.
  const location = useLocation();
  const justJoined = Boolean(location.state?.joined);
  useEffect(() => {
    if (!justJoined || phase !== 'lobby') return;
    if (!howTo.isHidden()) howTo.open({ offerHide: true });
    navigate(location.pathname, { replace: true, state: null });
  }, [justJoined, phase, navigate, location.pathname]);

  // The game starting closes the walkthrough at once.
  const wasLobby = useRef(false);
  useEffect(() => {
    if (wasLobby.current && phase !== 'lobby') howTo.close();
    wasLobby.current = phase === 'lobby';
  }, [phase]);

  // This player's XP for the ended round or game (watching hosts have none).
  const myXp = state.xp?.entries.find((e) => String(e.userId) === String(meId)) ?? null;
  // Keep the account's level up to date for Home, from game XP or the state snapshot.
  useEffect(() => {
    const fresh = profileFromEntry(myXp) ?? (state.myXp?.eligible ? state.myXp : null);
    if (fresh) setXp(fresh);
  }, [myXp, state.myXp, setXp]);

  // A sponsored lobby picks up a changed start time (or "waiting for the host") from /state.
  useEffect(() => {
    if (phase !== 'lobby' || !sponsored) return undefined;
    const timer = setInterval(retry, SPONSORED_REFRESH_MS);
    return () => clearInterval(timer);
  }, [phase, sponsored, retry]);

  const onScore = useCallback((score) => setMyScore(meId, score), [meId, setMyScore]);

  // Near-miss: when a round ends on screen and this player didn't solve it, the
  // right tiles slide into place for 1.5 s over the results.
  const [nearMiss, setNearMiss] = useState(null); // round number
  const lastPhase = useRef(phase);
  useEffect(() => {
    const was = lastPhase.current;
    lastPhase.current = phase;
    if (was !== 'round' || phase !== 'between' || hostOnly || !isPlaying || !state.answer) return;
    const mine = state.intermission?.results.find((r) => String(r.userId) === String(meId));
    if (!mine?.correct) setNearMiss(state.intermission.round);
  }, [phase, hostOnly, isPlaying, state.answer, state.intermission, meId]);
  const endNearMiss = useCallback(() => setNearMiss(null), []);

  const onLeave = async () => {
    if (leaving) return;
    const inLobby = room.status === 'lobby';
    // A sponsored game's admin just goes back: the game never depends on them being here.
    if (sponsored && hostOnly) {
      navigate(`/sponsored/${sponsored.code}`);
      return;
    }
    if (sponsored && inLobby && !window.confirm('Leave the lobby? You can join again until the game starts.')) return;
    // A watching host mid-match has nothing to leave: the match runs on its
    // timers, and Home offers to reopen it.
    if (hostOnly && !inLobby) {
      navigate('/');
      return;
    }
    // In the lobby, the host leaving hands the room to a member (or closes it).
    if (isHost && inLobby && !sponsored) {
      if (!window.confirm('Leave this room? Hosting passes to another signed-in player, or the room closes if there is none.')) return;
    } else if (!inLobby && !window.confirm('Leave the match? You keep your score but stop playing.')) {
      return;
    }
    setLeaving(true);
    try {
      await leave();
      forgetRoom(code);
    } catch {
      // Leaving is best effort: the server also handles players who just vanish.
    }
    navigate(sponsored ? `/sponsored/${sponsored.code}` : '/');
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

  if (phase === 'closed' && sponsored) {
    return (
      <main className="app">
        <p className="brand">[ REBUS PUZZLE GAME ]</p>
        <div className="card form" role="alert">
          <h2>This game was cancelled</h2>
          <p className="form__lead">Sorry: {sponsored.title} won&apos;t go ahead.</p>
          <Link className="btn btn--green btn--block" to={`/sponsored/${sponsored.code}`}>
            See the details
          </Link>
        </div>
      </main>
    );
  }

  if (phase === 'closed') {
    return (
      <main className="app">
        <p className="brand">[ REBUS PUZZLE GAME ]</p>
        <div className="card form" role="alert">
          <h2>The host left</h2>
          <p className="form__lead">This room has closed. Join another game with its PIN.</p>
          <Link className="btn btn--green btn--block" to="/">
            Back to home
          </Link>
        </div>
      </main>
    );
  }

  const strip = sponsored ? <SponsoredBy brand={sponsored.brand} size="strip" /> : null;
  const meRow = sponsored ? room.players.find((p) => p.id === meId) : null;

  const live = phase !== 'finished' && (
    <ConnectionBanner status={connection} syncError={state.syncError} onRetry={retry} />
  );

  return (
    <main
      className={`app${phase === 'round' || phase === 'lobby' ? ' app--game' : ''}${
        hostOnly ? (phase === 'lobby' ? (sponsored ? '' : ' app--stage') : ' app--host') : ''
      }`}
    >
      {live}

      {phase === 'lobby' && sponsored && (
        <SponsoredLobby room={room} meId={meId} online={state.online} isHost={isHost} onStart={start} onLeave={onLeave} />
      )}
      {phase === 'lobby' && !sponsored && hostOnly && <HostLobby room={room} onStart={start} onLeave={onLeave} />}
      {phase === 'lobby' && !sponsored && !hostOnly && (
        <Lobby
          room={room}
          meId={meId}
          online={state.online}
          notice={state.hostNotice}
          onStart={start}
          onLeave={onLeave}
        />
      )}

      {phase === 'round' && hostOnly && (
        <HostRound
          round={round}
          roundsTotal={room.roundsTotal}
          players={room.players}
          solvedBy={state.solvedBy}
          onLeave={onLeave}
          strip={strip}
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
          fever={feverOf(state, meId)}
          strip={strip}
        />
      )}

      {phase === 'between' && nearMiss != null && nearMiss === round?.number && (
        <NearMiss
          key={nearMiss}
          tiles={solutionTiles(withColors(round.tiles), state.answer?.tileIds)}
          mode={round.mode}
          title="Time's up! The answer was"
          onDone={endNearMiss}
        />
      )}

      {phase === 'between' && strip}
      {phase === 'between' && (
        <RoundResults
          intermission={state.intermission}
          players={room.players}
          meId={meId}
          clockOffset={round?.clockOffset}
          answer={state.answer}
          round={round}
          xp={state.xp?.scope === round?.number ? myXp : null}
          xpFrom={user?.is_guest ? `/room/${code}` : null}
          code={code}
        />
      )}

      {phase === 'finished' && (
        <Results
          players={room.players}
          meId={meId}
          winnerIds={state.winnerIds}
          roundsTotal={room.roundsTotal}
          room={room}
          canHost={canHost}
          guestFrom={user?.is_guest ? `/room/${code}` : null}
          xp={state.xp?.scope === 'match' ? myXp : null}
          sponsored={Boolean(sponsored)}
        >
          {sponsored && (
            <section className="card sponsored-card" aria-label="Sponsored game">
              <SponsoredBy brand={sponsored.brand} />
              <p className="sponsored-card__title">{sponsored.title}</p>
              <Link className="btn btn--green btn--block" to={`/sponsored/${sponsored.code}`}>
                See the final board
              </Link>
              {meRow && (
                <SharePanel
                  text={sponsoredShareText({ title: sponsored.title, brand: sponsored.brand?.name, solved: null, puzzles: room.roundsTotal, url: sponsored.url, ended: true, points: meRow.score })}
                  label="Share"
                  kind="sponsored"
                  code={sponsored.code}
                />
              )}
            </section>
          )}
        </Results>
      )}
    </main>
  );
}
