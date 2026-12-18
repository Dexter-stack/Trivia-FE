// The Sanctum API token. Kept in localStorage so a refresh keeps you signed in;
// cleared on logout and whenever the API answers 401.
const KEY = 'rebus.token';

function storage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // storage disabled (private mode, sandboxed iframe)
  }
}

let token = storage()?.getItem(KEY) || null;

export const getToken = () => token;

export function setToken(value) {
  token = value || null;
  const store = storage();
  if (!store) return;
  if (token) store.setItem(KEY, token);
  else store.removeItem(KEY);
}
