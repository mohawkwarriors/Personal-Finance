import { useCallback, useEffect, useRef, useState } from 'react';

export interface SystemUpdateState {
  gitAvailable: boolean;
  branch: string;
  currentCommit: string | null;
  currentMessage: string | null;
  remoteCommit: string | null;
  remoteMessage: string | null;
  commitsBehind: number;
  updateAvailable: boolean;
  status: 'idle' | 'checking' | 'updating' | 'restarting' | 'error';
  lastCheckedAt: number | null;
  lastError: string | null;
  autoPollEnabled: boolean;
  autoRestartEnabled: boolean;
  pollIntervalMinutes: number;
  uptimeSeconds?: number;
}

const CLIENT_BUILD_COMMIT = typeof __APP_COMMIT__ !== 'undefined' ? __APP_COMMIT__ : null;
const RELOAD_GUARD_KEY = 'pf_sw_reloaded_commit';

async function forceServiceWorkerRefreshAndReload(targetCommit: string) {
  try {
    sessionStorage.setItem(RELOAD_GUARD_KEY, targetCommit);
  } catch {
    // ignore storage errors in private browsing
  }
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update().catch(() => {});
        // If a waiting or installing SW did not activate quickly, clear stale precache
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    } catch {
      // ignore SW errors
    }
  }
  if ('caches' in window) {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch {
      // ignore cache errors
    }
  }
  window.location.reload();
}

export function useSystemUpdater() {
  const [updateState, setUpdateState] = useState<SystemUpdateState | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [isWaitingReconnect, setIsWaitingReconnect] = useState(false);

  const initialCommitRef = useRef<string | null>(CLIENT_BUILD_COMMIT);
  const sawRestartRef = useRef(false);

  const fetchStatus = useCallback(async (): Promise<SystemUpdateState | null> => {
    try {
      const res = await fetch('/api/system/update-status', { cache: 'no-store' });
      if (!res.ok) return null;
      const data = (await res.json()) as SystemUpdateState;

      if (!initialCommitRef.current && data.currentCommit) {
        initialCommitRef.current = data.currentCommit;
      }

      if (data.status === 'updating' || data.status === 'restarting') {
        sawRestartRef.current = true;
      }

      // If the server is running a different commit than the cached client bundle
      // (either because it restarted while open OR an installed WebAPK opened an old SW cache),
      // refresh the Service Worker caches and reload once onto the new UI.
      if (
        initialCommitRef.current &&
        data.currentCommit &&
        data.currentCommit !== initialCommitRef.current &&
        data.status === 'idle'
      ) {
        let alreadyReloadedFor = '';
        try {
          alreadyReloadedFor = sessionStorage.getItem(RELOAD_GUARD_KEY) || '';
        } catch {
          alreadyReloadedFor = '';
        }
        if (alreadyReloadedFor !== data.currentCommit) {
          void forceServiceWorkerRefreshAndReload(data.currentCommit);
          return data;
        }
      }

      if (sawRestartRef.current && data.status === 'idle') {
        window.location.reload();
        return data;
      }

      setUpdateState(data);
      setIsWaitingReconnect(data.status === 'updating' || data.status === 'restarting');
      return data;
    } catch {
      // Server may be mid-restart right now; keep waiting if we saw an update in progress
      return null;
    }
  }, []);

  const isCheckingRef = useRef(false);
  const isApplyingRef = useRef(false);

  const checkUpdates = useCallback(async () => {
    if (isCheckingRef.current) return null;
    isCheckingRef.current = true;
    setIsChecking(true);
    try {
      const res = await fetch('/api/system/check-updates', { method: 'POST' });
      if (res.ok) {
        const data = (await res.json()) as SystemUpdateState;
        setUpdateState(data);
        return data;
      }
    } catch {
      // ignore transient network errors
    } finally {
      isCheckingRef.current = false;
      setIsChecking(false);
    }
    return null;
  }, []);

  const applyUpdate = useCallback(async () => {
    if (isApplyingRef.current) return;
    isApplyingRef.current = true;
    setIsApplying(true);
    setIsWaitingReconnect(true);
    sawRestartRef.current = true;
    try {
      const res = await fetch('/api/system/apply-update', { method: 'POST' });
      const payload = await res.json().catch(() => null);
      if (payload?.state) {
        setUpdateState(payload.state);
      }
      if (!res.ok) {
        setIsWaitingReconnect(false);
        sawRestartRef.current = false;
      }
    } catch {
      // ignore if server closes connection quickly
    } finally {
      isApplyingRef.current = false;
      setIsApplying(false);
    }
  }, []);

  // Initial status fetch (deferred past first paint) + periodic polling + mobile resume check
  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      fetchStatus();
    }, 1500);

    const intervalMs = isWaitingReconnect ? 2500 : 60_000;
    const pollTimer = window.setInterval(() => {
      fetchStatus();
    }, intervalMs);

    let lastResumeCheck = 0;
    const handleResume = () => {
      const now = Date.now();
      if (now - lastResumeCheck < 15_000) return;
      lastResumeCheck = now;
      fetchStatus();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleResume();
      }
    };

    window.addEventListener('focus', handleResume);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(pollTimer);
      window.removeEventListener('focus', handleResume);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchStatus, isWaitingReconnect]);

  return {
    updateState,
    isChecking,
    isApplying,
    isWaitingReconnect,
    checkUpdates,
    applyUpdate,
    refreshUpdateStatus: fetchStatus,
  };
}
