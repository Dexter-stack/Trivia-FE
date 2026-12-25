import { Link, useLocation } from 'react-router';
import { useOnline } from './useOnline';

/** A slim strip while there is no connection, pointing to what still works. */
export default function OfflineBanner() {
  const online = useOnline();
  const { pathname } = useLocation();
  if (online) return null;

  return (
    <p className="offline-banner" role="status">
      <span aria-hidden="true">📴</span> You're offline.{' '}
      {pathname === '/practice' ? 'Practice still works.' : <Link to="/practice">Practice still works</Link>}
    </p>
  );
}
