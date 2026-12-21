import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { joinAsGuest } from '../api/rooms';
import HeroTiles from '../components/HeroTiles';
import RejoinCard from '../components/RejoinCard';
import { NAME_MAX, nameProblem } from '../auth/names';

const NAME_KEY = 'rebus.guestName';

const cleanPin = (value) => value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

function savedName() {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}
function saveName(name) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // storage disabled: the name just isn't prefilled next time
  }
}

/**
 * Players join with the game PIN and a display name, no account needed.
 * The browser keeps one guest identity (its token) across rooms: it is sent
 * with every guest join, and the server just renames that guest.
 */
export default function JoinScreen() {
  const { user, token, enterAsGuest } = useAuth();
  const guestToken = user?.is_guest ? token : null;
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [pin, setPin] = useState(() => cleanPin(params.get('pin') ?? ''));
  const [name, setName] = useState(() => (user?.is_guest ? user.name : savedName()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [nameError, setNameError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    setError(null);
    setNameError(null);
    if (pin.length < 4) return setError('Enter the game PIN shown on the host screen.');
    if (!trimmed) return setNameError('Enter a name so others know who you are.');
    const problem = nameProblem(trimmed);
    if (problem) return setNameError(problem);

    setBusy(true);
    try {
      const { token, user: guest, room } = await joinAsGuest(pin, trimmed, guestToken);
      saveName(trimmed);
      enterAsGuest({ token, user: guest });
      // joined: the room offers the "How to play" walkthrough once.
      navigate(`/room/${room.code ?? pin}`, { state: { joined: true } });
    } catch (err) {
      // e.g. 422 errors.name "That name is already taken in this room. Please pick another."
      const forName = err.errors?.name?.[0];
      if (forName) setNameError(forName);
      else setError(err.message);
      setBusy(false);
    }
  };

  return (
    <main className="app">
      <div className="hero">
        <p className="brand">[ REBUS PUZZLE GAME ]</p>
        <h1 className="title">Read the pictures. Build the word.</h1>
        <HeroTiles />
      </div>

      {user?.is_guest && <RejoinCard userId={user.id} />}

      <form className="card form" onSubmit={submit} noValidate aria-label="Join a game">
        <h2>Join a game</h2>
        <label className="field">
          <span>Game PIN</span>
          <input
            className="code-input"
            value={pin}
            onChange={(e) => setPin(cleanPin(e.target.value))}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck="false"
            inputMode="text"
            placeholder="ABC234"
          />
        </label>
        <label className="field">
          <span>Your name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={NAME_MAX}
            autoComplete="nickname"
            placeholder="e.g. Sam"
            aria-invalid={nameError ? 'true' : undefined}
            aria-describedby={nameError ? 'name-error' : undefined}
          />
        </label>
        {nameError && (
          <small id="name-error" className="form-error" role="alert">
            {nameError}
          </small>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn--green btn--big btn--block" disabled={busy}>
          {busy ? 'Joining…' : 'Join'}
        </button>
      </form>

      <div className="divider">or</div>
      <div className="btn-row">
        <Link className="btn btn--yellow" to="/solo">
          Practise solo
        </Link>
        {user?.is_guest && (
          <Link className="btn btn--blue" to="/leaderboard">
            <span aria-hidden="true">🏆 </span>Leaderboard
          </Link>
        )}
      </div>
      <p className="note">
        Have an account or hosting?{' '}
        <Link className="link-btn" to="/login">
          Log in
        </Link>{' '}
        ·{' '}
        <Link className="link-btn" to="/signup">
          Sign up
        </Link>
      </p>
    </main>
  );
}
