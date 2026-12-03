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

export function useSystemUpdater() {
  const [updateState, setUpdateState] = useState<SystemUpdateState | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [isWaitingReconnect, setIsWaitingReconnect] = useState(false);

  const initialCommitRef = useRef<string | null>(null);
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

      // If the server restarted with a newer commit (either from background poll or 1-tap update),
      // trigger an automatic reload so the PWA/WebAPK picks up the fresh frontend assets immediately.
      if (
        initialCommitRef.current &&
        data.currentCommit &&
        data.currentCommit !== initialCommitRef.current &&
        data.status === 'idle'
      ) {
        window.location.reload();
        return data;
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

  const checkUpdates = useCallback(async () => {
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
      setIsChecking(false);
    }
    return null;
  }, []);

  const applyUpdate = useCallback(async () => {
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
      setIsApplying(false);
    }
  }, []);

  // Initial status fetch (deferred past first paint) + periodic polling
  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      fetchStatus();
    }, 2500);

    const intervalMs = isWaitingReconnect ? 2500 : 60_000;
    const pollTimer = window.setInterval(() => {
      fetchStatus();
    }, intervalMs);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(pollTimer);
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
