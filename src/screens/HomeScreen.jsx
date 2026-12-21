import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { createRoom, joinRoom } from '../api/rooms';
import Avatar from '../components/Avatar';
import RejoinCard from '../components/RejoinCard';
import { LevelBar } from '../xp/XpCard';
import { fmt } from '../ui/look';
import { DEFAULT_DIFFICULTY, DIFFICULTIES, maxRoundsFor } from '../multiplayer/difficulty';

const DEFAULT_ROUNDS = 10;
const clampRounds = (n, max = 99) => Math.max(1, Math.min(max, Math.round(Number(n) || 1)));

const cleanCode = (value) => value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

export default function HomeScreen() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(null); // 'create' | 'join' | null
  const [error, setError] = useState(null);
  const [rounds, setRounds] = useState(DEFAULT_ROUNDS);
  const [difficulty, setDifficulty] = useState(DEFAULT_DIFFICULTY);
  const maxRounds = maxRoundsFor(difficulty);
  const clamp = (n) => clampRounds(n, maxRounds);
  const pickDifficulty = (value) => {
    setDifficulty(value);
    setRounds((r) => clampRounds(r, maxRoundsFor(value)));
  };
  const [createError, setCreateError] = useState(null);
  const isAdmin = Boolean(user?.is_admin);
  // Any signed-in member can host (Home is only for accounts; guests get the
  // join screen). Members play in their own match by default; admins run it.
  const canHost = Boolean(user) && !user.is_guest;
  const [play, setPlay] = useState(!isAdmin);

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
      // e.g. 422 "There are only 15 puzzles, so a match can have at most 15 rounds."
      showError(err.errors?.rounds?.[0] ?? err.errors?.difficulty?.[0] ?? err.message);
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
          <LevelBar level={user.xp.level} into={user.xp.into} forNext={user.xp.forNext} />
          <p className="xp-home__total">
            {fmt(user.xp.total)} XP in total ·{' '}
            <Link className="link-btn" to="/leaderboard?board=weekly">
              XP leaderboard
            </Link>
          </p>
        </section>
      )}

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
            <label className="play-toggle">
              <input type="checkbox" checked={play} onChange={(e) => setPlay(e.target.checked)} />
              <span>
                <b>I&apos;ll play too</b>
                <small>{play ? 'You race the others and take a player spot.' : 'You run the game on a big screen without playing.'}</small>
              </span>
            </label>
            <fieldset className="difficulty">
              <legend className="rounds-picker__label">Difficulty</legend>
              <div className="difficulty__options">
                {DIFFICULTIES.map((d) => (
                  <label key={d.value} className={`difficulty__option${difficulty === d.value ? ' is-on' : ''}`}>
                    <input
                      type="radio"
                      name="difficulty"
                      value={d.value}
                      checked={difficulty === d.value}
                      onChange={() => pickDifficulty(d.value)}
                    />
                    <span className="difficulty__name">{d.label}</span>
                  </label>
                ))}
              </div>
              <p className="difficulty__hint">
                {DIFFICULTIES.find((d) => d.value === difficulty).hint} · up to {maxRounds} rounds
              </p>
            </fieldset>
            <div className="rounds-picker">
              <label className="rounds-picker__label" htmlFor="rounds">
                Rounds
              </label>
              <div className="stepper">
                <button
                  type="button"
                  className="btn btn--panel btn--small"
                  aria-label="Fewer rounds"
                  onClick={() => setRounds((r) => clamp(r - 1))}
                  disabled={rounds <= 1}
                >
                  −
                </button>
                <input
                  id="rounds"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max={maxRounds}
                  value={rounds}
                  onChange={(e) => setRounds(e.target.value === '' ? '' : clamp(e.target.value))}
                  onBlur={() => setRounds((r) => clamp(r))}
                />
                <button
                  type="button"
                  className="btn btn--panel btn--small"
                  aria-label="More rounds"
                  onClick={() => setRounds((r) => clamp(r + 1))}
                  disabled={rounds >= maxRounds}
                >
                  +
                </button>
              </div>
            </div>
            {createError && (
              <p className="form-error form-error--dark" role="alert">
                {createError}
              </p>
            )}
            <button
              type="button"
              className="btn btn--green btn--big btn--block"
              onClick={() => run('create', () => createRoom(clamp(rounds), difficulty, play))}
              disabled={busy !== null}
            >
              {busy === 'create' ? 'Creating…' : 'Create room'}
            </button>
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
