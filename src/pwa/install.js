// "Install the app": Chrome (Android and desktop) fires beforeinstallprompt
// once it decides the site can be installed; we keep the event and show our
// own button. iPhone has no such event, so it gets instructions instead.
import { useSyncExternalStore } from 'react';

let deferred = null;
const listeners = new Set();
const notify = () => listeners.forEach((l) => l());

/** Call once at start-up, before the browser fires the event. */
export function captureInstallPrompt() {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    notify();
  });
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Already running as an installed app. */
export function isStandalone() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

export function isIos() {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** { canPrompt, ios, installed, install() } */
export function useInstall() {
  const event = useSyncExternalStore(subscribe, () => deferred, () => null);
  return {
    canPrompt: event != null,
    ios: isIos(),
    installed: isStandalone(),
    install: async () => {
      if (!deferred) return false;
      const e = deferred;
      deferred = null;
      notify();
      await e.prompt();
      const choice = await e.userChoice;
      return choice?.outcome === 'accepted';
    },
  };
}

/** Tests: pretend the browser offered (or withdrew) the prompt. */
export function setDeferredPromptForTest(event) {
  deferred = event;
  notify();
}
