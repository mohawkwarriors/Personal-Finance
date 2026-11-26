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
import './index.css';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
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
}
