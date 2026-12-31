'use client';

import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch, clearCsrfToken } from '@/lib/api';
import type { User } from '@/types';

type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  login: (input: { email: string; password: string }) => Promise<void>;
  register: (input: {
    name: string;
    email: string;
    password: string;
    businessName?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (user: User) => void;
  refreshUser: () => Promise<void>;
  ensureAppSession: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const PUBLIC_OR_AUTH_PREFIXES = ['/p', '/login', '/register', '/forgot-password', '/reset-password'];

function isPublicOrAuthPath(pathname: string | null): boolean {
  if (!pathname || pathname === '/') return true;
  return PUBLIC_OR_AUTH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const queryClient = useQueryClient();
  const mountedRef = useRef(true);
  const workspaceUnavailableRef = useRef(false);
  const loggedOutRef = useRef(false);
  const sessionRequestRef = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const tryWorkspaceSession = useCallback(async (): Promise<boolean> => {
    if (loggedOutRef.current || workspaceUnavailableRef.current) {
      if (mountedRef.current) {
        setUserState(null);
        setStatus('unauthenticated');
      }
      return false;
    }

    try {
      const data = await apiFetch<{ user: User }>('/api/auth/workspace', {
        method: 'POST',
        authRetry: false,
      });
      if (mountedRef.current) {
        setUserState(data.user);
        setStatus('authenticated');
      }
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        workspaceUnavailableRef.current = true;
      }
      if (mountedRef.current) {
        setUserState(null);
        setStatus('unauthenticated');
      }
      return false;
    }
  }, []);

  const ensureAppSession = useCallback(async (): Promise<boolean> => {
    if (loggedOutRef.current || workspaceUnavailableRef.current) {
      return false;
    }

    if (!sessionRequestRef.current) {
      sessionRequestRef.current = (async () => {
        if (loggedOutRef.current || workspaceUnavailableRef.current) {
          return false;
        }
        try {
          const data = await apiFetch<{ user: User }>('/api/auth/me', { authRetry: false });
          if (mountedRef.current) {
            setUserState(data.user);
            setStatus('authenticated');
          }
          return true;
        } catch {
          // Fall through to workspace activation when available
        }
        return tryWorkspaceSession();
      })().finally(() => {
        sessionRequestRef.current = null;
      });
    }

    return sessionRequestRef.current;
  }, [tryWorkspaceSession]);

  const refreshUser = useCallback(async () => {
    loggedOutRef.current = false;
    await ensureAppSession();
  }, [ensureAppSession]);

  useEffect(() => {
    const bootstrap = async () => {
      try {
        const data = await apiFetch<{ user: User }>('/api/auth/me', { authRetry: false });
        if (mountedRef.current) {
          setUserState(data.user);
          setStatus('authenticated');
        }
        return;
      } catch {
        // Not currently authenticated
      }

      if (isPublicOrAuthPath(pathnameRef.current)) {
        if (mountedRef.current) {
          setUserState(null);
          setStatus('unauthenticated');
        }
        return;
      }

      await tryWorkspaceSession();
    };
    void bootstrap();
  }, [tryWorkspaceSession]);

  useEffect(() => {
    const onExpired = () => {
      queryClient.clear();
      if (
        loggedOutRef.current ||
        workspaceUnavailableRef.current ||
        isPublicOrAuthPath(pathnameRef.current)
      ) {
        if (mountedRef.current) {
          setUserState(null);
          setStatus('unauthenticated');
        }
        return;
      }
      void tryWorkspaceSession();
    };
    window.addEventListener('ledgerly:session-expired', onExpired);
    return () => window.removeEventListener('ledgerly:session-expired', onExpired);
  }, [queryClient, tryWorkspaceSession]);

  const login = useCallback(async (input: { email: string; password: string }) => {
    const data = await apiFetch<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: input,
    });
    loggedOutRef.current = false;
    setUserState(data.user);
    setStatus('authenticated');
  }, []);

  const register = useCallback(
    async (input: { name: string; email: string; password: string; businessName?: string }) => {
      const data = await apiFetch<{ user: User }>('/api/auth/register', {
        method: 'POST',
        body: input,
      });
      loggedOutRef.current = false;
      setUserState(data.user);
      setStatus('authenticated');
    },
    [],
  );

  const logout = useCallback(async () => {
    loggedOutRef.current = true;
    await apiFetch('/api/auth/logout', { method: 'POST', authRetry: false }).catch(() => {});
    clearCsrfToken();
    queryClient.clear();
    if (mountedRef.current) {
      setUserState(null);
      setStatus('unauthenticated');
    }
  }, [queryClient]);

  const setUser = useCallback((next: User) => {
    loggedOutRef.current = false;
    setUserState(next);
    setStatus('authenticated');
  }, []);

  const value = useMemo(
    () => ({
      user,
      status,
      login,
      register,
      logout,
      setUser,
      refreshUser,
      ensureAppSession,
    }),
    [user, status, login, register, logout, setUser, refreshUser, ensureAppSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
