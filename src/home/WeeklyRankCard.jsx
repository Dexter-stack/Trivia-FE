import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { fetchXpLeaderboard } from '../api/leaderboard';
import { fmt } from '../ui/look';

/** This week's star board, for the card (the server caches it for 60 s). Tests mock it in src/test/setup.js. */
export const fetchWeeklyRank = () => fetchXpLeaderboard('weekly');

const stars = (n) => `${fmt(n)} ${n === 1 ? 'star' : 'stars'}`;

/**
 * Home: the player's rank on this week's star board and the stars needed to
 * pass the next player. Tapping it opens that board. With no rank yet it
 * says how to get one. Guests (the board is accounts only) get a sign-up
 * line instead; if the board can't load the card stays hidden.
 */
export default function WeeklyRankCard({ guest = false, load = fetchWeeklyRank }) {
  const [me, setMe] = useState(undefined); // undefined: loading or failed; null: not ranked

  useEffect(() => {
    if (guest) return undefined;
    let live = true;
    load().then(
      (board) => live && setMe(board?.me ?? null),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [guest, load]);

  if (guest) {
    return (
      <Link className="card rank-card" to="/signup" state={{ from: '/' }}>
        <span className="rank-card__icon" aria-hidden="true">
          🏆
        </span>
        <span className="rank-card__text">
          <span className="rank-card__title">Sign up to get a weekly rank</span>
          <span className="rank-card__sub">Your guest scores come with you</span>
        </span>
        <span className="rank-card__go" aria-hidden="true">
          ›
        </span>
      </Link>
    );
  }

  if (me === undefined) return null;

  const ranked = me?.rank != null;
  const title = ranked ? `#${me.rank} this week` : "Play a game to join this week's board";
  const sub = !ranked ? null : me.next ? `${stars(me.next.gap)} to pass ${me.next.name}` : "You're on top!";

  return (
    <Link className="card rank-card" to="/leaderboard?board=weekly" aria-label={`${title}.${sub ? ` ${sub}.` : ''} Open the leaderboard`}>
      <span className="rank-card__icon" aria-hidden="true">
        🏆
      </span>
      <span className="rank-card__text">
        <span className="rank-card__title">{title}</span>
        {sub && <span className="rank-card__sub">{sub}</span>}
      </span>
      <span className="rank-card__go" aria-hidden="true">
        ›
      </span>
    </Link>
  );
}
