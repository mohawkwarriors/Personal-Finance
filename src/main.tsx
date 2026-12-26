// Suppress Vite dev WebSocket disconnection logs in dev/iframe environments only
if (import.meta.env.DEV && typeof window !== 'undefined') {
  const isViteWs = (val: any) => {
    if (!val) return false;
    const s = typeof val === 'string' ? val : (val.message || String(val));
    return s.includes('[vite]') || s.includes('WebSocket') || s.includes('vite:');
  };
  const origError = console.error;
  console.error = (...args: any[]) => {
    if (args.length > 0 && isViteWs(args[0])) return;
    origError.apply(console, args);
  };
  const origWarn = console.warn;
  console.warn = (...args: any[]) => {
    if (args.length > 0 && isViteWs(args[0])) return;
    origWarn.apply(console, args);
  };
}

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { installCsrfFetchInterceptor } from './lib/csrfFetch';
import '@fontsource-variable/inter';
import '@fontsource/geist-mono/400.css';
import '@fontsource/geist-mono/500.css';
import '@fontsource/geist-mono/600.css';
import './index.css';

installCsrfFetchInterceptor();

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <ErrorBoundary>
        <AuthGate>
          <App />
        </AuthGate>
      </ErrorBoundary>
    </StrictMode>,
  );
}

// In development, clean up any stale service worker to prevent cached blank screens
// (In production, VitePWA's injected registerSW.js handles single-source registration)
if (import.meta.env.DEV && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((registrations) => {
    for (const registration of registrations) {
      registration.unregister().catch(() => {});
    }
  });
  if ('caches' in window) {
    caches.keys().then((keys) => {
      keys.forEach((key) => caches.delete(key));
    });
  }
} else if (import.meta.env.PROD && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  // When a new Workbox SW activates (after NAS rebuilds), reload immediately so
  // installed Android WebAPKs / iOS PWAs don't stay stuck on the previously cached bundle.
  let hadController = Boolean(navigator.serviceWorker.controller);
  let hasReloadedForSw = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) {
      hadController = true;
      return;
    }
    if (hasReloadedForSw) return;
    hasReloadedForSw = true;
    window.location.reload();
  });

  let lastSwCheckAt = 0;
  const checkForNewServiceWorker = () => {
    const now = Date.now();
    if (now - lastSwCheckAt < 30_000) return;
    lastSwCheckAt = now;
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => reg?.update().catch(() => {}))
      .catch(() => {});
  };

  window.addEventListener('focus', checkForNewServiceWorker);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkForNewServiceWorker();
    }
  });
}
