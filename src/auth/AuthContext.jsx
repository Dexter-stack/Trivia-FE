import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import * as authApi from '../api/auth';
import { setUnauthorizedHandler } from '../api/client';
import { getToken, setToken } from '../api/token';
import { disconnectEcho } from '../realtime/connection';

const AuthContext = createContext(null);

// status: checking (validating a saved token) | authed | anonymous | error
export function AuthProvider({ children }) {
  const [state, setState] = useState(() => ({
    token: getToken(),
    user: null,
    status: getToken() ? 'checking' : 'anonymous',
  }));

  const signOutLocally = useCallback((reason) => {
    setToken(null);
    disconnectEcho();
    setState({ token: null, user: null, status: 'anonymous', notice: reason === 'suspended' ? 'This account is suspended.' : null });
  }, []);
  const dismissNotice = useCallback(() => setState((s) => ({ ...s, notice: null })), []);

  useEffect(() => {
    setUnauthorizedHandler(signOutLocally);
    return () => setUnauthorizedHandler(null);
  }, [signOutLocally]);

  const verify = useCallback(async () => {
    const token = getToken();
    if (!token) return;
    setState((s) => ({ ...s, status: 'checking' }));
    try {
      const user = await authApi.fetchMe(token);
      setState({ token, user, status: 'authed' });
    } catch (err) {
      if (err?.status === 401) signOutLocally();
      else if (err?.code === 'account_suspended') signOutLocally('suspended');
      else setState((s) => ({ ...s, status: 'error' }));
    }
  }, [signOutLocally]);

  useEffect(() => {
    if (state.status === 'checking') verify();
    // Only on mount: later checks are started explicitly via retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Opened offline with a saved token: sign in again once the connection is back.
  useEffect(() => {
    if (state.status !== 'error') return undefined;
    window.addEventListener('online', verify);
    return () => window.removeEventListener('online', verify);
  }, [state.status, verify]);

  // A guest's token is its identity: send it when signing in or up so the
  // server moves the guest's scores to the account. The guest token stops
  // working afterwards, so it is replaced by the account's.
  const guestToken = state.user?.is_guest ? state.token : null;
  const signIn = useCallback(async (call) => {
    const { token, user, guest } = await call(guestToken);
    setToken(token);
    disconnectEcho(); // the socket still carries the old (guest) token
    setState({ token, user, status: 'authed' });
    return { user, guest };
  }, [guestToken]);

  const login = useCallback((email, password) => signIn((g) => authApi.login(email, password, g)), [signIn]);
  const register = useCallback((fields) => signIn((g) => authApi.register(fields, g)), [signIn]);
  const googleSignIn = useCallback((credential) => signIn((g) => authApi.googleSignIn(credential, g)), [signIn]);

  // A guest who joined a room with its PIN and a display name (no account).
  const enterAsGuest = useCallback(({ token, user }) => {
    setToken(token);
    disconnectEcho(); // the socket still carries any earlier token
    setState({ token, user, status: 'authed' });
  }, []);

  // Fresh XP from a game (an account's own entry), so Home shows the new level without a reload.
  const setXp = useCallback((xp) => {
    if (!xp) return;
    setState((s) => (s.user && !s.user.is_guest ? { ...s, user: { ...s.user, xp } } : s));
  }, []);

  // Profile changes the server confirmed (e.g. the home state).
  const updateUser = useCallback((fields) => {
    setState((s) => (s.user ? { ...s, user: { ...s.user, ...fields } } : s));
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // The token is dropped locally either way.
    }
    signOutLocally();
  }, [signOutLocally]);

  const value = useMemo(
    () => ({ ...state, login, register, googleSignIn, enterAsGuest, logout, setXp, updateUser, retry: verify, dismissNotice }),
    [state, login, register, googleSignIn, enterAsGuest, logout, setXp, updateUser, verify, dismissNotice],
  );
  return (
    <AuthContext.Provider value={value}>
      {state.notice && (
        <div className="auth-notice" role="alert">
          <span>{state.notice}</span>
          <button type="button" className="icon-btn" aria-label="Dismiss" onClick={dismissNotice}>
            ✕
          </button>
        </div>
      )}
      {children}
    </AuthContext.Provider>
  );
}

/** The auth state, or null outside <AuthProvider> (for shared controls like the header). */
export function useOptionalAuth() {
  return useContext(AuthContext);
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** Admin-only screens: the server checks too (403 for everyone else). */
export function RequireAdmin({ children }) {
  const { user } = useAuth();
  return <RequireAuth>{user?.is_admin ? children : <Navigate to="/" replace />}</RequireAuth>;
}

/**
 * Signed-out visitors get `fallback` if given, otherwise go to `redirectTo`
 * (the login screen by default).
 */
export function RequireAuth({ children, fallback = null, redirectTo = '/login' }) {
  const { status, retry } = useAuth();
  const location = useLocation();

  if (status === 'checking') return <p className="screen-message">Signing you in…</p>;
  if (status === 'error') {
    return (
      <div className="screen-message">
        <p>Could not reach the server.</p>
        <button type="button" className="btn" onClick={retry}>
          Try again
        </button>
        <Link className="link-btn" to="/practice">
          Play offline practice
        </Link>
      </div>
    );
  }
  if (status !== 'authed') {
    if (fallback) return fallback;
    return <Navigate to={redirectTo} replace state={{ from: location.pathname }} />;
  }
  return children;
}
