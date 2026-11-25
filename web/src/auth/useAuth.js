import { createContext, useContext } from 'react';

export const AuthContext = createContext(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/** Where each role lands after login. Customers (User) use the mobile app. */
export const HOME_BY_ROLE = { Admin: '/admin', Bank: '/bank' };
