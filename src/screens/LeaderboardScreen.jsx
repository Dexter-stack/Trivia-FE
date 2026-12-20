import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { fetchLeaderboard } from '../api/leaderboard';
import { isAccountRequired } from '../api/client';
import AccountPrompt from '../components/AccountPrompt';
import Avatar from '../components/Avatar';
import { fmt, ordinal } from '../ui/look';

const count = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
const statsLine = (e) => `${count(e.wins, 'win', 'wins')} · ${count(e.matchesPlayed, 'match', 'matches')}`;

function MyRank({ me }) {
  const { user } = useAuth();
  if (!me) {
    return (
      <section className="card me-card" aria-label="Your rank">
        {user && <Avatar id={user.id} name={user.name} large />}
        <div className="me-card__text">
          <p className="me-card__title">Not ranked yet</p>
          <p className="me-card__sub">Finish a multiplayer match to get on the board.</p>
        </div>
      </section>
    );
  }
  return (
    <section className="card me-card" aria-label="Your rank">
      <Avatar id={me.id} name={me.name} large />
      <div className="me-card__text">
        <p className="me-card__title">You&apos;re {ordinal(me.rank)}</p>
        <p className="me-card__sub">
          {statsLine(me)} · best {fmt(me.bestScore)}
        </p>
      </div>
      <span className="pill pill--dark" aria-label={`Total points ${me.totalPoints}`}>
        ★ {fmt(me.totalPoints)}
      </span>
    </section>
  );
}

export default function LeaderboardScreen() {
  const { user } = useAuth();
  const [board, setBoard] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setBoard(await fetchLeaderboard());
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <main className="app">
      <div className="home-top">
        <Link to="/" className="icon-btn" aria-label="Home">
          ←
        </Link>
        <p className="brand">[ REBUS PUZZLE GAME ]</p>
        <span className="icon-btn icon-btn--ghost" aria-hidden="true" />
      </div>
      <p className="crown" aria-hidden="true">
        🏆
      </p>
      <h1 className="title">Leaderboard</h1>
      <p className="subtitle">All-time points from finished matches</p>

      {isAccountRequired(error) ? (
        <AccountPrompt
          from="/leaderboard"
          title="Sign up to get on the leaderboard"
          text="The leaderboard ranks players with an account. Sign up and your guest scores come with you."
        />
      ) : error ? (
        <div className="card form" role="alert">
          <h2>Couldn&apos;t load the leaderboard</h2>
          <p className="form__lead">{error.message}</p>
          <button type="button" className="btn btn--green btn--block" onClick={load}>
            Try again
          </button>
        </div>
      ) : !board ? (
        <p className="screen-message" role="status">
          Loading leaderboard…
        </p>
      ) : (
        <>
          <MyRank me={board.me} />
          {board.entries.length === 0 ? (
            <p className="screen-message">No finished matches yet. Play one to get on the board!</p>
          ) : (
            <section aria-label="Top players">
              <ol className="board">
                {board.entries.map((e) => (
                  <li key={e.id} className={e.id === user?.id ? 'is-me' : undefined}>
                    <span className={`rank${e.rank <= 3 ? ` rank--${e.rank}` : ''}`}>{e.rank}</span>
                    <Avatar id={e.id} name={e.name} />
                    <span className="board__name">
                      {e.name}
                      {e.id === user?.id && ' (you)'}
                      <small className="board__sub">{statsLine(e)}</small>
                    </span>
                    <span className="board__score">{fmt(e.totalPoints)}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}

      <div className="grow" />
      <Link className="btn btn--block" to="/">
        Back to Home
      </Link>
    </main>
  );
}
