import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { isSafeToUpdate } from './freshness';

const CHECK_EVERY_MS = 30 * 60 * 1000;

/**
 * Registers the service worker (production builds) and keeps the app current.
 * It looks for a new version when the app comes back to the screen and every
 * 30 minutes. A new version is applied by itself on calm screens (Home,
 * Leaderboard, Profile, the game lists); during a game, a daily puzzle or a
 * form it offers Reload instead, and applies itself once the player leaves.
 */
export default function UpdateToast() {
  const { pathname, search } = useLocation();
  // Bumped when the app comes back to the screen, to re-check whether it's a calm moment.
  const [shownAt, setShownAt] = useState(0);
  // "Later" only hides the toast: the update still applies itself on the next calm screen.
  const [dismissed, setDismissed] = useState(false);
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => {
        if (navigator.onLine !== false) registration.update().catch(() => {});
      };
      setInterval(check, CHECK_EVERY_MS);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
  });

  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && setShownAt(Date.now());
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  const safe = needRefresh && isSafeToUpdate(pathname, search);
  useEffect(() => {
    if (safe) updateServiceWorker(true);
  }, [safe, shownAt, updateServiceWorker]);

  if (!needRefresh || safe || dismissed) return null;

  return (
    <div className="update-toast card" role="status">
      <span>A new version is ready.</span>
      <button type="button" className="btn btn--green btn--small" onClick={() => updateServiceWorker(true)}>
        Reload
      </button>
      <button type="button" className="link-btn link-btn--ink" onClick={() => setDismissed(true)}>
        Later
      </button>
    </div>
  );
}
