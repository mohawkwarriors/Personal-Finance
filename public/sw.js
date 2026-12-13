// Personal Finance PWA Service Worker
const CACHE_NAME = 'finance-pwa-v1';

const STATIC_ASSETS = [
  '/',
  '/manifest.json',
  '/favicon.svg',
  '/icon.svg',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('PWA precache partial failure:', err);
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const lowerPath = url.pathname.toLowerCase();

  // Do not intercept non-GET requests or cross-origin requests (strict equality)
  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  // Never intercept or cache API requests (case-insensitive) or dev module paths
  if (
    lowerPath === '/api' ||
    lowerPath.startsWith('/api/') ||
    lowerPath.startsWith('/@') ||
    lowerPath.startsWith('/src/') ||
    lowerPath.startsWith('/node_modules/') ||
    url.search.includes('import')
  ) {
    return;
  }

  // Network-first with offline shell fallback for SPA navigations (ensures WebAPK start_url works offline)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', clone));
          }
          return networkResponse;
        })
        .catch(async () => (await caches.match('/')) || (await caches.match(request)))
    );
    return;
  }

  // Stale-while-revalidate for non-JSON static assets only
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          const contentType = (networkResponse?.headers?.get('content-type') || '').toLowerCase();
          if (
            networkResponse &&
            networkResponse.status === 200 &&
            networkResponse.type === 'basic' &&
            !contentType.includes('application/json')
          ) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, responseToCache);
            });
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});

