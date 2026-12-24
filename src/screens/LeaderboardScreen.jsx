import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { fetchLeaderboard, fetchXpLeaderboard, saveMyState } from '../api/leaderboard';
import { isAccountRequired } from '../api/client';
import AccountPrompt from '../components/AccountPrompt';
import Avatar from '../components/Avatar';
import { STATES, stateName } from '../leaderboard/states';
import { fmt, ordinal } from '../ui/look';

const BOARDS = [
  { id: 'today', tab: 'Today' },
  { id: 'weekly', tab: 'This week' },
  { id: 'all-time', tab: 'All time' },
  { id: 'points', tab: 'Points' },
];
const DEFAULT_BOARD = 'weekly';
const SCOPES = [
  { id: 'everyone', label: 'Everyone' },
  { id: 'state', label: 'My state' },
  { id: 'friends', label: 'Friends' },
];

const count = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
const statsLine = (e) => `${count(e.wins, 'win', 'wins')} · ${count(e.matchesPlayed, 'match', 'matches')}`;

/** "Mon 23:00": when a board resets, in the visitor's own time. */
const resetTime = (ms, withDay) =>
  new Date(ms).toLocaleString(undefined, withDay ? { weekday: 'short', hour: '2-digit', minute: '2-digit' } : { hour: '2-digit', minute: '2-digit' });

function subtitle(boardId, board) {
  if (boardId === 'points') return 'All-time points from finished ranked matches';
  if (boardId === 'all-time') return 'All the stars earned in ranked games, ever';
  const when = boardId === 'today' ? 'today' : 'this week';
  return board?.resetsAt ? `Stars earned ${when} · resets ${resetTime(board.resetsAt, boardId === 'weekly')}` : `Stars earned ${when}`;
}

/** "120 stars to pass Ada", "You're on top!" */
function gapLine(me, unit) {
  if (me.next) return `${count(me.next.gap, unit, `${unit}s`)} to pass ${me.next.name}`;
  return "You're on top!";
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
  if (!me) return <Unranked text="Finish a ranked match to get on the board." />;
  return (
    <section className="card me-card" aria-label="Your rank">
      <Avatar id={me.id} name={me.name} large />
      <div className="me-card__text">
        <p className="me-card__title">You&apos;re {ordinal(me.rank)}</p>
        <p className="me-card__sub">{gapLine(me, 'point')}</p>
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

function XpRank({ me, boardId, scope, state }) {
  if (!me || me.rank == null) {
    if (me && me.inScope === false) return <Unranked text={`Only players from ${stateName(state) ?? 'this state'} are on this board.`} />;
    const when = boardId === 'today' ? ' today' : boardId === 'weekly' ? ' this week' : '';
    return <Unranked text={`Earn stars${when} to get on the board.`} />;
  }
  return (
    <section className="card me-card" aria-label="Your rank">
      <Avatar id={me.id} name={me.name} large />
      <div className="me-card__text">
        <p className="me-card__title">
          You&apos;re {ordinal(me.rank)}
          {scope === 'friends' ? ' among friends' : scope === 'state' ? ` in ${stateName(state)}` : ''}
        </p>
        <p className="me-card__sub">{gapLine(me, 'star')}</p>
        {me.level != null && <p className="me-card__sub">Level {me.level}{me.rankTitle ? ` · ${me.rankTitle}` : ''}</p>}
      </div>
      <span className="pill pill--dark" aria-label={`${me.xp} stars`}>
        ⭐ {fmt(me.xp)}
      </span>
    </section>
  );
}

/** The list. The player's own row is highlighted and carries the gap line ("120 stars to pass Ada"). */
function Rows({ entries, meId, score, sub, gap = null }) {
  return (
    <section aria-label="Top players">
      <ol className="board">
        {entries.map((e) => (
          <li key={e.id} className={e.id === meId ? 'is-me' : undefined} aria-current={e.id === meId ? 'true' : undefined}>
            <span className={`rank${e.rank <= 3 ? ` rank--${e.rank}` : ''}`}>{e.rank}</span>
            <Avatar id={e.id} name={e.name} />
            <span className="board__name">
              {e.name}
              {e.id === meId && ' (you)'}
              <small className="board__sub">{sub(e)}</small>
              {e.id === meId && gap && <small className="board__gap">{gap}</small>}
            </span>
            <span className="board__score">{score(e)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The friends board with only the player: invite someone through a challenge link (made after a game). */
function LonelyFriends() {
  return (
    <div className="board-empty">
      <p className="screen-message">Play a room or a challenge with someone to see them here.</p>
      <Link className="btn btn--green" to="/solo" state={{ challenge: true }}>
        <span aria-hidden="true">🧩 </span>Challenge a friend
      </Link>
    </div>
  );
}

/** Which state's board to show, and setting your own (no location is ever read). */
function StatePicker({ viewing, mine, onView, onSave }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSave(viewing);
    } catch (err) {
      setError(err?.errors?.state?.[0] ?? err?.message ?? 'Could not save your state.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card state-picker">
      <label className="field">
        <span>{mine ? 'State' : 'Pick your state'}</span>
        <select value={viewing ?? ''} onChange={(e) => onView(e.target.value || null)}>
          <option value="">Choose a state…</option>
          {STATES.map((s) => (
            <option key={s.key} value={s.key}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      {viewing && viewing !== mine && (
        <button type="button" className="btn btn--green btn--small" onClick={save} disabled={busy}>
          {busy ? 'Saving…' : `Set ${stateName(viewing)} as my state`}
        </button>
      )}
      {mine && viewing === mine && <p className="state-picker__note">Your state: {stateName(mine)}</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function BoardBody({ boardId, board, scope, state }) {
  const { user } = useAuth();
  // In the list already: highlight the row instead of the big rank card.
  const listed = user != null && board.entries.some((e) => e.id === user.id);
  if (boardId === 'points') {
    return (
      <>
        {!listed && <PointsRank me={board.me} />}
        {board.entries.length === 0 ? (
          <p className="screen-message">No finished matches yet. Play one to get on the board!</p>
        ) : (
          <Rows
            entries={board.entries}
            meId={user?.id}
            score={(e) => fmt(e.totalPoints)}
            sub={statsLine}
            gap={listed && board.me ? gapLine(board.me, 'point') : null}
          />
        )}
      </>
    );
  }

  const others = board.entries.filter((e) => e.id !== user?.id);
  const lonely = scope === 'friends' && others.length === 0;
  let empty = null;
  if (!lonely && board.entries.length === 0) {
    const where = scope === 'state' ? ` in ${stateName(state)}` : '';
    empty =
      boardId === 'today'
        ? `Nobody${where} has earned stars today yet. Play to top the board!`
        : boardId === 'weekly'
          ? `Nobody${where} has earned stars this week yet. Play a match to top the board!`
          : `No stars earned${where} yet. Play a match to get on the board!`;
  }

  return (
    <>
      {!listed && <XpRank me={board.me} boardId={boardId} scope={scope} state={state} />}
      {board.entries.length > 0 && (
        <Rows
          entries={board.entries}
          meId={user?.id}
          score={(e) => `⭐ ${fmt(e.xp)}`}
          sub={(e) => (e.level != null ? `Level ${e.level}${e.rankTitle ? ` · ${e.rankTitle}` : ''}` : '')}
          gap={listed && board.me?.rank != null ? gapLine(board.me, 'star') : null}
        />
      )}
      {lonely && <LonelyFriends />}
      {empty && <p className="screen-message">{empty}</p>}
    </>
  );
}

export default function LeaderboardScreen() {
  const { user, updateUser } = useAuth();
  const [params, setParams] = useSearchParams();
  const boardId = BOARDS.some((b) => b.id === params.get('board')) ? params.get('board') : DEFAULT_BOARD;
  const stars = boardId !== 'points';
  const scope = stars && SCOPES.some((s) => s.id === params.get('scope')) ? params.get('scope') : 'everyone';
  // The state board shown: ?state=, else your own.
  const viewing = scope === 'state' ? (STATES.some((s) => s.key === params.get('state')) ? params.get('state') : (user?.state ?? null)) : null;
  const key = `${boardId}:${scope}:${viewing ?? ''}`;
  const [loaded, setLoaded] = useState({ key: null, board: null, error: null });

  const load = useCallback(async () => {
    setLoaded({ key, board: null, error: null });
    if (scope === 'state' && !viewing && !user?.is_guest) return; // pick a state first (guests get the sign-up prompt)
    try {
      const board = stars
        ? await fetchXpLeaderboard(boardId, scope === 'friends' ? { friends: true } : { state: viewing })
        : await fetchLeaderboard();
      setLoaded((s) => (s.key === key ? { ...s, board } : s));
    } catch (error) {
      setLoaded((s) => (s.key === key ? { ...s, error } : s));
    }
  }, [key, boardId, scope, viewing, stars, user?.is_guest]);

  useEffect(() => {
    load();
  }, [load]);

  const { board, error } = loaded.key === key ? loaded : { board: null, error: null };
  const go = (next) => {
    const merged = { board: boardId, scope, state: params.get('state'), ...next };
    const query = {};
    if (merged.board !== DEFAULT_BOARD) query.board = merged.board;
    if (merged.board !== 'points' && merged.scope !== 'everyone') query.scope = merged.scope;
    if (query.scope === 'state' && merged.state) query.state = merged.state;
    setParams(query, { replace: true });
  };
  const saveState = async (state) => {
    const saved = await saveMyState(state);
    updateUser({ state: saved?.state ?? state });
    go({ state: null });
  };
  const from = `/leaderboard${params.toString() ? `?${params}` : ''}`;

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
            onClick={() => go({ board: b.id })}
          >
            {b.tab}
          </button>
        ))}
      </div>

      <div id="board-panel" role="tabpanel" aria-labelledby={`tab-${boardId}`} className="board-panel">
        {stars && !isAccountRequired(error) && (
          <div className="board-scopes" role="group" aria-label="Show">
            {SCOPES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={s.id === scope}
                className={`board-scopes__btn${s.id === scope ? ' is-on' : ''}`}
                onClick={() => go({ scope: s.id, state: null })}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
        {scope === 'state' && user && !user.is_guest && (
          <StatePicker viewing={viewing} mine={user.state ?? null} onView={(state) => go({ state })} onSave={saveState} />
        )}
        <p className="subtitle">{subtitle(boardId, board)}</p>
        {isAccountRequired(error) ? (
          <AccountPrompt
            from={from}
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
        ) : scope === 'state' && !viewing && !user?.is_guest ? (
          <p className="screen-message">Pick a state to see its board.</p>
        ) : !board ? (
          <p className="screen-message" role="status">
            Loading leaderboard…
          </p>
        ) : (
          <BoardBody boardId={boardId} board={board} scope={scope} state={viewing} />
        )}
      </div>

      <div className="grow" />
      <Link className="btn btn--block" to="/">
        Back to Home
      </Link>
    </main>
  );
}
