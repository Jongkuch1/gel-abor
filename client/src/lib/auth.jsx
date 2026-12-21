import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken, LOGOUT_EVENT } from './api';

const AuthContext = createContext(null);

export const HOME_FOR_ROLE = { reporter: '/reporter', county_authority: '/county', state_admin: '/state' };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());

  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => setToken(null))
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    const onLogout = () => setUser(null);
    window.addEventListener(LOGOUT_EVENT, onLogout);
    return () => window.removeEventListener(LOGOUT_EVENT, onLogout);
  }, []);

  const signIn = useCallback(async (phone, password) => {
    const d = await api('/auth/login', { method: 'POST', body: { phone, password } });
    setToken(d.token);
    setUser(d.user);
    return d.user;
  }, []);

  const register = useCallback(async (body) => {
    const d = await api('/auth/register', { method: 'POST', body });
    setToken(d.token);
    setUser(d.user);
    return d.user;
  }, []);

  // Verifies a Google credential with the server. Either signs the matching account in
  // (returns { user }), or hands back { needsRegistration: true, signup } to finish on /register.
  const signInWithGoogle = useCallback(async (idToken) => {
    const d = await api('/auth/google', { method: 'POST', body: { idToken } });
    if (d.needsRegistration) return d;
    setToken(d.token);
    setUser(d.user);
    return { user: d.user };
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      // Signing out locally is enough if the server cannot be reached.
    }
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, ready, signIn, register, signInWithGoogle, signOut, setUser }),
    [user, ready, signIn, register, signInWithGoogle, signOut]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
