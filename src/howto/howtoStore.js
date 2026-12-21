// The "How to play" dialog: one per app, opened from the header, the lobby or
// right after joining a room. The "Don't show again" choice is kept in localStorage.
const HIDE_KEY = 'rebus.howto.hide';

let state = { open: false, offerHide: false };
const listeners = new Set();
const set = (next) => {
  state = next;
  listeners.forEach((fn) => fn());
};

export const howTo = {
  get: () => state,
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  /** offerHide: show the "Don't show again" box (the after-joining prompt). */
  open: ({ offerHide = false } = {}) => set({ open: true, offerHide }),
  close: () => state.open && set({ open: false, offerHide: false }),
  /** True once the player ticked "Don't show again". */
  isHidden() {
    try {
      return localStorage.getItem(HIDE_KEY) === '1';
    } catch {
      return false;
    }
  },
  setHidden(hidden) {
    try {
      if (hidden) localStorage.setItem(HIDE_KEY, '1');
      else localStorage.removeItem(HIDE_KEY);
    } catch {
      // storage disabled: it shows again next time
    }
  },
};
