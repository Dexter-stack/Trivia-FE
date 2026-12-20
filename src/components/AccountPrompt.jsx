import { Link, useNavigate } from 'react-router';
import GoogleButton from './GoogleButton';
import { useGoogleSignIn } from '../auth/useGoogleSignIn';

/**
 * Shown to guests: on the results screen, and wherever the server answers
 * 403 account_required. Signing up or in from here keeps this guest's scores
 * (the guest token goes with the request). `from` is where to come back to.
 */
export default function AccountPrompt({
  from,
  title = 'Sign up to save your score and streak',
  text = "You're playing as a guest. Create an account to keep this match's score and get on the leaderboard.",
}) {
  const navigate = useNavigate();
  const google = useGoogleSignIn(() => navigate(from, { replace: true }));

  return (
    <section className="card account-prompt" aria-label="Save your score">
      <h2>{title}</h2>
      <p className="account-prompt__text">{text}</p>
      <div className="btn-row">
        <Link className="btn btn--green" to="/signup" state={{ from }}>
          Sign up
        </Link>
        <Link className="btn btn--blue" to="/login" state={{ from }}>
          Log in
        </Link>
      </div>
      <GoogleButton onCredential={google.onCredential} disabled={google.busy} text="signup_with" />
      {google.error && (
        <p className="form-error" role="alert">
          {google.error}
        </p>
      )}
    </section>
  );
}
