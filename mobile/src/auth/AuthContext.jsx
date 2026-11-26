import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, ApiError, setApiToken, setUnauthorizedHandler } from '../api/client';
import { deleteItem, getItem, setItem } from '../lib/storage';

const KEY = 'banking.session';
const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);

  const logout = useCallback(async () => {
    setApiToken(null);
    setSession(null);
    await deleteItem(KEY);
  }, []);

  useEffect(() => setUnauthorizedHandler(logout), [logout]);

  // Restore a saved session on start (drop it if expired).
  useEffect(() => {
    getItem(KEY)
      .then((raw) => {
        const s = raw ? JSON.parse(raw) : null;
        if (s && Date.parse(s.expiresAt) > Date.now()) {
          setApiToken(s.token);
          setSession(s);
        } else if (s) {
          deleteItem(KEY);
        }
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  // Sign out automatically when the token expires.
  useEffect(() => {
    if (!session) return undefined;
    const ms = Date.parse(session.expiresAt) - Date.now();
    const t = setTimeout(logout, Math.max(0, Math.min(ms, 2 ** 31 - 1)));
    return () => clearTimeout(t);
  }, [session, logout]);

  const login = useCallback(async (email, password) => {
    const res = await api('/api/auth/login', { method: 'POST', body: { email, password } });
    if (res.user.role !== 'User') {
      throw new ApiError('This app is for customers. Bank staff and admins use the web portal.');
    }
    const s = { token: res.token, expiresAt: res.expiresAt, user: res.user };
    await setItem(KEY, JSON.stringify(s));
    setApiToken(s.token);
    setSession(s);
  }, []);

  const value = useMemo(() => ({ ready, user: session?.user ?? null, login, logout }), [ready, session, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
