import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { fetchCoins } from '../api/coins';
import { fetchDaily } from '../api/daily';
import AccountPrompt from '../components/AccountPrompt';
import Avatar from '../components/Avatar';
import { fetchBadgeList } from '../home/HomeSheets';
import { LevelBar } from '../xp/XpCard';
import { fmt } from '../ui/look';

/** The server calls Profile makes. Tests pass fakes. */
export const profileApi = {
  wallet: () => fetchCoins(),
  daily: () => fetchDaily(),
  badges: () => fetchBadgeList(),
};

/** A loader's result, or null until it settles (and if it fails). */
function useLoad(load, enabled) {
  const [value, setValue] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    load().then(
      (v) => live && setValue(v),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [load, enabled]);
  return value;
}

function Stat({ value, label, extra = null }) {
  return (
    <li className="profile-stat">
      <b>{value}</b>
      <span>{label}</span>
      {extra && <span>{extra}</span>}
    </li>
  );
}

/**
 * Profile (a bottom-bar tab): who you are, your level, stars, coins, streak
 * and badges, links to competitions, sponsored games, offline practice and (admins) the admin
 * area, and Log out. Guests get the sign-up prompt in place of the stats.
 */
export default function ProfileScreen({ api = profileApi }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const account = Boolean(user) && !user.is_guest;
  const wallet = useLoad(api.wallet, account);
  const day = useLoad(api.daily, account);
  const badges = useLoad(api.badges, account) ?? [];
  const xp = user?.xp;
  const showLevel = account && xp?.eligible && xp.level != null;
  const streak = day?.streak;

  return (
    <main className="app profile">
      <section className="card profile-head" aria-label="You">
        <Avatar id={user?.id} name={user?.name} large />
        <div className="profile-head__text">
          <h1 className="profile-head__name">{user?.name}</h1>
          {!account && <p className="profile-head__sub">Playing as a guest</p>}
        </div>
      </section>

      {account ? (
        <>
          {showLevel && (
            <section className="card" aria-label="Level">
              <LevelBar level={xp.level} into={xp.into} forNext={xp.forNext} rankTitle={xp.rankTitle} />
              <p className="profile-note">
                {xp.nextRank ? (
                  <>
                    Next rank: <b>{xp.nextRank.title}</b> at level {xp.nextRank.level}
                  </>
                ) : (
                  'You hold the top rank!'
                )}
              </p>
            </section>
          )}
          <ul className="profile-stats" aria-label="Your stats">
            <Stat value={`⭐ ${fmt(xp?.total ?? 0)}`} label="stars" />
            <Stat value={wallet ? `🪙 ${fmt(wallet.coins)}` : '…'} label="coins" />
            <Stat value={streak ? `🔥 ${fmt(streak.current)}` : '…'} label="day streak" extra={streak ? `best ${fmt(streak.best)}` : null} />
          </ul>
          {badges.length > 0 && (
            <section className="card" aria-label="Badges">
              <h2 className="profile-sub">Badges</h2>
              <ul className="sheet__facts sheet__badges">
                {badges.map((b) => (
                  <li key={`${b.kind}-${b.competition}`}>{b.competition ? <Link to={`/competitions/${b.competition}`}>{b.label}</Link> : b.label}</li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <AccountPrompt
          from="/profile"
          title="Sign up to save your progress"
          text="Keep your stars, coins and daily streak, and get a rank on the leaderboards. Your guest scores come with you."
        />
      )}

      <nav className="profile-links" aria-label="More">
        <Link className="profile-link" to="/competitions">
          <span aria-hidden="true">🏅</span> Competitions
        </Link>
        <Link className="profile-link" to="/sponsored">
          <span aria-hidden="true">🎁</span> Sponsored games
        </Link>
        <Link className="profile-link" to="/practice">
          <span aria-hidden="true">📥</span> Offline practice
        </Link>
        {user?.is_admin && (
          <Link className="profile-link" to="/admin">
            <span aria-hidden="true">🛠️</span> Admin
          </Link>
        )}
      </nav>

      <button
        type="button"
        className="btn btn--panel btn--block"
        onClick={async () => {
          // To the front page, not the log-in form this page would send a signed-out visitor to.
          navigate('/', { replace: true });
          await logout();
        }}
      >
        Log out
      </button>
    </main>
  );
}
