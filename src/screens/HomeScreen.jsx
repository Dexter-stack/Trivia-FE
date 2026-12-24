import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { createRoom, joinRoom } from '../api/rooms';
import Avatar from '../components/Avatar';
import RejoinCard from '../components/RejoinCard';
import DailyCard from '../daily/DailyCard';
import { LevelBar } from '../xp/XpCard';
import { fmt } from '../ui/look';
import HostMatchForm from '../multiplayer/HostMatchForm';
import CoinCard from '../coins/CoinCard';


const cleanCode = (value) => value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

export default function HomeScreen() {
  const { user, logout, updateUser } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(null); // 'create' | 'join' | null
  const [error, setError] = useState(null);
  const [createError, setCreateError] = useState(null);
  const isAdmin = Boolean(user?.is_admin);
  // Any signed-in member can host (Home is only for accounts; guests get the
  // join screen). Members play in their own match by default; admins run it.
  const canHost = Boolean(user) && !user.is_guest;

  const run = async (kind, action) => {
    const showError = kind === 'create' ? setCreateError : setError;
    setBusy(kind);
    setError(null);
    setCreateError(null);
    try {
      const room = await action();
      // A joining player is offered the "How to play" walkthrough in the room.
      navigate(`/room/${room.code}`, kind === 'join' ? { state: { joined: true } } : undefined);
    } catch (err) {
      // e.g. 422 "Food is coming soon: it has 8 of the 15 puzzles it needs."
      const e = err.errors ?? {};
      showError([e.category, e.rounds, e.seconds, e.name, e.difficulty].find((m) => m?.[0])?.[0] ?? err.message);
      setBusy(null);
    }
  };

  const join = (e) => {
    e.preventDefault();
    if (code.length < 4) return setError('Enter the room code you were given.');
    return run('join', () => joinRoom(code));
  };

  return (
    <main className="app">
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      <div className="home-top">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {user && <Avatar id={user.id} name={user.name} large />}
          <span className="home-greeting">Hi, {user?.name ?? 'player'}</span>
        </div>
        <button type="button" className="btn btn--panel btn--small" onClick={logout}>
          Log out
        </button>
      </div>

      {user?.xp?.eligible && user.xp.level != null && (
        <section className="card xp-home" aria-label="Your level">
          <LevelBar level={user.xp.level} into={user.xp.into} forNext={user.xp.forNext} rankTitle={user.xp.rankTitle} nextRank={user.xp.nextRank} />
          <p className="xp-home__total">
            ⭐ {fmt(user.xp.total)} stars in total ·{' '}
            <Link className="link-btn" to="/leaderboard?board=weekly">
              Star leaderboard
            </Link>
          </p>
        </section>
      )}

      {canHost && <CoinCard onCoins={(coins) => updateUser({ coins })} />}
      <DailyCard />
      {user && <RejoinCard userId={user.id} />}

      <form className="card form" onSubmit={join} aria-label="Join a room">
        <span className="label">Join with room code</span>
        <div className="join-row">
          <label className="field">
            <span className="sr-only">Room code</span>
            <input
              className="code-input"
              value={code}
              onChange={(e) => setCode(cleanCode(e.target.value))}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck="false"
              placeholder="ABC234"
              aria-label="Room code"
            />
          </label>
          <button type="submit" className="btn btn--blue" disabled={busy !== null}>
            {busy === 'join' ? 'Joining…' : 'Join room'}
          </button>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>

      {canHost && (
        <>
          <div className="divider">or</div>
          <section className="panel" aria-label="Create a room" style={{ padding: 16 }}>
            <h2 className="title" style={{ fontSize: '1.4rem', textAlign: 'left' }}>
              Host a match
            </h2>
            <p className="subtitle" style={{ textAlign: 'left', margin: '4px 0 14px' }}>
              Up to 20 players join with your code and race on the same puzzles.
            </p>
            <HostMatchForm
              isAdmin={isAdmin}
              busy={busy !== null}
              error={createError}
              onCreate={(settings) => run('create', () => createRoom(settings))}
            />
          </section>
        </>
      )}

      <div className="grow" />
      <div className="btn-row">
        <Link className="btn btn--blue" to="/leaderboard">
          <span aria-hidden="true">🏆 </span>Leaderboard
        </Link>
        <Link className="btn btn--yellow" to="/solo">
          Practise solo
        </Link>
      </div>
      {isAdmin && (
        <Link className="link-btn" to="/admin/puzzles" style={{ alignSelf: 'center', marginTop: 12 }}>
          Manage puzzles
        </Link>
      )}
    </main>
  );
}
