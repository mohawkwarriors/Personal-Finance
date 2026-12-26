import React, { useEffect, useState } from 'react';
import {
  Fingerprint,
  KeyRound,
  Lock,
  ShieldCheck,
  AlertTriangle,
  Eye,
  EyeOff,
  RefreshCw,
} from 'lucide-react';
import { browserSupportsWebAuthn, startAuthentication } from '@simplewebauthn/browser';
import { setCsrfToken } from '../lib/csrfFetch';

export interface AuthStatusPayload {
  authRequired: boolean;
  configured: boolean;
  setupRequired: boolean;
  authenticated: boolean;
  authMethod: string | null;
  sessionExpiresAt?: number | null;
  passkeyCount: number;
  passkeySupportedOrigin: boolean;
  passkeyUnsupportedReason?: string | null;
  tailscaleUser: string | null;
  encryptionConfigured: boolean;
  csrfToken: string | null;
}

interface AuthLockScreenProps {
  status: AuthStatusPayload;
  onUnlocked: () => Promise<void> | void;
}

export const AuthLockScreen: React.FC<AuthLockScreenProps> = ({ status, onUnlocked }) => {
  const canUseBiometrics =
    status.passkeyCount > 0 &&
    status.passkeySupportedOrigin &&
    typeof window !== 'undefined' &&
    browserSupportsWebAuthn();

  const [showPasswordForm, setShowPasswordForm] = useState(!canUseBiometrics);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setShowPasswordForm(!canUseBiometrics);
  }, [canUseBiometrics]);

  const handleBiometricUnlock = async () => {
    setError(null);
    setIsBusy(true);
    try {
      const optRes = await fetch('/api/auth/passkeys/login/options', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const optData = await optRes.json().catch(() => ({}));
      if (!optRes.ok || !optData.options || !optData.challengeId) {
        throw new Error(optData.error || 'Unable to start biometric unlock.');
      }

      const assertion = await startAuthentication({ optionsJSON: optData.options });

      const verifyRes = await fetch('/api/auth/passkeys/login/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: optData.challengeId,
          response: assertion,
        }),
      });
      const verifyData = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok || !verifyData.authenticated) {
        throw new Error(verifyData.error || 'Biometric verification failed.');
      }

      if (verifyData.csrfToken) {
        setCsrfToken(verifyData.csrfToken);
      }
      await onUnlocked();
    } catch (err: any) {
      if (err?.name === 'NotAllowedError') {
        setError('Biometric prompt canceled. Tap again or unlock with your master password.');
      } else {
        setError(err?.message || 'Biometric unlock failed. Use your master password instead.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim() || isBusy) return;
    setError(null);
    setIsBusy(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.authenticated) {
        throw new Error(data.error || 'Incorrect master password.');
      }
      setPassword('');
      if (data.csrfToken) {
        setCsrfToken(data.csrfToken);
      }
      await onUnlocked();
    } catch (err: any) {
      setError(err?.message || 'Unable to unlock.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[var(--pf-canvas)] text-[var(--pf-ink)] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-card)] p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="w-12 h-12 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] flex items-center justify-center">
            <Lock className="w-5 h-5 text-[var(--pf-ink)]" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-[var(--pf-ink)]">
              Personal Finance Locked
            </h1>
            <p className="text-xs text-[var(--pf-ink-sec)] mt-1 leading-relaxed">
              {status.setupRequired
                ? 'Production security guard active — set a master password to initialize your vault.'
                : canUseBiometrics
                  ? 'Authenticate with your device biometrics or master password to access your financial data.'
                  : 'Enter your master password to unlock. Once inside, you can enable Face ID / Fingerprint passkeys.'}
            </p>
          </div>
          {status.tailscaleUser && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] text-[11px] font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Tailscale: {status.tailscaleUser}</span>
            </div>
          )}
        </div>

        {status.setupRequired ? (
          <div className="p-4 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] space-y-2.5 text-xs text-[var(--pf-ink-sec)]">
            <div className="flex items-center gap-2 text-[var(--pf-ink)] font-semibold">
              <AlertTriangle className="w-4 h-4 text-[var(--pf-ochre-ink)] shrink-0" />
              <span>Configure NAS Environment Secrets</span>
            </div>
            <p className="leading-relaxed">
              To prevent accidental exposure of banking data, production containers stay locked until both
              environment variables are configured in your ZimaOS compose / <code className="font-mono">.env</code>:
            </p>
            <pre className="p-2.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-canvas)] border border-[var(--pf-border)] font-mono text-[11px] text-[var(--pf-ink)] overflow-x-auto">
{`APP_MASTER_PASSWORD=<strong-passphrase-8+-chars>
DATABASE_ENCRYPTION_KEY=<strong-key-16+-chars>`}
            </pre>
            <p className="text-[11px] text-[var(--pf-ink-muted)]">
              Restart the container after saving, then reload this page to unlock and enroll Face ID / Fingerprint login.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {canUseBiometrics && (
              <button
                type="button"
                onClick={handleBiometricUnlock}
                disabled={isBusy}
                className="w-full py-3 px-4 rounded-full bg-[var(--pf-accent)] text-[var(--pf-on-accent)] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50"
              >
                {isBusy ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Fingerprint className="w-4 h-4" />
                )}
                <span>{isBusy ? 'Verifying…' : 'Unlock with Biometrics'}</span>
              </button>
            )}

            {canUseBiometrics && !showPasswordForm && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setShowPasswordForm(true)}
                  className="text-xs text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] underline underline-offset-4 cursor-pointer"
                >
                  Use Master Password instead
                </button>
              </div>
            )}

            {showPasswordForm && (
              <form onSubmit={handlePasswordSubmit} className="space-y-3">
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[var(--pf-ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="pf-master-password"
                    type={showPassword ? 'text' : 'password'}
                    aria-label="Master password"
                    autoComplete="current-password"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    autoFocus={!canUseBiometrics}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter master password"
                    className="w-full pl-10 pr-10 py-2.5 bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-sm)] text-sm text-[var(--pf-ink)] placeholder:text-[var(--pf-ink-muted)] focus:outline-none focus:border-[var(--pf-accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isBusy || !password.trim()}
                  className="w-full py-2.5 px-4 rounded-full bg-[var(--pf-accent)] text-[var(--pf-on-accent)] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-40"
                >
                  {isBusy ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Unlocking…</span>
                    </>
                  ) : (
                    <span>Unlock Dashboard</span>
                  )}
                </button>
              </form>
            )}

            {error && (
              <div className="p-3 rounded-[var(--pf-radius-sm)] bg-[var(--pf-neg-bg)] border border-[var(--pf-neg)]/30 text-[var(--pf-neg-ink)] text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
