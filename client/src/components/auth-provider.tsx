'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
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
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const queryClient = useQueryClient();
  const mountedRef = useRef(true);
  const sessionRequestRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const ensureWorkspaceSession = useCallback(async () => {
    if (!sessionRequestRef.current) {
      sessionRequestRef.current = (async () => {
        let nextUser: User;
        try {
          const data = await apiFetch<{ user: User }>('/api/auth/me');
          nextUser = data.user;
        } catch {
          const data = await apiFetch<{ user: User }>('/api/auth/workspace', {
            method: 'POST',
          });
          nextUser = data.user;
        }
        if (mountedRef.current) {
          setUserState(nextUser);
          setStatus('authenticated');
        }
      })().finally(() => {
        sessionRequestRef.current = null;
      });
    }
    return sessionRequestRef.current;
  }, []);

  const refreshUser = useCallback(async () => {
    await ensureWorkspaceSession();
  }, [ensureWorkspaceSession]);

  useEffect(() => {
    ensureWorkspaceSession().catch(() => {
      if (!mountedRef.current) return;
      setUserState(null);
      setStatus('unauthenticated');
    });
  }, [ensureWorkspaceSession]);

  useEffect(() => {
    const onExpired = () => {
      queryClient.clear();
      ensureWorkspaceSession().catch(() => {
        if (!mountedRef.current) return;
        setUserState(null);
        setStatus('unauthenticated');
      });
    };
    window.addEventListener('ledgerly:session-expired', onExpired);
    return () => window.removeEventListener('ledgerly:session-expired', onExpired);
  }, [ensureWorkspaceSession, queryClient]);

  const login = useCallback(async (input: { email: string; password: string }) => {
    const data = await apiFetch<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: input,
    });
    setUserState(data.user);
    setStatus('authenticated');
  }, []);

  const register = useCallback(
    async (input: { name: string; email: string; password: string; businessName?: string }) => {
      const data = await apiFetch<{ user: User }>('/api/auth/register', {
        method: 'POST',
        body: input,
      });
      setUserState(data.user);
      setStatus('authenticated');
    },
    [],
  );

  const logout = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    queryClient.clear();
    await ensureWorkspaceSession().catch(() => {
      setUserState(null);
      setStatus('unauthenticated');
    });
  }, [ensureWorkspaceSession, queryClient]);

  const setUser = useCallback((next: User) => {
    setUserState(next);
    setStatus('authenticated');
  }, []);

  const value = useMemo(
    () => ({ user, status, login, register, logout, setUser, refreshUser }),
    [user, status, login, register, logout, setUser, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
