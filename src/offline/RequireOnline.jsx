import { Link } from 'react-router';
import { useOnline } from './useOnline';

/** Screens that need the server (daily, boards, rooms, challenges, solo) say so offline instead of failing. */
export default function RequireOnline({ what, children }) {
  const online = useOnline();
  if (online) return children;

  return (
    <main className="app">
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      <section className="card needs-connection" role="alert">
        <p className="needs-connection__icon" aria-hidden="true">
          📴
        </p>
        <h2 className="title">This needs a connection</h2>
        <p className="subtitle">{what} works when you're back online. Offline practice works now.</p>
        <Link className="btn btn--green btn--big btn--block" to="/practice">
          Play offline practice
        </Link>
      </section>
      <div className="grow" />
      <Link className="btn btn--block" to="/">
        Back to Home
      </Link>
    </main>
  );
}
