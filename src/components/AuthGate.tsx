import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AuthLockScreen, type AuthStatusPayload } from './AuthLockScreen';
import { setCsrfToken } from '../lib/csrfFetch';

interface AuthContextValue {
  authStatus: AuthStatusPayload | null;
  refreshAuthStatus: () => Promise<void>;
  lockApp: () => Promise<void>;
  lockAllDevices: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  authStatus: null,
  refreshAuthStatus: async () => {},
  lockApp: async () => {},
  lockAllDevices: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export const AuthGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authStatus, setAuthStatus] = useState<AuthStatusPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (res.status === 403) {
        const data = await res.json().catch(() => ({}));
        setFetchError(data.error || 'Access denied by Tailscale user policy.');
        setAuthStatus(null);
        return;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as AuthStatusPayload;
      setFetchError(null);
      if (data.csrfToken) {
        setCsrfToken(data.csrfToken);
      }
      setAuthStatus(data);
    } catch {
      setFetchError('Unable to reach Personal Finance server.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  // Listen for global 401 events emitted by csrfFetch when session expires or is revoked
  useEffect(() => {
    const onAuthRequired = () => {
      setCsrfToken(null);
      void refreshAuthStatus();
    };
    window.addEventListener('pf:auth-required', onAuthRequired);
    return () => window.removeEventListener('pf:auth-required', onAuthRequired);
  }, [refreshAuthStatus]);

  const lockApp = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {}
    setCsrfToken(null);
    await refreshAuthStatus();
  }, [refreshAuthStatus]);

  const lockAllDevices = useCallback(async () => {
    try {
      await fetch('/api/auth/logout-all', { method: 'POST' });
    } catch {}
    setCsrfToken(null);
    await refreshAuthStatus();
  }, [refreshAuthStatus]);

  if (isLoading) {
    return (
      <div className="min-h-[100dvh] w-full bg-[var(--pf-canvas)] text-[var(--pf-ink-muted)] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[var(--pf-border-strong)] border-t-[var(--pf-ink)] animate-spin" />
          <span className="text-xs font-medium tracking-wide">Checking vault security…</span>
        </div>
      </div>
    );
  }

  if (fetchError) {
    return (
      <div className="min-h-[100dvh] w-full bg-[var(--pf-canvas)] text-[var(--pf-ink)] flex items-center justify-center p-4">
        <div className="max-w-sm w-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-card)] p-6 text-center space-y-3">
          <h1 className="text-base font-semibold">Access Restricted</h1>
          <p className="text-xs text-[var(--pf-ink-sec)] leading-relaxed">{fetchError}</p>
          <button
            type="button"
            onClick={() => {
              setIsLoading(true);
              void refreshAuthStatus();
            }}
            className="px-4 py-2 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs font-medium hover:bg-[var(--pf-active-bg)] cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (authStatus && authStatus.authRequired && (!authStatus.authenticated || authStatus.setupRequired)) {
    return <AuthLockScreen status={authStatus} onUnlocked={refreshAuthStatus} />;
  }

  return (
    <AuthContext.Provider value={{ authStatus, refreshAuthStatus, lockApp, lockAllDevices }}>
      {children}
    </AuthContext.Provider>
  );
};
