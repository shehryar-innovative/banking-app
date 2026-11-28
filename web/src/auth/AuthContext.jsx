import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, configureApi } from '../api/client';
import { AuthContext } from './useAuth';

// Session lives in sessionStorage: survives a page refresh, cleared when the tab is closed.
const STORAGE_KEY = 'banking.session';

function loadSession() {
  try {
    const s = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    return s && new Date(s.expiresAt) > new Date() ? s : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(loadSession);

  const logout = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY);
    setSession(null);
  }, []);

  // Let the API client read the current token and log out on 401.
  configureApi({ tokenGetter: () => session?.token ?? null, unauthorizedHandler: logout });

  // Auto-logout when the token expires.
  useEffect(() => {
    if (!session) return undefined;
    const ms = new Date(session.expiresAt) - new Date();
    const timer = setTimeout(logout, Math.max(ms, 0));
    return () => clearTimeout(timer);
  }, [session, logout]);

  const login = useCallback(async (email, password) => {
    const res = await api('/api/auth/login', { method: 'POST', body: { email, password } });
    const s = { token: res.token, expiresAt: res.expiresAt, user: res.user };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    setSession(s);
    return s.user;
  }, []);

  const value = useMemo(() => ({ user: session?.user ?? null, login, logout }), [session, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
