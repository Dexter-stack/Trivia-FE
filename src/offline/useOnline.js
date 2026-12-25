import { useSyncExternalStore } from 'react';

function subscribe(onChange) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

const read = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false);

/** Whether the browser says it has a connection (navigator.onLine, kept live). */
export function useOnline() {
  return useSyncExternalStore(subscribe, read, () => true);
}
