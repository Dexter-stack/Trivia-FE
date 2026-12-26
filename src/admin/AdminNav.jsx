import { Link, NavLink } from 'react-router';

const TABS = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/puzzles', label: 'Puzzles' },
  { to: '/admin/daily', label: 'Daily' },
  { to: '/admin/players', label: 'Players' },
  { to: '/admin/reports', label: 'Reports' },
  { to: '/admin/competitions', label: 'Competitions' },
  { to: '/admin/groups', label: 'Groups' },
  { to: '/admin/sponsored', label: 'Sponsored' },
  { to: '/admin/brands', label: 'Brands' },
  { to: '/admin/log', label: 'Log' },
];

/** The admin area's header: back to Home, the page title and the tabs (they scroll sideways on a phone). */
export default function AdminNav({ title, action = null }) {
  return (
    <>
      <div className="home-top">
        <Link to="/" className="icon-btn" aria-label="Home">
          ←
        </Link>
        <p className="brand">[ ADMIN ]</p>
        <span className="icon-btn icon-btn--ghost" aria-hidden="true" />
      </div>
      <nav className="admin-tabs" aria-label="Admin">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => `admin-tab${isActive ? ' is-active' : ''}`}>
            {t.label}
          </NavLink>
        ))}
      </nav>
      <div className="section-head">
        <h1 className="title">{title}</h1>
        {action}
      </div>
    </>
  );
}
