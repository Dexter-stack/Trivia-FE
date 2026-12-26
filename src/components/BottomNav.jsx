import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router';
import { useAuth } from '../auth/AuthContext';

const TABS = [
  { to: '/', label: 'Home', icon: '🏠' },
  { to: '/leaderboard', label: 'Leaderboard', icon: '🏆' },
  { to: '/profile', label: 'Profile', icon: '👤' },
];

/**
 * The screens with the bottom bar: Home, the leaderboard and Profile. Every
 * other screen (games, rooms, the daily, challenges, admin) goes without it,
 * so it never covers a game. "/?pin=CODE" is the join form, not Home.
 */
export function isTabScreen(pathname, search = '') {
  if (pathname === '/') return !new URLSearchParams(search).has('pin');
  return pathname === '/leaderboard' || pathname === '/profile';
}

/**
 * The fixed bottom bar for signed-in players (accounts and guests). It sits
 * above the phone's home indicator (safe area) and marks <body> with
 * `has-tabs`, so the page leaves room for it.
 */
export default function BottomNav() {
  const { pathname, search } = useLocation();
  const { status } = useAuth();
  const shown = status === 'authed' && isTabScreen(pathname, search);

  useEffect(() => {
    if (!shown) return undefined;
    document.body.classList.add('has-tabs');
    return () => document.body.classList.remove('has-tabs');
  }, [shown]);

  if (!shown) return null;
  return (
    <nav className="bottom-nav" aria-label="Main">
      {TABS.map((t) => (
        <NavLink key={t.to} to={t.to} end className={({ isActive }) => `bottom-nav__tab${isActive ? ' is-on' : ''}`}>
          <span className="bottom-nav__icon" aria-hidden="true">
            {t.icon}
          </span>
          <span className="bottom-nav__label">{t.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
