import { lazy } from 'react';

/**
 * Keeping phones on the current version of the app.
 *
 * After a deploy, a phone may still run the old version (its service worker
 * serves the saved copy). Screens that aren't saved offline (rooms,
 * competitions, sponsored games, leaderboard, admin) then fail to load: the
 * old file names are gone from the server. These helpers switch the phone to
 * the new version and reload, once, instead of leaving a broken screen.
 */

const RELOAD_KEY = 'rebus.updateReload';
// A second failure this soon after reloading is a real network problem, not
// an old version: don't reload again (no loops).
const RELOAD_GUARD_MS = 60_000;

/** True for the errors a browser gives when a screen's file can't be loaded. */
export function isStaleBuildError(err) {
  const message = String(err?.message ?? err ?? '');
  return /dynamically imported module|Importing a module script failed|Unable to preload CSS|module script.*MIME type|Failed to load module script/i.test(message);
}

/** Claims the one reload; false if the app already reloaded for this a moment ago. */
export function claimReload(now = Date.now(), storage = globalThis.sessionStorage) {
  try {
    const last = Number(storage?.getItem(RELOAD_KEY) ?? 0);
    if (last && now - last < RELOAD_GUARD_MS) return false;
    storage?.setItem(RELOAD_KEY, String(now));
  } catch {
    // Storage blocked (private mode): reloading once is still better than a broken screen.
  }
  return true;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Resolves when the worker reaches `state` (or fails), or after `ms`. */
function whenState(worker, state, ms) {
  if (!worker || worker.state === state) return Promise.resolve();
  return Promise.race([
    new Promise((resolve) => {
      const onChange = () => {
        if (worker.state === state || worker.state === 'redundant') {
          worker.removeEventListener('statechange', onChange);
          resolve();
        }
      };
      worker.addEventListener('statechange', onChange);
    }),
    wait(ms),
  ]);
}

/**
 * Fetches the new version, makes it the active one and reloads. A plain
 * reload isn't enough: while the old service worker is in charge it would
 * serve the old version again.
 */
export async function switchToLatest({ sw = globalThis.navigator?.serviceWorker, reload = () => window.location.reload() } = {}) {
  try {
    const reg = await sw?.getRegistration?.();
    if (reg) {
      await reg.update().catch(() => {});
      await whenState(reg.installing, 'installed', 15_000);
      if (reg.waiting) {
        const switched = new Promise((resolve) => sw.addEventListener('controllerchange', resolve, { once: true }));
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        await Promise.race([switched, wait(5_000)]);
      }
    }
  } catch {
    // Fall through: the reload alone may still get the new version.
  }
  reload();
}

/** The one place a stale-version failure is handled: true when it's reloading. */
export function recoverFromStaleBuild(err, deps) {
  if (!isStaleBuildError(err) || !claimReload()) return false;
  switchToLatest(deps);
  return true;
}

/** Vite's own signal that a screen's files failed to load (main.jsx installs it once). */
export function installStaleBuildRecovery(target = window) {
  target.addEventListener('vite:preloadError', (event) => {
    // Every Vite load failure is a missing file: treat it as an old version.
    if (claimReload()) {
      event.preventDefault();
      switchToLatest();
    }
  });
}

/** React.lazy that switches to the new version instead of failing when the screen's file is gone. */
export function lazyScreen(load) {
  return lazy(() =>
    load().catch((err) => {
      // Keep showing "Loading…" while the new version loads.
      if (recoverFromStaleBuild(err)) return new Promise(() => {});
      throw err;
    }),
  );
}

// Screens where reloading loses nothing: no game, form or timer in progress.
const SAFE_PATHS = new Set(['/', '/leaderboard', '/profile', '/sponsored', '/competitions']);

/** Whether a waiting update may be applied right now without interrupting the player. */
export function isSafeToUpdate(pathname, search = '', doc = globalThis.document) {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (!SAFE_PATHS.has(path)) return false;
  if (path === '/' && new URLSearchParams(search).has('pin')) return false; // the join form
  // A sheet or dialog may hold a half-filled form (e.g. Host a match).
  return !doc?.querySelector?.('[role="dialog"]');
}
