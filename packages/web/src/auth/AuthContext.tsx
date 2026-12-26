import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAsyncScope } from '../lib/useAsyncScope';
import { logoutUrl } from '@aidenjang/auth-client';
import { signIn, signOutHere } from './sessionActions';
import { api, AUTH_ORIGIN } from '../lib/api';
import { rememberLastAccount } from '../lib/lastAccount';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  sessionError: boolean;
  retrySession: () => Promise<void>;
  login: (returnTo?: string) => void;
  signup: (returnTo?: string) => void;
  logout: () => Promise<void>;
  isolated: boolean;
  globalLogoutUrl: string;
  accountUrl: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }): ReactNode {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState(false);
  const [isolated, setIsolated] = useState(false);
  const [actionError, setActionError] = useState(false);
  const { begin, invalidate } = useAsyncScope();

  const checkSession = useCallback(
    async (showLoading: boolean) => {
      const current = begin();
      if (showLoading) {
        setLoading(true);
        setSessionError(false);
      }
      try {
        const res = await api.get<{ user: AuthUser | null; personId?: string; sessionMode?: string }>('/me');
        if (!current()) return;
        if (res.sessionMode !== undefined && res.sessionMode !== 'isolated' && res.sessionMode !== 'legacy')
          throw Error('Unknown session mode');
        if (res.sessionMode === 'isolated' && res.user && !res.personId)
          throw Error('Unverified ledger identity');
        setIsolated(res.sessionMode === 'isolated');
        // Ledger membership compares app-local person IDs rather than Accounts user IDs.
        setSessionError(false);
        const account = res.user ? { ...res.user, id: res.personId ?? res.user.id } : null;
        rememberLastAccount(account?.id ?? null);
        setUser((previous) =>
          previous?.id === account?.id &&
          previous?.displayName === account?.displayName &&
          previous?.email === account?.email
            ? previous
            : account,
        );
      } catch {
        if (current() && showLoading) {
          setUser(null);
          setSessionError(true);
        }
      } finally {
        if (current() && showLoading) setLoading(false);
      }
    },
    [begin],
  );
  const retrySession = useCallback(() => checkSession(true), [checkSession]);
  useEffect(() => {
    void retrySession();
  }, [retrySession]);
  useEffect(() => {
    if (loading || sessionError) return;
    const refresh = () => void checkSession(false);
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) void checkSession(true);
    };
    const signedOut = (event: StorageEvent) => {
      if (event.key === 'owewell:sign-out') void checkSession(true);
    };
    window.addEventListener('storage', signedOut);
    window.addEventListener('pageshow', restore);
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    return () => {
      window.removeEventListener('storage', signedOut);
      window.removeEventListener('pageshow', restore);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [checkSession, loading, sessionError]);

  const value = useMemo<AuthContextValue>(() => {
    const start = (signup: boolean, destination?: string) => {
      if (loading || sessionError) return;
      setActionError(false);
      void signIn(isolated, signup, destination).catch(() => setActionError(true));
    };
    const globalLogoutUrl = logoutUrl(AUTH_ORIGIN, window.location.origin);
    return {
      user,
      loading,
      sessionError,
      retrySession,
      isolated,
      globalLogoutUrl,
      login: (destination?: string) => start(false, destination),
      signup: (destination?: string) => start(true, destination),
      logout: async () => {
        if (!isolated) {
          window.location.assign(globalLogoutUrl);
          return;
        }
        await signOutHere();
        invalidate();
        rememberLastAccount(null);
        setUser(null);
        window.location.replace('/');
      },
      accountUrl: new URL('/account', AUTH_ORIGIN).toString(),
    };
  }, [user, loading, sessionError, retrySession, isolated, invalidate]);

  return (
    <AuthContext.Provider value={value}>
      {actionError && (
        <p role="alert" className="fixed inset-x-0 top-0 z-50 bg-field p-4 text-center text-ink">
          Couldn’t start sign-in. Your work is still here. Try again.
          <button
            type="button"
            className="tap ml-2 font-semibold underline"
            onClick={() => setActionError(false)}
          >
            Dismiss
          </button>
        </p>
      )}
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
