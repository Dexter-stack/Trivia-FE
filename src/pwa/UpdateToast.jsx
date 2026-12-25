import { useRegisterSW } from 'virtual:pwa-register/react';

/**
 * Registers the service worker (production builds) and offers a reload
 * when a new version is ready, so a player is never stuck on an old app.
 */
export default function UpdateToast() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div className="update-toast card" role="status">
      <span>A new version is ready.</span>
      <button type="button" className="btn btn--green btn--small" onClick={() => updateServiceWorker(true)}>
        Reload
      </button>
      <button type="button" className="link-btn link-btn--ink" onClick={() => setNeedRefresh(false)}>
        Later
      </button>
    </div>
  );
}
