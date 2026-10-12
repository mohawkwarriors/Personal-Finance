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
import './index.css';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

// Reliable PWA service worker registration for Android, desktop and mobile
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const registerSW = () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' })
      .then((reg) => {
        if (reg.installing) {
          console.log('PWA ServiceWorker installing');
        } else if (reg.waiting) {
          console.log('PWA ServiceWorker waiting');
        } else if (reg.active) {
          console.log('PWA ServiceWorker active');
        }
      })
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
