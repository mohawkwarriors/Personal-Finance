import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  Smartphone,
  GitBranch,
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
  HardDrive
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
    isAndroid,
    isSecureContext,
    hasServiceWorker,
    manifestLoaded,
    install,
  } = usePWAInstall();
  const [activeTab, setActiveTab] = useState<'pwa' | 'apk' | 'ios' | 'zimaos'>(isIOS ? 'ios' : 'pwa');
  const [hasCopiedWorkflow, setHasCopiedWorkflow] = useState(false);
  const [hasCopiedSvgUrl, setHasCopiedSvgUrl] = useState(false);
  const [hasCopiedPngUrl, setHasCopiedPngUrl] = useState(false);
  const [hasCopiedOrigin, setHasCopiedOrigin] = useState(false);
  const [hasCopiedTailscaleCmd, setHasCopiedTailscaleCmd] = useState(false);
  const [installStatus, setInstallStatus] = useState<string | null>(null);
  const [iconError, setIconError] = useState(false);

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
    setTimeout(() => setHasCopiedSvgUrl(false), 2000);
  };

  const copyPngUrl = () => {
    copyText(pngIconUrl);
    setHasCopiedPngUrl(true);
    setTimeout(() => setHasCopiedPngUrl(false), 2000);
  };

  const copyOriginUrl = () => {
    if (!currentAppUrl) return;
    copyText(currentAppUrl);
    setHasCopiedOrigin(true);
    setTimeout(() => setHasCopiedOrigin(false), 2000);
  };

  const copyTailscaleCmd = () => {
    copyText(tailscaleServeCmd);
    setHasCopiedTailscaleCmd(true);
    setTimeout(() => setHasCopiedTailscaleCmd(false), 2000);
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
        setTimeout(() => onClose(), 1500);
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
    setTimeout(() => setHasCopiedWorkflow(false), 2000);
  };

  return createPortal(
    <div
      ref={modalRef}
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Install Personal Finance App"
    >
      <div 
        className="w-full max-w-xl bg-[#121214] border border-[#27272A] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#27272A] flex items-center justify-between shrink-0 bg-[#18181B]/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-zinc-100 flex items-center gap-2">
                Install as Android App
                {isInstalled && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    Installed
                  </span>
                )}
              </h2>
              <p className="text-xs text-zinc-400">
                PWA WebAPK & Standalone APK with GitHub Over-The-Air (OTA) Updates
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-[#27272A] transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex overflow-x-auto no-scrollbar border-b border-[#27272A] px-4 sm:px-5 bg-[#18181B]/30 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('pwa')}
            className={clsx(
              "py-3 px-3 text-xs sm:text-sm font-medium border-b-2 transition flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0",
              activeTab === 'pwa'
                ? "border-emerald-500 text-emerald-400 font-semibold"
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            )}
          >
            <Smartphone className="w-4 h-4" />
            <span>1. Android Web App (WebAPK)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('apk')}
            className={clsx(
              "py-3 px-3 text-xs sm:text-sm font-medium border-b-2 transition flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0",
              activeTab === 'apk'
                ? "border-emerald-500 text-emerald-400 font-semibold"
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            )}
          >
            <GithubIcon className="w-4 h-4" />
            <span>2. APK + GitHub OTA</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ios')}
            className={clsx(
              "py-3 px-3 text-xs sm:text-sm font-medium border-b-2 transition flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0",
              activeTab === 'ios'
                ? "border-emerald-500 text-emerald-400 font-semibold"
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            )}
          >
            <Share2 className="w-4 h-4" />
            <span>3. iOS Safari</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('zimaos')}
            className={clsx(
              "py-3 px-3 text-xs sm:text-sm font-medium border-b-2 transition flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0",
              activeTab === 'zimaos'
                ? "border-emerald-500 text-emerald-400 font-semibold"
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            )}
          >
            <Box className="w-4 h-4" />
            <span>4. ZimaOS & Container Icon</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
          {/* TAB 1: Android PWA (WebAPK) */}
          {activeTab === 'pwa' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs sm:text-sm text-emerald-200 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-emerald-300 block font-semibold mb-0.5">
                    Recommended for Android: Google WebAPK with Auto OTA Updates
                  </strong>
                  Installing via Chrome on Android automatically mints a native <strong>WebAPK</strong>.
                  It sits in your Android App Drawer, supports Android notifications, runs full screen without a browser URL bar, and <strong>automatically updates over the air</strong> whenever you push code changes!
                </div>
              </div>

              {/* Live WebAPK Readiness Diagnostics */}
              <div className="p-3.5 rounded-xl bg-[#18181B] border border-[#27272A] space-y-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 block">
                  Chrome WebAPK Readiness ({currentAppUrl || 'current host'})
                </span>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#121214] border border-[#27272A]">
                    <span className="text-zinc-300">HTTPS Secure</span>
                    <span className={isSecureContext ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                      {isSecureContext ? 'Ready' : 'HTTP Only'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#121214] border border-[#27272A]">
                    <span className="text-zinc-300">Service Worker</span>
                    <span className={hasServiceWorker ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                      {hasServiceWorker ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#121214] border border-[#27272A]">
                    <span className="text-zinc-300">Web Manifest</span>
                    <span className={manifestLoaded ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                      {manifestLoaded ? 'Valid PNGs' : 'Missing'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#121214] border border-[#27272A]">
                    <span className="text-zinc-300">Install Prompt</span>
                    <span className={isInstallable ? 'text-emerald-400 font-semibold' : 'text-zinc-400 font-medium'}>
                      {isInstallable ? 'Ready' : isInstalled ? 'Installed' : 'Waiting'}
                    </span>
                  </div>
                </div>

                {!isSecureContext && (
                  <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 space-y-2.5">
                    <strong className="text-amber-300 block font-semibold">
                      {isTailscaleHost
                        ? 'Tailscale IP over HTTP detected — enable private Tailscale HTTPS:'
                        : 'Why Chrome shows "This app cannot be installed" / "Create shortcut":'}
                    </strong>
                    <p className="text-amber-100/90 leading-relaxed">
                      You are viewing this app over plain <code>http://</code>. Android Chrome only mints a standalone <strong>WebAPK</strong> (and iOS Safari only enables offline Service Worker caching) over <strong>HTTPS</strong>.
                    </p>
                    <ol className="list-decimal pl-4 space-y-1 text-amber-100/85">
                      <li>In Tailscale Admin (<strong>DNS</strong>), enable <strong>MagicDNS</strong> and <strong>HTTPS Certificates</strong>.</li>
                      <li>Run this on your NAS / ZimaOS host (private to your Tailnet — not public):</li>
                    </ol>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-black/40 border border-amber-500/20 text-[11px] text-emerald-300 font-mono truncate">
                        {tailscaleServeCmd}
                      </code>
                      <button
                        type="button"
                        onClick={copyTailscaleCmd}
                        className="px-2.5 py-1.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/30 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {hasCopiedTailscaleCmd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{hasCopiedTailscaleCmd ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <p className="text-[11px] text-amber-100/80 leading-relaxed">
                      Run <code>tailscale serve status</code> to get your <code>https://&lt;nas&gt;.&lt;tailnet&gt;.ts.net:8443</code> URL, open it in Chrome (Android) or Safari (iOS), and tap <strong>Install</strong>.
                    </p>
                    {currentAppUrl && !isTailscaleHost && (
                      <div className="pt-1 border-t border-amber-500/20 space-y-1.5">
                        <span className="text-[11px] text-amber-100/75 block">
                          Current HTTP origin (or use Cloudflare Tunnel / reverse proxy with Let&apos;s Encrypt):
                        </span>
                        <div className="flex items-center gap-2">
                          <code className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-black/40 border border-amber-500/20 text-[11px] text-amber-200 truncate">
                            {currentAppUrl}
                          </code>
                          <button
                            type="button"
                            onClick={copyOriginUrl}
                            className="px-2.5 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/30 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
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
              <div className="p-4 rounded-xl bg-[#18181B] border border-[#27272A] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-sm font-medium text-zinc-200 block">Direct Installation</span>
                    <span className="text-xs text-zinc-400">Install onto your Android home screen right now</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleInstallClick}
                    className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-zinc-950 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 cursor-pointer shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    <span>{isInstallable ? 'Install Web App (WebAPK)' : 'Install on Android'}</span>
                  </button>
                </div>

                {installStatus && (
                  <div className="text-xs text-amber-300 bg-amber-500/10 p-2.5 rounded-lg border border-amber-500/20">
                    {installStatus}
                  </div>
                )}
              </div>

              {/* Manual Chrome Menu Instructions */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
                  If the browser prompt does not pop up automatically:
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-[#18181B] border border-[#27272A]">
                    <span className="w-5 h-5 rounded-full bg-zinc-800 text-zinc-300 flex items-center justify-center font-bold text-[10px] mb-2">1</span>
                    <span className="font-medium text-zinc-200 block mb-1">Open Chrome Menu</span>
                    <span className="text-zinc-400">Tap the <strong>three dots (⋮)</strong> in Chrome's top-right corner.</span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#18181B] border border-[#27272A]">
                    <span className="w-5 h-5 rounded-full bg-zinc-800 text-zinc-300 flex items-center justify-center font-bold text-[10px] mb-2">2</span>
                    <span className="font-medium text-zinc-200 block mb-1">Tap Install</span>
                    <span className="text-zinc-400">Tap <strong>"Install App"</strong> or <strong>"Add to Home screen"</strong>.</span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#18181B] border border-[#27272A]">
                    <span className="w-5 h-5 rounded-full bg-zinc-800 text-zinc-300 flex items-center justify-center font-bold text-[10px] mb-2">3</span>
                    <span className="font-medium text-zinc-200 block mb-1">Enjoy WebAPK</span>
                    <span className="text-zinc-400">Android creates the native WebAPK with full OTA updates.</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Android APK tied to GitHub for OTA */}
          {activeTab === 'apk' && (
            <div className="space-y-4 text-xs sm:text-sm">
              <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-200 flex items-start gap-3">
                <RefreshCw className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-blue-300 block font-semibold mb-0.5">
                    How APKs with GitHub Over-The-Air (OTA) Updates Work
                  </strong>
                  Android Trusted Web Activity (TWA) wraps your web application into a signed <code className="px-1 py-0.5 rounded bg-blue-900/50 text-blue-300 font-mono text-xs">.apk</code> file.
                  Because the APK loads the web shell, <strong>every GitHub commit or deployment instantly updates the app on Android over the air</strong> with zero re-installations needed.
                </div>
              </div>

              {/* Option A: Direct Android Project & APK Package Download */}
              <div className="p-4 rounded-xl bg-[#18181B] border border-[#27272A] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Download className="w-4 h-4 text-emerald-400" />
                    <span className="font-bold text-zinc-200">Option A: Download Android Project Package (.zip)</span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-semibold">Direct Download</span>
                </div>
                <p className="text-xs text-zinc-400">
                  Includes complete Gradle structure, AndroidManifest.xml, icons, and preconfigured GitHub Actions workflow. Ready to open in Android Studio or push directly to GitHub for automated OTA builds.
                </p>
                <a
                  href="/api/export/android-project-zip"
                  download="personal-finance-android-twa.zip"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs sm:text-sm transition cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Android TWA Project (.zip)</span>
                </a>
              </div>

              {/* Option B: PWABuilder 1-click APK */}
              <div className="p-4 rounded-xl bg-[#18181B] border border-[#27272A] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-400" />
                    <span className="font-bold text-zinc-200">Option B: 1-Click APK Generator (PWABuilder)</span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 font-semibold">Fastest (30 sec)</span>
                </div>
                <p className="text-xs text-zinc-400">
                  Microsoft & Google's official PWABuilder inspects this app's manifest and generates a signed Android APK (`.apk` & `.aab`) ready for sideloading or Google Play.
                </p>
                <a
                  href={pwaBuilderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs sm:text-sm transition cursor-pointer"
                >
                  <span>Generate Signed Android APK on PWABuilder</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>

              {/* Option C: GitHub Actions Automated CI/CD */}
              <div className="p-4 rounded-xl bg-[#18181B] border border-[#27272A] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <GithubIcon className="w-4 h-4 text-purple-400" />
                    <span className="font-bold text-zinc-200">Option C: Automated GitHub Actions CI/CD</span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-purple-500/20 text-purple-400 font-semibold">Automated</span>
                </div>
                <p className="text-xs text-zinc-400">
                  Configured in <code className="px-1 py-0.5 rounded bg-zinc-800 text-zinc-300 font-mono text-[11px]">.github/workflows/build-apk.yml</code>. Whenever you push commits to GitHub, GitHub Actions compiles the Android APK and attaches it to Releases/Artifacts!
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={copyWorkflow}
                    className="px-3 py-1.5 rounded-lg bg-[#27272A] hover:bg-zinc-700 text-zinc-200 font-medium text-xs flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {hasCopiedWorkflow ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{hasCopiedWorkflow ? 'Copied Workflow YAML' : 'Copy GitHub Workflow YAML'}</span>
                  </button>
                  <span className="text-[11px] text-zinc-400">Configured in <code className="text-zinc-300">.github/workflows/</code></span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: iOS Safari */}
          {activeTab === 'ios' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-purple-500/10 border border-purple-500/20 text-xs sm:text-sm text-purple-200">
                <strong className="text-purple-300 block font-semibold mb-1">
                  Apple iOS Safari Installation (iPhone & iPad)
                </strong>
                iOS installs standalone web apps directly from Safari&apos;s Share sheet — with your app icon, fullscreen mode (no URL bar), and automatic updates:
              </div>

              {!isSecureContext && (
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 space-y-2">
                  <strong className="text-amber-300 block font-semibold">
                    Recommended: Open over Tailscale HTTPS first
                  </strong>
                  <p className="text-amber-100/90 leading-relaxed">
                    Safari requires <strong>HTTPS</strong> for offline Service Worker caching and reliable standalone PWA storage. Run <code>{tailscaleServeCmd}</code> on your NAS, then open your <code>https://&lt;nas&gt;.&lt;tailnet&gt;.ts.net:8443</code> URL in Safari before adding to Home Screen.
                  </p>
                </div>
              )}

              <div className="space-y-3 text-xs sm:text-sm">
                <div className="p-3.5 rounded-xl bg-[#18181B] border border-[#27272A] flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-purple-500/20 text-purple-400 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">1</span>
                  <div>
                    <span className="font-semibold text-zinc-200 block mb-0.5">Tap the Share Icon</span>
                    <span className="text-zinc-400">In Safari's bottom toolbar, tap the <strong>Share</strong> button (the square with an arrow pointing up).</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#18181B] border border-[#27272A] flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-purple-500/20 text-purple-400 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">2</span>
                  <div>
                    <span className="font-semibold text-zinc-200 block mb-0.5">Add to Home Screen</span>
                    <span className="text-zinc-400">Scroll down in the share sheet and tap <strong>"Add to Home Screen"</strong>, then tap <strong>Add</strong> in the top right.</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#18181B] border border-[#27272A] flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-purple-500/20 text-purple-400 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">3</span>
                  <div>
                    <span className="font-semibold text-zinc-200 block mb-0.5">Launch Like Native App</span>
                    <span className="text-zinc-400">The app icon will appear on your home screen and run standalone with full offline caching.</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: ZimaOS & Docker Container Icon */}
          {activeTab === 'zimaos' && (
            <div className="space-y-4 text-xs sm:text-sm">
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-200 flex items-start gap-3">
                <Box className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-emerald-300 block font-semibold mb-0.5">
                    Match ZimaOS / CasaOS Container Icon to the Application
                  </strong>
                  ZimaOS and self-hosted Docker dashboards (CasaOS, Unraid, Portainer) fetch app icons directly from your deployed app or accept custom icon URLs.
                </div>
              </div>

              {/* Live Application Icon Preview & Direct Copy URLs */}
              <div className="p-4 rounded-xl bg-[#18181B] border border-[#27272A] space-y-4">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-[#09090b] border border-[#27272A] p-2 flex items-center justify-center shrink-0 shadow-lg overflow-hidden">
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
                      <BrandIcon showContainer={false} size={48} className="w-12 h-12 text-emerald-400" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-zinc-100">Official Emerald Sigil Icon</h3>
                    <p className="text-xs text-zinc-400">Identical high-res logo used for Web, Android WebAPK, PWA & ZimaOS containers</p>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#27272A]">
                  <label className="text-xs font-semibold text-zinc-300 block">ZimaOS Container Icon URLs</label>
                  
                  {/* SVG Icon URL */}
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#09090b] border border-[#27272A]">
                    <div className="truncate font-mono text-[11px] text-emerald-400">
                      {svgIconUrl}
                    </div>
                    <button
                      onClick={copySvgUrl}
                      className="px-3 py-1 rounded-md bg-[#27272A] hover:bg-zinc-700 text-zinc-200 font-medium text-xs flex items-center gap-1.5 transition shrink-0 cursor-pointer"
                    >
                      {hasCopiedSvgUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{hasCopiedSvgUrl ? 'Copied SVG URL' : 'Copy SVG URL'}</span>
                    </button>
                  </div>

                  {/* PNG Icon URL */}
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#09090b] border border-[#27272A]">
                    <div className="truncate font-mono text-[11px] text-emerald-400">
                      {pngIconUrl}
                    </div>
                    <button
                      onClick={copyPngUrl}
                      className="px-3 py-1 rounded-md bg-[#27272A] hover:bg-zinc-700 text-zinc-200 font-medium text-xs flex items-center gap-1.5 transition shrink-0 cursor-pointer"
                    >
                      {hasCopiedPngUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{hasCopiedPngUrl ? 'Copied PNG URL' : 'Copy PNG URL'}</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#27272A]">
                  <a
                    href="/icon.svg"
                    download="personal-finance-zimaos-icon.svg"
                    className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/30 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download SVG Icon</span>
                  </a>
                  <a
                    href="/pwa-512x512.png"
                    download="personal-finance-zimaos-icon.png"
                    className="px-3 py-2 rounded-xl bg-[#27272A] hover:bg-zinc-700 text-zinc-200 border border-[#3f3f46] font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PNG Icon (512x512)</span>
                  </a>
                </div>
              </div>

              {/* 3-Step ZimaOS Instructions */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
                  3-Step ZimaOS / CasaOS Instructions:
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-[#18181B] border border-[#27272A]">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-[10px] mb-2">1</span>
                    <span className="font-medium text-zinc-200 block mb-1">Edit App in ZimaOS</span>
                    <span className="text-zinc-400">In ZimaOS dashboard, hover over the container and click <strong>"..." &rarr; "Edit App"</strong>.</span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#18181B] border border-[#27272A]">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-[10px] mb-2">2</span>
                    <span className="font-medium text-zinc-200 block mb-1">Paste Icon URL</span>
                    <span className="text-zinc-400">In the <strong>Icon URL</strong> field, paste <code className="text-emerald-400 font-mono text-[10px]">{svgIconUrl}</code> or relative path <code className="text-emerald-400 font-mono text-[10px]">/icon.svg</code>.</span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#18181B] border border-[#27272A]">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-[10px] mb-2">3</span>
                    <span className="font-medium text-zinc-200 block mb-1">Save & Enjoy</span>
                    <span className="text-zinc-400">Click <strong>Save</strong> — ZimaOS dashboard now displays the exact application icon!</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[#27272A] bg-[#18181B]/40 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Layers className="w-4 h-4 text-emerald-400" />
            <span>Standalone PWA & WebAPK Ready</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl bg-[#27272A] hover:bg-zinc-700 text-zinc-200 text-xs font-semibold transition cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
