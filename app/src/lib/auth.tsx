/**
 * Who's logged in. The token is stored (lib/token.ts); `me` comes from /api/me.
 */
import { useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';

import { api, setUnauthorizedHandler } from './api';
import { loadToken, setToken } from './token';
import type { Me } from './types';

type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; me: Me };

type Auth = AuthState & {
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** After changing your own account (PATCH /me), with what the server returned. */
  setMe: (me: Me) => void;
};

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  const queryClient = useQueryClient();

  const logout = useCallback(async () => {
    await setToken(null);
    queryClient.clear();
    setState({ status: 'signedOut' });
  }, [queryClient]);

  useEffect(() => {
    setUnauthorizedHandler(() => void logout());
    (async () => {
      if (!(await loadToken())) return setState({ status: 'signedOut' });
      try {
        setState({ status: 'signedIn', me: await api<Me>('/me') });
      } catch {
        await setToken(null);
        setState({ status: 'signedOut' });
      }
    })();
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const login = useCallback(async (email: string, password: string) => {
    const { access_token } = await api<{ access_token: string }>('/auth/login', {
      form: { username: email, password },
    });
    await setToken(access_token);
    setState({ status: 'signedIn', me: await api<Me>('/me') });
  }, []);

  const setMe = useCallback((me: Me) => setState({ status: 'signedIn', me }), []);

  return <AuthContext.Provider value={{ ...state, login, logout, setMe }}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth outside AuthProvider');
  return auth;
}
