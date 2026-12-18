import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import * as authApi from '../api/auth';
import { setUnauthorizedHandler } from '../api/client';
import { getToken, setToken } from '../api/token';
import { disconnectEcho } from '../realtime/echo';

const AuthContext = createContext(null);

// status: checking (validating a saved token) | authed | anonymous | error
export function AuthProvider({ children }) {
  const [state, setState] = useState(() => ({
    token: getToken(),
    user: null,
    status: getToken() ? 'checking' : 'anonymous',
  }));

  const signOutLocally = useCallback(() => {
    setToken(null);
    disconnectEcho();
    setState({ token: null, user: null, status: 'anonymous' });
  }, []);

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
      else setState((s) => ({ ...s, status: 'error' }));
    }
  }, [signOutLocally]);

  useEffect(() => {
    if (state.status === 'checking') verify();
    // Only on mount: later checks are started explicitly via retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(async (email, password) => {
    const { token, user } = await authApi.login(email, password);
    setToken(token);
    disconnectEcho(); // a guest session's socket still carries the old token
    setState({ token, user, status: 'authed' });
  }, []);

  // A guest who joined a room with its PIN and a display name (no account).
  const enterAsGuest = useCallback(({ token, user }) => {
    setToken(token);
    disconnectEcho(); // the socket still carries any earlier token
    setState({ token, user, status: 'authed' });
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // The token is dropped locally either way.
    }
    signOutLocally();
  }, [signOutLocally]);

  const value = useMemo(() => ({ ...state, login, enterAsGuest, logout, retry: verify }), [state, login, enterAsGuest, logout, verify]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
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
      </div>
    );
  }
  if (status !== 'authed') {
    if (fallback) return fallback;
    return <Navigate to={redirectTo} replace state={{ from: location.pathname }} />;
  }
  return children;
}
