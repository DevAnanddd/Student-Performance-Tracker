import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiFetch,
  type AcademicSession,
  type AuthUser,
  type FilterMeta,
  type InstitutionConfig,
} from '../lib/api';

interface SharedFilters {
  sessionId: string;
  departmentId: string;
  courseId: string;
  semesterNumber: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  config: InstitutionConfig | null;
  currentSession: AcademicSession | null;
  meta: FilterMeta | null;
  loading: boolean;
  filters: SharedFilters;
  setFilters: React.Dispatch<React.SetStateAction<SharedFilters>>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshMeta: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [config, setConfig] = useState<InstitutionConfig | null>(null);
  const [currentSession, setCurrentSession] = useState<AcademicSession | null>(null);
  const [meta, setMeta] = useState<FilterMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<SharedFilters>({
    sessionId: '',
    departmentId: '',
    courseId: '',
    semesterNumber: '',
  });

  const refreshMeta = useCallback(async () => {
    try {
      const m = await apiFetch<FilterMeta>('/api/meta/filters');
      setMeta(m);
      setConfig(m.config);
      const curr = m.sessions.find((s) => s.is_current === 1) || m.sessions[0] || null;
      setCurrentSession(curr);
      setFilters((prev) => ({
        ...prev,
        sessionId: prev.sessionId || curr?.id || '',
      }));
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch<{
          authenticated?: boolean;
          user: AuthUser | null;
          config?: InstitutionConfig;
          currentSession?: AcademicSession;
        }>('/api/auth/me');
        if (res.user) {
          setUser(res.user);
          if (res.config) setConfig(res.config);
          if (res.currentSession) {
            setCurrentSession(res.currentSession);
            setFilters((prev) => ({ ...prev, sessionId: res.currentSession?.id || '' }));
          }
          await refreshMeta();
        } else {
          setUser(null);
        }
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [refreshMeta]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await apiFetch<{
        user: AuthUser;
        config: InstitutionConfig;
        currentSession: AcademicSession;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setUser(res.user);
      setConfig(res.config);
      setCurrentSession(res.currentSession);
      setFilters({
        sessionId: res.currentSession?.id || '',
        departmentId: '',
        courseId: '',
        semesterNumber: '',
      });
      await refreshMeta();
    },
    [refreshMeta]
  );

  const logout = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setMeta(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        config,
        currentSession,
        meta,
        loading,
        filters,
        setFilters,
        login,
        logout,
        refreshMeta,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
