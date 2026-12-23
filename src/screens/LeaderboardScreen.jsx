import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { fetchLeaderboard, fetchXpLeaderboard } from '../api/leaderboard';
import { isAccountRequired } from '../api/client';
import AccountPrompt from '../components/AccountPrompt';
import Avatar from '../components/Avatar';
import { fmt, ordinal } from '../ui/look';

const BOARDS = [
  { id: 'weekly', tab: 'Weekly stars', load: () => fetchXpLeaderboard('weekly') },
  { id: 'all-time', tab: 'All-time stars', load: () => fetchXpLeaderboard('all-time') },
  { id: 'points', tab: 'Points', load: () => fetchLeaderboard() },
];
const DEFAULT_BOARD = 'weekly';

const count = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
const statsLine = (e) => `${count(e.wins, 'win', 'wins')} · ${count(e.matchesPlayed, 'match', 'matches')}`;

/** "Mon 23:00": when the weekly board resets, in the visitor's own time. */
const resetTime = (ms) =>
  new Date(ms).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });

function subtitle(boardId, board) {
  if (boardId === 'points') return 'All-time points from finished matches';
  if (boardId === 'all-time') return 'All the stars earned in ranked games, ever';
  return board?.resetsAt ? `Stars earned this week · resets ${resetTime(board.resetsAt)}` : 'Stars earned this week';
}

function Unranked({ text }) {
  const { user } = useAuth();
  return (
    <section className="card me-card" aria-label="Your rank">
      {user && <Avatar id={user.id} name={user.name} large />}
      <div className="me-card__text">
        <p className="me-card__title">Not ranked yet</p>
        <p className="me-card__sub">{text}</p>
      </div>
    </section>
  );
}

function PointsRank({ me }) {
  if (!me) return <Unranked text="Finish a multiplayer match to get on the board." />;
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

function XpRank({ me, weekly }) {
  if (!me || me.rank == null) {
    return <Unranked text={weekly ? 'Earn stars in a match this week to get on the board.' : 'Earn stars in a match to get on the board.'} />;
  }
  return (
    <section className="card me-card" aria-label="Your rank">
      <Avatar id={me.id} name={me.name} large />
      <div className="me-card__text">
        <p className="me-card__title">You&apos;re {ordinal(me.rank)}</p>
        {me.level != null && <p className="me-card__sub">Level {me.level}{me.rankTitle ? ` · ${me.rankTitle}` : ''}</p>}
      </div>
      <span className="pill pill--dark" aria-label={`${me.xp} stars`}>
        ⭐ {fmt(me.xp)}
      </span>
    </section>
  );
}

function Rows({ entries, meId, score, sub }) {
  return (
    <section aria-label="Top players">
      <ol className="board">
        {entries.map((e) => (
          <li key={e.id} className={e.id === meId ? 'is-me' : undefined}>
            <span className={`rank${e.rank <= 3 ? ` rank--${e.rank}` : ''}`}>{e.rank}</span>
            <Avatar id={e.id} name={e.name} />
            <span className="board__name">
              {e.name}
              {e.id === meId && ' (you)'}
              <small className="board__sub">{sub(e)}</small>
            </span>
            <span className="board__score">{score(e)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function BoardBody({ boardId, board }) {
  const { user } = useAuth();
  if (boardId === 'points') {
    return (
      <>
        <PointsRank me={board.me} />
        {board.entries.length === 0 ? (
          <p className="screen-message">No finished matches yet. Play one to get on the board!</p>
        ) : (
          <Rows entries={board.entries} meId={user?.id} score={(e) => fmt(e.totalPoints)} sub={statsLine} />
        )}
      </>
    );
  }
  const weekly = boardId === 'weekly';
  return (
    <>
      <XpRank me={board.me} weekly={weekly} />
      {board.entries.length === 0 ? (
        <p className="screen-message">
          {weekly ? 'Nobody has earned stars this week yet. Play a match to top the board!' : 'No stars earned yet. Play a match to get on the board!'}
        </p>
      ) : (
        <Rows
          entries={board.entries}
          meId={user?.id}
          score={(e) => `⭐ ${fmt(e.xp)}`}
          sub={(e) => (e.level != null ? `Level ${e.level}${e.rankTitle ? ` · ${e.rankTitle}` : ''}` : '')}
        />
      )}
    </>
  );
}

export default function LeaderboardScreen() {
  const [params, setParams] = useSearchParams();
  const boardId = BOARDS.some((b) => b.id === params.get('board')) ? params.get('board') : DEFAULT_BOARD;
  const current = BOARDS.find((b) => b.id === boardId);
  const [loaded, setLoaded] = useState({ id: null, board: null, error: null });

  const load = useCallback(async () => {
    setLoaded({ id: boardId, board: null, error: null });
    try {
      const board = await current.load();
      setLoaded((s) => (s.id === boardId ? { ...s, board } : s));
    } catch (error) {
      setLoaded((s) => (s.id === boardId ? { ...s, error } : s));
    }
  }, [boardId, current]);

  useEffect(() => {
    load();
  }, [load]);

  const { board, error } = loaded.id === boardId ? loaded : { board: null, error: null };
  const pick = (id) => setParams(id === DEFAULT_BOARD ? {} : { board: id }, { replace: true });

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

      <div className="board-tabs" role="tablist" aria-label="Leaderboards">
        {BOARDS.map((b) => (
          <button
            key={b.id}
            type="button"
            role="tab"
            id={`tab-${b.id}`}
            aria-selected={b.id === boardId}
            aria-controls="board-panel"
            className={`board-tabs__tab${b.id === boardId ? ' is-on' : ''}`}
            onClick={() => pick(b.id)}
          >
            {b.tab}
          </button>
        ))}
      </div>

      <div id="board-panel" role="tabpanel" aria-labelledby={`tab-${boardId}`} className="board-panel">
        <p className="subtitle">{subtitle(boardId, board)}</p>
        {isAccountRequired(error) ? (
          <AccountPrompt
            from={`/leaderboard${boardId === DEFAULT_BOARD ? '' : `?board=${boardId}`}`}
            title={boardId === 'points' ? 'Sign up to get on the leaderboard' : 'Sign up to save your stars'}
            text="The leaderboards rank players with an account. Sign up and your guest scores come with you."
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
          <BoardBody boardId={boardId} board={board} />
        )}
      </div>

      <div className="grow" />
      <Link className="btn btn--block" to="/">
        Back to Home
      </Link>
    </main>
  );
}
