import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import HeroTiles from '../components/HeroTiles';
import GoogleButton from '../components/GoogleButton';
import { useGoogleSignIn } from '../auth/useGoogleSignIn';

export default function LoginScreen() {
  const { login, status, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  const destination = location.state?.from || '/';
  const google = useGoogleSignIn(() => navigate(destination, { replace: true }));
  // A guest (joined with a PIN, no account) may still log in, e.g. to host.
  if (status === 'authed' && !user?.is_guest) return <Navigate to={destination} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      await login(email.trim(), password);
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err.status === 401 ? 'Wrong email or password.' : err.message);
      setFieldErrors(err.errors ?? {});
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
      <form className="card form" onSubmit={submit} noValidate>
        <h2>Log in</h2>
        <p className="note" style={{ margin: 0, color: 'var(--ink-soft)', textAlign: 'left' }}>
          {user?.is_guest
            ? 'Your guest scores move to your account when you log in.'
            : 'For hosts and players with an account.'}
        </p>
        <label className="field">
          <span>Email</span>
          <input
            type="email"
            autoComplete="username"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          {fieldErrors.email && <small className="form-error">{fieldErrors.email[0]}</small>}
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {fieldErrors.password && <small className="form-error">{fieldErrors.password[0]}</small>}
        </label>
        {error && !fieldErrors.email && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {error && fieldErrors.email && (
          <span className="sr-only" role="alert">
            {error}
          </span>
        )}
        <button type="submit" className="btn btn--green btn--big btn--block" disabled={busy || !email || !password}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>
      <GoogleButton onCredential={google.onCredential} disabled={google.busy} />
      {google.error && (
        <p className="form-error form-error--dark" role="alert">
          {google.error}
        </p>
      )}
      <p className="note">
        New here?{' '}
        <Link className="link-btn" to="/signup" state={{ from: destination }}>
          Sign up
        </Link>
      </p>
      <div className="divider">or</div>
      <Link className="btn btn--blue btn--block" to="/">
        Join a game with a PIN
      </Link>
      <Link className="btn btn--block" to="/solo">
        Practise solo without logging in
      </Link>
    </main>
  );
}
