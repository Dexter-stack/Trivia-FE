// Remembers the room this browser is in, so Home can offer "Rejoin" after
// the player navigates away, closes the tab or reloads Home.
const KEY = 'rebus.room';

export function rememberRoom(code, userId) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ code, userId }));
  } catch {
    // Storage unavailable (private mode quota etc.): rejoin by code still works.
  }
}

/** The remembered room code for this user, or null. */
export function recallRoom(userId) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return saved?.code && saved.userId === userId ? saved.code : null;
  } catch {
    return null;
  }
}

export function forgetRoom(code) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (!code || saved?.code === code) localStorage.removeItem(KEY);
  } catch {
    localStorage.removeItem(KEY);
  }
}
