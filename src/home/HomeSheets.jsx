import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { apiRequest } from '../api/client';
import BottomSheet from '../components/BottomSheet';
import { LevelBar } from '../xp/XpCard';
import CoinCount from '../coins/CoinCount';
import { fmt } from '../ui/look';

/** The account's badges (competition wins), loaded when the level sheet opens. */
function useBadges(open, load) {
  const [badges, setBadges] = useState([]);
  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    load()
      .then((b) => live && setBadges(b))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [open, load]);
  return badges;
}

export const fetchBadgeList = async () => (await apiRequest('/api/badges'))?.data ?? [];

/** Stars to the next level, total stars, the next rank, badges, and the star leaderboard. */
export function LevelSheet({ open, onClose, xp, loadBadges = fetchBadgeList }) {
  const badges = useBadges(open, loadBadges);
  if (!xp) return null;
  const toNext = xp.forNext != null && xp.into != null ? Math.max(0, xp.forNext - xp.into) : null;
  return (
    <BottomSheet open={open} onClose={onClose} title={`Level ${xp.level}${xp.rankTitle ? ` · ${xp.rankTitle}` : ''}`}>
      <LevelBar level={xp.level} into={xp.into} forNext={xp.forNext} rankTitle={xp.rankTitle} />
      <ul className="sheet__facts">
        {toNext != null && (
          <li>
            <b>{fmt(toNext)}</b> ⭐ stars to level {xp.level + 1}
          </li>
        )}
        <li>
          <b>{fmt(xp.total ?? 0)}</b> ⭐ stars in total
        </li>
        {xp.nextRank ? (
          <li>
            Next rank: <b>{xp.nextRank.title}</b> at level {xp.nextRank.level}
          </li>
        ) : (
          <li>You hold the top rank!</li>
        )}
      </ul>
      {badges.length > 0 && (
        <>
          <h3 className="sheet__sub">Badges</h3>
          <ul className="sheet__facts sheet__badges">
            {badges.map((b) => (
              <li key={`${b.kind}-${b.competition}`}>
                {b.competition ? (
                  <Link to={`/competitions/${b.competition}`} onClick={onClose}>
                    {b.label}
                  </Link>
                ) : (
                  b.label
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      <Link className="btn btn--blue btn--block" to="/leaderboard?board=weekly" onClick={onClose}>
        <span aria-hidden="true">🏆 </span>Star leaderboard
      </Link>
    </BottomSheet>
  );
}

/** What coins are for, how to earn them, and today's Collect. */
export function CoinsSheet({ open, onClose, wallet, collecting, onCollect, error }) {
  if (!wallet) return null;
  const { prices } = wallet;
  return (
    <BottomSheet open={open} onClose={onClose} title="Coins">
      <p className="sheet__balance">
        You have <CoinCount coins={wallet.coins} />
      </p>
      <h3 className="sheet__sub">Spend them on</h3>
      <ul className="sheet__facts">
        {prices.firstTile != null && <li>First tile in solo · 🪙{prices.firstTile}</li>}
        {prices.eliminate != null && <li>Remove a decoy in solo · 🪙{prices.eliminate}</li>}
        {prices.streakFreeze != null && <li>A streak freeze for the daily puzzle · 🪙{prices.streakFreeze}</li>}
      </ul>
      <h3 className="sheet__sub">Earn them by</h3>
      <ul className="sheet__facts">
        <li>Collecting {wallet.dailyLogin.amount} coins here every day</li>
        <li>Solving boss rounds in ranked matches</li>
        <li>Keeping your daily puzzle streak going</li>
      </ul>
      <p className="sheet__note">Coins never change your stars or your rank.</p>
      {!wallet.dailyLogin.claimedToday && (
        <button type="button" className="btn btn--yellow btn--block" onClick={onCollect} disabled={collecting}>
          {collecting ? 'Collecting…' : `Collect ${wallet.dailyLogin.amount} coins`}
        </button>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </BottomSheet>
  );
}

/** Guests can't host: the server answers 403. */
export function HostNeedsAccount({ open, onClose }) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Host a match">
      <p className="sheet__note">You need an account to host a match. Sign up and your guest scores come with you.</p>
      <Link className="btn btn--green btn--block" to="/signup" state={{ from: '/' }}>
        Sign up
      </Link>
      <Link className="link-btn link-btn--ink" to="/login" state={{ from: '/' }}>
        Log in
      </Link>
    </BottomSheet>
  );
}
