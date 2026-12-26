import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { createRoom, joinRoom } from '../api/rooms';
import { fetchDaily } from '../api/daily';
import { claimDailyCoins, fetchCoins } from '../api/coins';
import Avatar from '../components/Avatar';
import BottomSheet from '../components/BottomSheet';
import RejoinCard from '../components/RejoinCard';
import { HeaderControls } from '../components/TopBar';
import DailyCard, { useDaily } from '../daily/DailyCard';
import CompetitionLine, { fetchCompetitionLine } from '../competition/CompetitionLine';
import HostMatchForm from '../multiplayer/HostMatchForm';
import StatsRow from '../home/StatsRow';
import { CoinsSheet, HostNeedsAccount, LevelSheet } from '../home/HomeSheets';
import { sound } from '../sound/sound';

/** The server calls Home makes. Tests pass fakes. */
export const homeApi = {
  daily: () => fetchDaily(),
  wallet: () => fetchCoins(),
  claim: () => claimDailyCoins(),
};

const cleanCode = (value) => value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

/** "Ada" from "Ada Lovelace". */
const firstName = (name) => String(name ?? '').trim().split(/\s+/)[0] || 'player';

/** Coins (accounts only): the wallet, loaded once, and today's Collect. */
function useWallet(api, enabled) {
  const [wallet, setWallet] = useState(null);
  const [collecting, setCollecting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    api.wallet().then(
      (w) => live && setWallet(w),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [api, enabled]);

  const collect = async () => {
    setCollecting(true);
    setError(null);
    try {
      const next = await api.claim();
      setWallet(next);
      if (next.earned > 0) sound.play('correct');
      return next;
    } catch (err) {
      setError(err?.message || 'Could not collect your coins.');
      return null;
    } finally {
      setCollecting(false);
    }
  };

  return { wallet, collecting, error, collect };
}

/**
 * Home, for accounts and guests: header, stats (accounts only), today's
 * puzzle, then the three ways to play. Hosting and joining open in sheets.
 */
export default function HomeScreen({ api = homeApi }) {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();
  const account = Boolean(user) && !user.is_guest;
  const isAdmin = Boolean(user?.is_admin);
  const day = useDaily(api.daily);
  const coins = useWallet(api, account);
  const [sheet, setSheet] = useState(null); // 'level' | 'coins' | 'host' | 'join' | null
  const close = useCallback(() => setSheet(null), []);

  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(null); // 'create' | 'join' | null
  const [error, setError] = useState(null);
  const [createError, setCreateError] = useState(null);

  const collect = async () => {
    const next = await coins.collect();
    if (next) updateUser({ coins: next.coins });
  };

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

  const streak = account && day?.streak ? day.streak.current : null;

  return (
    <main className="app home">
      <header className="home-head">
        <div className="home-head__who">
          {user && <Avatar id={user.id} name={user.name} />}
          <span className="home-head__name">Hi, {firstName(user?.name)}</span>
        </div>
        <HeaderControls />
      </header>

      {account ? (
        <StatsRow
          xp={user.xp}
          wallet={coins.wallet}
          streak={streak}
          collecting={coins.collecting}
          onLevel={() => setSheet('level')}
          onCoins={() => setSheet('coins')}
          onCollect={collect}
        />
      ) : (
        <p className="home-guest">
          <Link to="/signup" state={{ from: '/' }}>
            Sign up
          </Link>{' '}
          to save your stars, coins and streak.
        </p>
      )}

      {user && <RejoinCard userId={user.id} />}
      <DailyCard day={day} />
      <CompetitionLine load={fetchCompetitionLine} />

      <nav className="home-play" aria-label="Play">
        <Link className="btn btn--yellow btn--block" to="/solo">
          <span aria-hidden="true">🧩 </span>Play solo
        </Link>
        <button type="button" className="btn btn--green btn--block" onClick={() => setSheet('host')}>
          <span aria-hidden="true">🎮 </span>Host a match
        </button>
        {account ? (
          <button type="button" className="btn btn--blue btn--block" onClick={() => setSheet('join')}>
            <span aria-hidden="true">🔢 </span>Join with code
          </button>
        ) : (
          // A guest's join needs a name too: the join screen has both.
          <Link className="btn btn--blue btn--block" to="/join">
            <span aria-hidden="true">🔢 </span>Join with code
          </Link>
        )}
      </nav>

      <div className="grow" />
      <footer className="home-foot">
        <Link className="link-btn" to="/leaderboard">
          <span aria-hidden="true">🏆 </span>Leaderboard
        </Link>
        <Link className="link-btn" to="/competitions">
          <span aria-hidden="true">🏅 </span>Competitions
        </Link>
        <Link className="link-btn" to="/practice">
          <span aria-hidden="true">📥 </span>Offline practice
        </Link>
        {isAdmin && (
          <Link className="link-btn" to="/admin">
            Admin
          </Link>
        )}
      </footer>

      {account && <LevelSheet open={sheet === 'level'} onClose={close} xp={user.xp} />}
      {account && (
        <CoinsSheet open={sheet === 'coins'} onClose={close} wallet={coins.wallet} collecting={coins.collecting} onCollect={collect} error={coins.error} />
      )}

      {account ? (
        <BottomSheet open={sheet === 'host'} onClose={close} title="Host a match" dark>
          <p className="sheet__note">Up to 20 players join with your code and race on the same puzzles.</p>
          <section aria-label="Create a room">
            <HostMatchForm
              isAdmin={isAdmin}
              busy={busy !== null}
              error={createError}
              onCreate={(settings) => run('create', () => createRoom(settings))}
            />
          </section>
        </BottomSheet>
      ) : (
        <HostNeedsAccount open={sheet === 'host'} onClose={close} />
      )}

      {account && (
        <BottomSheet open={sheet === 'join'} onClose={close} title="Join with code">
          <form className="form" onSubmit={join} aria-label="Join a room">
            <div className="join-row">
              <label className="field">
                <span className="label">Room code</span>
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
        </BottomSheet>
      )}
    </main>
  );
}
