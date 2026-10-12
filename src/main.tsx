// Suppress Vite dev WebSocket disconnection logs in iframe environment
if (typeof window !== 'undefined') {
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

// In development / iframe environment, clean up any service worker to prevent blank screen caching
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.DEV) {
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
  } else {
    // Only register in production
    const registerSW = () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' })
        .catch((err) => {
          console.warn('PWA registration skipped or failed:', err);
        });
    };

    if (document.readyState === 'complete') {
      registerSW();
    } else {
      window.addEventListener('load', registerSW);
    }
  }
}

