import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { useGoogleSignIn } from '../auth/useGoogleSignIn';
import { NAME_MAX, nameProblem } from '../auth/names';
import GoogleButton from '../components/GoogleButton';

const PASSWORD_MIN = 8;

function Field({ id, label, error, ...input }) {
  return (
    <div className="field">
      <label htmlFor={id}>
        <span>{label}</span>
      </label>
      <input
        id={id}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        {...input}
      />
      {error && (
        <small id={`${id}-error`} className="form-error">
          {error}
        </small>
      )}
    </div>
  );
}

/** Waits for a saved session to load, so a guest's name can be filled in. */
export default function SignupScreen() {
  const { status } = useAuth();
  if (status === 'checking') return <p className="screen-message">Signing you in…</p>;
  return <SignupForm />;
}

/**
 * Create an account. From a guest session the guest becomes the account
 * (same id), so scores already played as a guest are kept.
 */
function SignupForm() {
  const { register, status, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const destination = location.state?.from || '/';
  const isGuest = Boolean(user?.is_guest);
  const [form, setForm] = useState({ name: isGuest ? user.name : '', email: '', password: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const google = useGoogleSignIn(() => navigate(destination, { replace: true }));

  if (status === 'authed' && !isGuest) return <Navigate to={destination} replace />;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const problems = {};
    const nameIssue = nameProblem(form.name);
    if (nameIssue) problems.name = [nameIssue];
    if (!form.email.trim()) problems.email = ['Enter your email.'];
    if (form.password.length < PASSWORD_MIN) problems.password = [`Use at least ${PASSWORD_MIN} characters.`];
    else if (form.password !== form.confirm) problems.password_confirmation = ["The passwords don't match."];
    setError(null);
    setFieldErrors(problems);
    if (Object.keys(problems).length) return;

    setBusy(true);
    try {
      await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        passwordConfirmation: form.confirm,
      });
      navigate(destination, { replace: true });
    } catch (err) {
      // e.g. errors.email "An account with this email already exists. Please log in."
      setFieldErrors(err.errors ?? {});
      setError(err.errors ? 'Please fix the highlighted fields.' : err.message);
      setBusy(false);
    }
  };

  const err = (key) => fieldErrors[key]?.[0];

  return (
    <main className="app">
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      <form className="card form" onSubmit={submit} noValidate aria-label="Sign up">
        <h2>Sign up</h2>
        <p className="form__lead">
          {isGuest
            ? 'Your guest scores come with you to the new account.'
            : 'Save your scores and get on the leaderboard.'}
        </p>
        <Field
          id="signup-name"
          label="Display name"
          error={err('name')}
          value={form.name}
          onChange={set('name')}
          maxLength={NAME_MAX}
          autoComplete="nickname"
        />
        <Field
          id="signup-email"
          label="Email"
          error={err('email')}
          type="email"
          inputMode="email"
          autoComplete="email"
          value={form.email}
          onChange={set('email')}
        />
        <Field
          id="signup-password"
          label="Password"
          error={err('password')}
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={set('password')}
        />
        <Field
          id="signup-confirm"
          label="Confirm password"
          error={err('password_confirmation')}
          type="password"
          autoComplete="new-password"
          value={form.confirm}
          onChange={set('confirm')}
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn--green btn--big btn--block" disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </button>
        {err('email')?.includes('log in') && (
          <Link className="link-btn link-btn--ink" to="/login" state={{ from: destination }}>
            Log in instead
          </Link>
        )}
      </form>

      <GoogleButton onCredential={google.onCredential} disabled={google.busy} text="signup_with" />
      {google.error && (
        <p className="form-error form-error--dark" role="alert">
          {google.error}
        </p>
      )}

      <p className="note">
        Already have an account?{' '}
        <Link className="link-btn" to="/login" state={{ from: destination }}>
          Log in
        </Link>
      </p>
    </main>
  );
}
