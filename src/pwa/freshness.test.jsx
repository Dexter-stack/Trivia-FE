import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router';
import { Suspense } from 'react';
import { claimReload, installStaleBuildRecovery, isSafeToUpdate, isStaleBuildError, lazyScreen, switchToLatest } from './freshness';

const sw = vi.hoisted(() => ({ needRefresh: false, update: null, registration: null }));
vi.mock('virtual:pwa-register/react', async () => {
  const { useState } = await import('react');
  return {
    useRegisterSW(options) {
      const needRefresh = useState(sw.needRefresh);
      if (sw.registration && !sw.registered) {
        sw.registered = true;
        options?.onRegisteredSW?.('/sw.js', sw.registration);
      }
      return { needRefresh, offlineReady: useState(false), updateServiceWorker: sw.update };
    },
  };
});
const { default: UpdateToast } = await import('./UpdateToast');

beforeEach(() => {
  sessionStorage.clear();
  sw.needRefresh = false;
  sw.update = vi.fn().mockResolvedValue(undefined);
  sw.registration = null;
  sw.registered = false;
});
afterEach(() => vi.useRealTimers());

describe('telling an old version from other failures', () => {
  it('recognises the browsers\' "file is gone" errors and nothing else', () => {
    expect(isStaleBuildError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/RoomScreen-abc.js'))).toBe(true);
    expect(isStaleBuildError(new TypeError('Importing a module script failed.'))).toBe(true); // Safari
    expect(isStaleBuildError(new Error('error loading dynamically imported module'))).toBe(true); // Firefox
    expect(isStaleBuildError(new Error('Unable to preload CSS for /assets/a.css'))).toBe(true);
    expect(isStaleBuildError(new Error('Cannot read properties of undefined'))).toBe(false);
    expect(isStaleBuildError(undefined)).toBe(false);
  });

  it('reloads once, never in a loop', () => {
    const now = 1_000_000;
    expect(claimReload(now)).toBe(true);
    expect(claimReload(now + 5_000)).toBe(false);
    expect(claimReload(now + 61_000)).toBe(true);
  });
});

describe('switching to the new version', () => {
  it('activates the waiting version before reloading', async () => {
    const listeners = {};
    const waiting = { postMessage: vi.fn(() => listeners.controllerchange?.()) };
    const reg = { update: vi.fn().mockResolvedValue(undefined), installing: null, waiting };
    const container = {
      getRegistration: vi.fn().mockResolvedValue(reg),
      addEventListener: (type, fn) => {
        listeners[type] = fn;
      },
    };
    const reload = vi.fn();
    await switchToLatest({ sw: container, reload });
    expect(reg.update).toHaveBeenCalled();
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('still reloads without a service worker', async () => {
    const reload = vi.fn();
    await switchToLatest({ sw: undefined, reload });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('handles Vite\'s load-failure signal once', () => {
    const target = new EventTarget();
    installStaleBuildRecovery(target);
    const first = new Event('vite:preloadError', { cancelable: true });
    target.dispatchEvent(first);
    expect(first.defaultPrevented).toBe(true); // handled: reloading
    const second = new Event('vite:preloadError', { cancelable: true });
    target.dispatchEvent(second);
    expect(second.defaultPrevented).toBe(false); // a real problem: shown as an error
  });

  it('keeps "Loading…" up instead of failing when a screen\'s file is gone', async () => {
    const Screen = lazyScreen(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module: /assets/Gone.js')));
    render(
      <Suspense fallback={<p>Loading…</p>}>
        <Screen />
      </Suspense>,
    );
    await act(() => Promise.resolve());
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    expect(sessionStorage.getItem('rebus.updateReload')).not.toBeNull();
  });
});

describe('when an update applies itself', () => {
  it('only on calm screens with no sheet open', () => {
    expect(isSafeToUpdate('/')).toBe(true);
    expect(isSafeToUpdate('/leaderboard')).toBe(true);
    expect(isSafeToUpdate('/sponsored/')).toBe(true);
    expect(isSafeToUpdate('/', '?pin=ABC234')).toBe(false);
    for (const path of ['/room/ABC234', '/solo', '/daily', '/c/XYZ', '/sponsored/ACME234567', '/competitions/AB12', '/practice', '/admin/sponsored/3', '/login']) {
      expect(isSafeToUpdate(path)).toBe(false);
    }
    const doc = { querySelector: () => ({}) };
    expect(isSafeToUpdate('/', '', doc)).toBe(false);
  });

  function GoHome() {
    const navigate = useNavigate();
    return (
      <button type="button" onClick={() => navigate('/')}>
        Leave the game
      </button>
    );
  }
  const renderAt = (path) =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="*" element={<GoHome />} />
        </Routes>
        <UpdateToast />
      </MemoryRouter>,
    );

  it('applies by itself on Home, with no toast', () => {
    sw.needRefresh = true;
    renderAt('/');
    expect(sw.update).toHaveBeenCalledWith(true);
    expect(screen.queryByText('A new version is ready.')).not.toBeInTheDocument();
  });

  it('never reloads mid-game: it offers Reload, and applies once the player leaves, even after Later', async () => {
    sw.needRefresh = true;
    renderAt('/room/ABC234');
    expect(screen.getByText('A new version is ready.')).toBeInTheDocument();
    expect(sw.update).not.toHaveBeenCalled();

    await act(async () => screen.getByRole('button', { name: 'Later' }).click());
    expect(screen.queryByText('A new version is ready.')).not.toBeInTheDocument();
    expect(sw.update).not.toHaveBeenCalled();

    await act(async () => screen.getByRole('button', { name: 'Leave the game' }).click());
    expect(sw.update).toHaveBeenCalledWith(true);
  });

  it('looks for a new version when the app comes back, and every 30 minutes', () => {
    vi.useFakeTimers();
    const registration = { update: vi.fn().mockResolvedValue(undefined) };
    sw.registration = registration;
    renderAt('/');
    expect(registration.update).not.toHaveBeenCalled();

    vi.advanceTimersByTime(30 * 60 * 1000);
    expect(registration.update).toHaveBeenCalledTimes(1);

    document.dispatchEvent(new Event('visibilitychange'));
    expect(registration.update).toHaveBeenCalledTimes(2);
  });
});
