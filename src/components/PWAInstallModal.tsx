import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  Smartphone,
  RefreshCw,
  Share2,
  CheckCircle2,
  ExternalLink,
  X,
  Layers,
  ShieldCheck,
  Check,
  Copy,
  Box,
} from 'lucide-react';
import clsx from 'clsx';
import { usePWAInstall } from './usePWAInstall';
import { BrandIcon } from './BrandIcon';
import { useModalBehavior } from '../hooks/useModalBehavior';

const GithubIcon: React.FC<{ className?: string }> = ({ className = "w-4 h-4" }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path fillRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" clipRule="evenodd" />
  </svg>
);

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({ isOpen, onClose }) => {
  const modalRef = useModalBehavior(isOpen, onClose);
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isSecureContext,
    hasServiceWorker,
    manifestLoaded,
    install,
  } = usePWAInstall();
  const [activeTab, setActiveTab] = useState<'pwa' | 'apk' | 'ios' | 'zimaos'>(() => (isIOS ? 'ios' : 'pwa'));
  const [hasCopiedWorkflow, setHasCopiedWorkflow] = useState(false);
  const [hasCopiedSvgUrl, setHasCopiedSvgUrl] = useState(false);
  const [hasCopiedPngUrl, setHasCopiedPngUrl] = useState(false);
  const [hasCopiedOrigin, setHasCopiedOrigin] = useState(false);
  const [hasCopiedTailscaleCmd, setHasCopiedTailscaleCmd] = useState(false);
  const [installStatus, setInstallStatus] = useState<string | null>(null);
  const [iconError, setIconError] = useState(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    if (isOpen && isIOS) {
      setActiveTab('ios');
    }
  }, [isOpen, isIOS]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const scheduleTimer = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const currentAppUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const currentPort = typeof window !== 'undefined' ? (window.location.port || '3080') : '3080';
  const isTailscaleHost = (() => {
    if (!currentHost) return false;
    if (currentHost.endsWith('.ts.net')) return true;
    const match = /^100\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(currentHost);
    if (!match) return false;
    const secondOctet = Number(match[1]);
    return secondOctet >= 64 && secondOctet <= 127;
  })();
  const tailscaleServeCmd = `tailscale serve --bg --https=8443 http://127.0.0.1:${currentPort}`;
  const svgIconUrl = `${currentAppUrl}/icon.svg`;
  const pngIconUrl = `${currentAppUrl}/pwa-512x512.png`;

  // Works on both HTTPS (Clipboard API) and plain HTTP LAN/Tailscale origins (textarea fallback)
  const copyText = (text: string) => {
    if (!text) return;
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).catch(() => {});
      return;
    }
    try {
      const el = document.createElement('textarea');
      el.value = text;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    } catch {
      // ignore fallback errors
    }
  };

  const copySvgUrl = () => {
    copyText(svgIconUrl);
    setHasCopiedSvgUrl(true);
    scheduleTimer(() => setHasCopiedSvgUrl(false), 2000);
  };

  const copyPngUrl = () => {
    copyText(pngIconUrl);
    setHasCopiedPngUrl(true);
    scheduleTimer(() => setHasCopiedPngUrl(false), 2000);
  };

  const copyOriginUrl = () => {
    if (!currentAppUrl) return;
    copyText(currentAppUrl);
    setHasCopiedOrigin(true);
    scheduleTimer(() => setHasCopiedOrigin(false), 2000);
  };

  const copyTailscaleCmd = () => {
    copyText(tailscaleServeCmd);
    setHasCopiedTailscaleCmd(true);
    scheduleTimer(() => setHasCopiedTailscaleCmd(false), 2000);
  };
  const isPrivateOrTailnetOrigin = (() => {
    if (!currentAppUrl) return true;
    try {
      const h = new URL(currentAppUrl).hostname.toLowerCase();
      return (
        h === 'localhost' ||
        h.endsWith('.local') ||
        h.endsWith('.ts.net') ||
        /^(127\.|10\.|192\.168\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)
      );
    } catch {
      return true;
    }
  })();
  const pwaBuilderUrl = isPrivateOrTailnetOrigin
    ? 'https://www.pwabuilder.com/'
    : `https://www.pwabuilder.com/?url=${encodeURIComponent(currentAppUrl)}`;

  const handleInstallClick = async () => {
    if (isInstallable) {
      setInstallStatus('Opening native Chrome Web App installer...');
      const accepted = await install();
      if (accepted) {
        setInstallStatus('Installed as Android Chrome Web App!');
        scheduleTimer(() => onClose(), 1500);
      } else {
        setInstallStatus('Prompt dismissed. You can tap Chrome menu (⋮) → Install app anytime.');
      }
    } else if (!isSecureContext) {
      setInstallStatus(
        isTailscaleHost
          ? 'Blocked by plain HTTP over Tailscale IP: run the Tailscale Serve HTTPS command above on your NAS, then open your https://*.ts.net:8443 URL in Chrome to install a real WebAPK.'
          : 'Blocked by plain HTTP: Android Chrome requires a real HTTPS URL (e.g. Tailscale Serve or Cloudflare Tunnel) to mint a standalone WebAPK instead of a browser shortcut.'
      );
    } else {
      setInstallStatus('Open Chrome menu (⋮) → "Install app" (wait 2–3 seconds after page load if Chrome is still verifying the service worker).');
    }
  };

  const sampleWorkflowCode = `name: Build Android APK (TWA) with OTA Updates
on:
  push:
    branches: [ main ]
  workflow_dispatch:

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20
      - name: Setup Java 17
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '17'
      - name: Setup Android SDK
        uses: android-actions/setup-android@v3
      - name: Install Bubblewrap CLI
        run: npm install -g @bubblewrap/cli
      - name: Build TWA APK
        run: |
          bubblewrap build --skipPwaValidation
      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: personal-finance-android-apk
          path: '*.apk'`;

  const copyWorkflow = () => {
    copyText(sampleWorkflowCode);
    setHasCopiedWorkflow(true);
    scheduleTimer(() => setHasCopiedWorkflow(false), 2000);
  };

  return createPortal(
    <div
      ref={modalRef}
      className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm animate-fadeIn"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Install Personal Finance App"
    >
      <div
        className="w-full max-w-xl bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-card)] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] text-[var(--pf-ink)]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[var(--pf-border)] flex items-center justify-between gap-2 shrink-0 bg-[var(--pf-surface-alt)]/55">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/25 flex items-center justify-center text-[var(--pf-pos-ink)] shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-[var(--pf-ink)] flex items-center gap-2 flex-wrap">
                <span>Install App</span>
                {isInstalled && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] border border-[var(--pf-pos)]/30">
                    Installed
                  </span>
                )}
              </h2>
              <p className="text-xs text-[var(--pf-ink-sec)] truncate">
                WebAPK, Standalone APK &amp; iOS Safari Setup
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[var(--pf-radius-btn)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] transition cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs: compact labels fit cleanly on 390px phones with smooth scroll fade */}
        <div
          role="tablist"
          aria-label="Install method"
          className="flex overflow-x-auto no-scrollbar pf-scroll-fade-r border-b border-[var(--pf-border)] px-3 sm:px-5 bg-[var(--pf-surface-alt)]/30 shrink-0 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'pwa'}
            onClick={() => setActiveTab('pwa')}
            className={clsx(
              "py-2.5 px-2.5 text-xs font-medium border-b-2 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0",
              activeTab === 'pwa'
                ? "border-[var(--pf-pos)] text-[var(--pf-pos-ink)] font-semibold"
                : "border-transparent text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]"
            )}
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            <span>WebAPK</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'apk'}
            onClick={() => setActiveTab('apk')}
            className={clsx(
              "py-2.5 px-2.5 text-xs font-medium border-b-2 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0",
              activeTab === 'apk'
                ? "border-[var(--pf-pos)] text-[var(--pf-pos-ink)] font-semibold"
                : "border-transparent text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]"
            )}
          >
            <GithubIcon className="w-3.5 h-3.5 shrink-0" />
            <span>APK + OTA</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ios'}
            onClick={() => setActiveTab('ios')}
            className={clsx(
              "py-2.5 px-2.5 text-xs font-medium border-b-2 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0",
              activeTab === 'ios'
                ? "border-[var(--pf-pos)] text-[var(--pf-pos-ink)] font-semibold"
                : "border-transparent text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]"
            )}
          >
            <Share2 className="w-3.5 h-3.5 shrink-0" />
            <span>iOS Safari</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'zimaos'}
            onClick={() => setActiveTab('zimaos')}
            className={clsx(
              "py-2.5 px-2.5 text-xs font-medium border-b-2 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0",
              activeTab === 'zimaos'
                ? "border-[var(--pf-pos)] text-[var(--pf-pos-ink)] font-semibold"
                : "border-transparent text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]"
            )}
          >
            <Box className="w-3.5 h-3.5 shrink-0" />
            <span>ZimaOS Icon</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1 card-scroll-container">
          {/* TAB 1: Android PWA (WebAPK) */}
          {activeTab === 'pwa' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/25 text-xs sm:text-sm text-[var(--pf-ink)] flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[var(--pf-pos-ink)] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[var(--pf-pos-ink)] block font-semibold mb-0.5">
                    Recommended for Android: Google WebAPK with Auto OTA Updates
                  </strong>
                  <span className="text-[var(--pf-ink-sec)]">
                    Installing via Chrome on Android automatically mints a native <strong className="text-[var(--pf-ink)]">WebAPK</strong>.
                    It sits in your Android App Drawer, supports notifications, runs full screen without a browser URL bar, and <strong className="text-[var(--pf-ink)]">automatically updates over the air</strong>.
                  </span>
                </div>
              </div>

              {/* Live WebAPK Readiness Diagnostics */}
              <div className="p-3.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] space-y-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--pf-ink-muted)] block truncate">
                  Chrome WebAPK Readiness ({currentAppUrl || 'current host'})
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)] border border-[var(--pf-border)]">
                    <span className="text-[var(--pf-ink-sec)] truncate">HTTPS Secure</span>
                    <span className={clsx('font-semibold whitespace-nowrap shrink-0', isSecureContext ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ochre-ink)]')}>
                      {isSecureContext ? 'Ready' : 'HTTP Only'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)] border border-[var(--pf-border)]">
                    <span className="text-[var(--pf-ink-sec)] truncate">Service Worker</span>
                    <span className={clsx('font-semibold whitespace-nowrap shrink-0', hasServiceWorker ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ochre-ink)]')}>
                      {hasServiceWorker ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)] border border-[var(--pf-border)]">
                    <span className="text-[var(--pf-ink-sec)] truncate">Web Manifest</span>
                    <span className={clsx('font-semibold whitespace-nowrap shrink-0', manifestLoaded ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ochre-ink)]')}>
                      {manifestLoaded ? 'Valid PNGs' : 'Missing'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)] border border-[var(--pf-border)]">
                    <span className="text-[var(--pf-ink-sec)] truncate">Install Prompt</span>
                    <span className={clsx('font-semibold whitespace-nowrap shrink-0', isInstallable ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ink-muted)]')}>
                      {isInstallable ? 'Ready' : isInstalled ? 'Installed' : 'Waiting'}
                    </span>
                  </div>
                </div>

                {!isSecureContext && (
                  <div className="p-3 rounded-[var(--pf-radius-btn)] bg-[var(--pf-ochre-bg)] border border-[var(--pf-ochre)]/30 text-xs text-[var(--pf-ink)] space-y-2.5">
                    <strong className="text-[var(--pf-ochre-ink)] block font-semibold">
                      {isTailscaleHost
                        ? 'Tailscale IP over HTTP detected — enable private Tailscale HTTPS:'
                        : 'Why Chrome shows "This app cannot be installed" / "Create shortcut":'}
                    </strong>
                    <p className="text-[var(--pf-ink-sec)] leading-relaxed">
                      You are viewing this app over plain <code className="font-mono text-[var(--pf-ink)]">http://</code>. Android Chrome only mints a standalone <strong className="text-[var(--pf-ink)]">WebAPK</strong> (and iOS Safari only enables offline Service Worker caching) over <strong className="text-[var(--pf-ink)]">HTTPS</strong>.
                    </p>
                    <ol className="list-decimal pl-4 space-y-1 text-[var(--pf-ink-sec)]">
                      <li>In Tailscale Admin (<strong className="text-[var(--pf-ink)]">DNS</strong>), enable <strong className="text-[var(--pf-ink)]">MagicDNS</strong> and <strong className="text-[var(--pf-ink)]">HTTPS Certificates</strong>.</li>
                      <li>Run this on your NAS / ZimaOS host (private to your Tailnet — not public):</li>
                    </ol>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 min-w-0 px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-canvas)] border border-[var(--pf-border)] text-[11px] text-[var(--pf-pos-ink)] font-mono truncate">
                        {tailscaleServeCmd}
                      </code>
                      <button
                        type="button"
                        onClick={copyTailscaleCmd}
                        className="px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-pos-bg)] hover:opacity-90 text-[var(--pf-pos-ink)] border border-[var(--pf-pos)]/30 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {hasCopiedTailscaleCmd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{hasCopiedTailscaleCmd ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <p className="text-[11px] text-[var(--pf-ink-sec)] leading-relaxed">
                      Run <code className="font-mono text-[var(--pf-ink)]">tailscale serve status</code> to get your <code className="font-mono text-[var(--pf-ink)]">https://&lt;nas&gt;.&lt;tailnet&gt;.ts.net:8443</code> URL, open it in Chrome (Android) or Safari (iOS), and tap <strong className="text-[var(--pf-ink)]">Install</strong>.
                    </p>
                    {currentAppUrl && !isTailscaleHost && (
                      <div className="pt-1.5 border-t border-[var(--pf-ochre)]/25 space-y-1.5">
                        <span className="text-[11px] text-[var(--pf-ink-sec)] block">
                          Current HTTP origin (or use Cloudflare Tunnel / reverse proxy with Let&apos;s Encrypt):
                        </span>
                        <div className="flex items-center gap-2">
                          <code className="flex-1 min-w-0 px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-canvas)] border border-[var(--pf-border)] text-[11px] text-[var(--pf-ochre-ink)] font-mono truncate">
                            {currentAppUrl}
                          </code>
                          <button
                            type="button"
                            onClick={copyOriginUrl}
                            className="px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {hasCopiedOrigin ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{hasCopiedOrigin ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Direct Install Button */}
              <div className="p-4 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-sm font-medium text-[var(--pf-ink)] block">Direct Installation</span>
                    <span className="text-xs text-[var(--pf-ink-sec)]">Install onto your Android home screen right now</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleInstallClick}
                    className="pf-pressable px-4 py-2.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-pos)] hover:opacity-90 text-[var(--pf-on-pos)] font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-sm cursor-pointer shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    <span>{isInstallable ? 'Install Web App (WebAPK)' : 'Install on Android'}</span>
                  </button>
                </div>

                {installStatus && (
                  <div className="text-xs text-[var(--pf-ochre-ink)] bg-[var(--pf-ochre-bg)] p-2.5 rounded-[var(--pf-radius-btn)] border border-[var(--pf-ochre)]/30">
                    {installStatus}
                  </div>
                )}
              </div>

              {/* Manual Chrome Menu Instructions */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[var(--pf-ink-sec)] uppercase tracking-wider">
                  If the browser prompt does not pop up automatically:
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-3 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)]">
                    <span className="w-5 h-5 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[var(--pf-ink)] flex items-center justify-center font-bold text-[10px] mb-2">1</span>
                    <span className="font-medium text-[var(--pf-ink)] block mb-1">Open Chrome Menu</span>
                    <span className="text-[var(--pf-ink-sec)]">Tap the <strong className="text-[var(--pf-ink)]">three dots (⋮)</strong> in Chrome&apos;s top-right corner.</span>
                  </div>
                  <div className="p-3 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)]">
                    <span className="w-5 h-5 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[var(--pf-ink)] flex items-center justify-center font-bold text-[10px] mb-2">2</span>
                    <span className="font-medium text-[var(--pf-ink)] block mb-1">Tap Install</span>
                    <span className="text-[var(--pf-ink-sec)]">Tap <strong className="text-[var(--pf-ink)]">&ldquo;Install App&rdquo;</strong> or <strong className="text-[var(--pf-ink)]">&ldquo;Add to Home screen&rdquo;</strong>.</span>
                  </div>
                  <div className="p-3 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)]">
                    <span className="w-5 h-5 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[var(--pf-ink)] flex items-center justify-center font-bold text-[10px] mb-2">3</span>
                    <span className="font-medium text-[var(--pf-ink)] block mb-1">Enjoy WebAPK</span>
                    <span className="text-[var(--pf-ink-sec)]">Android creates the native WebAPK with full OTA updates.</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Android APK tied to GitHub for OTA */}
          {activeTab === 'apk' && (
            <div className="space-y-4 text-xs sm:text-sm">
              <div className="p-3.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/25 text-[var(--pf-ink)] flex items-start gap-3">
                <RefreshCw className="w-5 h-5 text-[var(--pf-accent-ink)] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[var(--pf-accent-ink)] block font-semibold mb-0.5">
                    How APKs with GitHub Over-The-Air (OTA) Updates Work
                  </strong>
                  <span className="text-[var(--pf-ink-sec)]">
                    Android Trusted Web Activity (TWA) wraps your web application into a signed <code className="px-1 py-0.5 rounded bg-[var(--pf-surface)] text-[var(--pf-accent-ink)] font-mono text-xs">.apk</code> file.
                    Because the APK loads the web shell, <strong className="text-[var(--pf-ink)]">every GitHub commit or deployment instantly updates the app on Android over the air</strong>.
                  </span>
                </div>
              </div>

              {/* Option A */}
              <div className="p-4 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Download className="w-4 h-4 text-[var(--pf-pos-ink)] shrink-0" />
                    <span className="font-bold text-[var(--pf-ink)]">Option A: Download Android Project Package (.zip)</span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] font-semibold">Direct Download</span>
                </div>
                <p className="text-xs text-[var(--pf-ink-sec)]">
                  Includes complete Gradle structure, AndroidManifest.xml, icons, and preconfigured GitHub Actions workflow.
                </p>
                <a
                  href="/api/export/android-project-zip"
                  download="personal-finance-android-twa.zip"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-[var(--pf-radius-btn)] bg-[var(--pf-pos)] hover:opacity-90 text-[var(--pf-on-pos)] font-semibold text-xs sm:text-sm transition cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Android TWA Project (.zip)</span>
                </a>
              </div>

              {/* Option B */}
              <div className="p-4 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[var(--pf-accent-ink)] shrink-0" />
                    <span className="font-bold text-[var(--pf-ink)]">Option B: 1-Click APK Generator (PWABuilder)</span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] font-semibold">Fastest (30 sec)</span>
                </div>
                <p className="text-xs text-[var(--pf-ink-sec)]">
                  Microsoft &amp; Google&apos;s official PWABuilder inspects this app&apos;s manifest and generates a signed Android APK ready for sideloading or Google Play.
                </p>
                <a
                  href={pwaBuilderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-[var(--pf-radius-btn)] bg-[var(--pf-accent)] hover:opacity-90 text-[var(--pf-on-accent)] font-semibold text-xs sm:text-sm transition cursor-pointer"
                >
                  <span>Generate Signed Android APK on PWABuilder</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>

              {/* Option C */}
              <div className="p-4 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <GithubIcon className="w-4 h-4 text-[var(--pf-accent-ink)] shrink-0" />
                    <span className="font-bold text-[var(--pf-ink)]">Option C: Automated GitHub Actions CI/CD</span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] font-semibold">Automated</span>
                </div>
                <p className="text-xs text-[var(--pf-ink-sec)]">
                  Configured in <code className="px-1 py-0.5 rounded bg-[var(--pf-surface)] text-[var(--pf-ink)] font-mono text-[11px]">.github/workflows/build-apk.yml</code>. Whenever you push commits, GitHub Actions compiles the Android APK and attaches it to Artifacts.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={copyWorkflow}
                    className="px-3 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] font-medium text-xs flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {hasCopiedWorkflow ? <Check className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{hasCopiedWorkflow ? 'Copied Workflow YAML' : 'Copy GitHub Workflow YAML'}</span>
                  </button>
                  <span className="text-[11px] text-[var(--pf-ink-muted)]">Configured in <code className="text-[var(--pf-ink-sec)]">.github/workflows/</code></span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: iOS Safari */}
          {activeTab === 'ios' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/25 text-xs sm:text-sm text-[var(--pf-ink-sec)]">
                <strong className="text-[var(--pf-accent-ink)] block font-semibold mb-1">
                  Apple iOS Safari Installation (iPhone &amp; iPad)
                </strong>
                iOS installs standalone web apps directly from Safari&apos;s Share sheet — with your app icon, fullscreen mode (no URL bar), and automatic updates:
              </div>

              {!isSecureContext && (
                <div className="p-3 rounded-[var(--pf-radius-btn)] bg-[var(--pf-ochre-bg)] border border-[var(--pf-ochre)]/30 text-xs text-[var(--pf-ink-sec)] space-y-2">
                  <strong className="text-[var(--pf-ochre-ink)] block font-semibold">
                    Recommended: Open over Tailscale HTTPS first
                  </strong>
                  <p className="leading-relaxed">
                    Safari requires <strong className="text-[var(--pf-ink)]">HTTPS</strong> for offline Service Worker caching and reliable standalone PWA storage. Run <code className="font-mono text-[var(--pf-ink)]">{tailscaleServeCmd}</code> on your NAS, then open your <code className="font-mono text-[var(--pf-ink)]">https://&lt;nas&gt;.&lt;tailnet&gt;.ts.net:8443</code> URL in Safari before adding to Home Screen.
                  </p>
                </div>
              )}

              <div className="space-y-3 text-xs sm:text-sm">
                <div className="p-3.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">1</span>
                  <div>
                    <span className="font-semibold text-[var(--pf-ink)] block mb-0.5">Tap the Share Icon</span>
                    <span className="text-[var(--pf-ink-sec)]">In Safari&apos;s bottom toolbar, tap the <strong className="text-[var(--pf-ink)]">Share</strong> button (the square with an arrow pointing up).</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">2</span>
                  <div>
                    <span className="font-semibold text-[var(--pf-ink)] block mb-0.5">Add to Home Screen</span>
                    <span className="text-[var(--pf-ink-sec)]">Scroll down in the share sheet and tap <strong className="text-[var(--pf-ink)]">&ldquo;Add to Home Screen&rdquo;</strong>, then tap <strong className="text-[var(--pf-ink)]">Add</strong> in the top right.</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">3</span>
                  <div>
                    <span className="font-semibold text-[var(--pf-ink)] block mb-0.5">Launch Like Native App</span>
                    <span className="text-[var(--pf-ink-sec)]">The app icon will appear on your home screen and run standalone with full offline caching.</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: ZimaOS & Docker Container Icon */}
          {activeTab === 'zimaos' && (
            <div className="space-y-4 text-xs sm:text-sm">
              <div className="p-3.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/25 text-[var(--pf-ink-sec)] flex items-start gap-3">
                <Box className="w-5 h-5 text-[var(--pf-pos-ink)] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[var(--pf-pos-ink)] block font-semibold mb-0.5">
                    Match ZimaOS / CasaOS Container Icon to the Application
                  </strong>
                  ZimaOS and self-hosted Docker dashboards (CasaOS, Unraid, Portainer) fetch app icons directly from your deployed app or accept custom icon URLs.
                </div>
              </div>

              {/* Live Application Icon Preview & Direct Copy URLs */}
              <div className="p-4 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] space-y-4">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-[var(--pf-radius-sm)] bg-[var(--pf-canvas)] border border-[var(--pf-border)] p-2 flex items-center justify-center shrink-0 shadow-sm overflow-hidden">
                    {!iconError ? (
                      <img
                        src="/icon.svg"
                        alt="Personal Finance Official Application Logo"
                        width={48}
                        height={48}
                        loading="eager"
                        decoding="async"
                        onError={() => setIconError(true)}
                        className="w-12 h-12 object-contain"
                      />
                    ) : (
                      <BrandIcon showContainer={false} size={48} className="w-12 h-12 text-[var(--pf-pos-ink)]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[var(--pf-ink)]">Official Emerald Sigil Icon</h3>
                    <p className="text-xs text-[var(--pf-ink-sec)]">Identical high-res logo used for Web, Android WebAPK, PWA &amp; ZimaOS containers</p>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[var(--pf-border)]">
                  <label className="text-xs font-semibold text-[var(--pf-ink-sec)] block">ZimaOS Container Icon URLs</label>

                  {/* SVG Icon URL */}
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-canvas)] border border-[var(--pf-border)]">
                    <div className="truncate font-mono text-[11px] text-[var(--pf-pos-ink)]">
                      {svgIconUrl}
                    </div>
                    <button
                      type="button"
                      onClick={copySvgUrl}
                      className="px-3 py-1 rounded-[6px] bg-[var(--pf-surface)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] font-medium text-xs flex items-center gap-1.5 transition shrink-0 cursor-pointer"
                    >
                      {hasCopiedSvgUrl ? <Check className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{hasCopiedSvgUrl ? 'Copied' : 'Copy SVG'}</span>
                    </button>
                  </div>

                  {/* PNG Icon URL */}
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-canvas)] border border-[var(--pf-border)]">
                    <div className="truncate font-mono text-[11px] text-[var(--pf-pos-ink)]">
                      {pngIconUrl}
                    </div>
                    <button
                      type="button"
                      onClick={copyPngUrl}
                      className="px-3 py-1 rounded-[6px] bg-[var(--pf-surface)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] font-medium text-xs flex items-center gap-1.5 transition shrink-0 cursor-pointer"
                    >
                      {hasCopiedPngUrl ? <Check className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{hasCopiedPngUrl ? 'Copied' : 'Copy PNG'}</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--pf-border)]">
                  <a
                    href="/icon.svg"
                    download="personal-finance-zimaos-icon.svg"
                    className="px-3 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-pos-bg)] hover:opacity-90 text-[var(--pf-pos-ink)] border border-[var(--pf-pos)]/30 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download SVG Icon</span>
                  </a>
                  <a
                    href="/pwa-512x512.png"
                    download="personal-finance-zimaos-icon.png"
                    className="px-3 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PNG (512×512)</span>
                  </a>
                </div>
              </div>

              {/* 3-Step ZimaOS Instructions */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[var(--pf-ink-sec)] uppercase tracking-wider">
                  3-Step ZimaOS / CasaOS Instructions:
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-3 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)]">
                    <span className="w-5 h-5 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] flex items-center justify-center font-bold text-[10px] mb-2">1</span>
                    <span className="font-medium text-[var(--pf-ink)] block mb-1">Edit App in ZimaOS</span>
                    <span className="text-[var(--pf-ink-sec)]">In ZimaOS dashboard, hover over the container and click <strong className="text-[var(--pf-ink)]">&ldquo;...&rdquo; &rarr; &ldquo;Edit App&rdquo;</strong>.</span>
                  </div>
                  <div className="p-3 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)]">
                    <span className="w-5 h-5 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] flex items-center justify-center font-bold text-[10px] mb-2">2</span>
                    <span className="font-medium text-[var(--pf-ink)] block mb-1">Paste Icon URL</span>
                    <span className="text-[var(--pf-ink-sec)]">In the <strong className="text-[var(--pf-ink)]">Icon URL</strong> field, paste <code className="text-[var(--pf-pos-ink)] font-mono text-[10px] break-all">{svgIconUrl}</code> or <code className="text-[var(--pf-pos-ink)] font-mono text-[10px]">/icon.svg</code>.</span>
                  </div>
                  <div className="p-3 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)]">
                    <span className="w-5 h-5 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] flex items-center justify-center font-bold text-[10px] mb-2">3</span>
                    <span className="font-medium text-[var(--pf-ink)] block mb-1">Save &amp; Enjoy</span>
                    <span className="text-[var(--pf-ink-sec)]">Click <strong className="text-[var(--pf-ink)]">Save</strong> — ZimaOS dashboard now displays the exact application icon!</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/40 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-xs text-[var(--pf-ink-sec)] min-w-0">
            <Layers className="w-4 h-4 text-[var(--pf-pos-ink)] shrink-0" />
            <span className="truncate">Standalone PWA &amp; WebAPK Ready</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="pf-pressable min-h-[40px] sm:min-h-0 px-4 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] text-xs font-semibold transition cursor-pointer shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
