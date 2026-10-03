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

// Safe deferred PWA service worker registration in top-level browsing context (never inside iframe)
if (typeof window !== 'undefined' && 'serviceWorker' in navigator && window.self === window.top) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' })
      .then((reg) => {
        // Service worker registered successfully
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
  });
}
