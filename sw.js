const CACHE_NAME = 'notulen-pwa-v4';

const STATIC_ASSETS = [
  './',
  './index.html',
  './workspace.html',
  './css/style.css',
  './js/config.js',
  './js/language-detection.js',
  './js/landing.js',
  './js/speech.js',
  './js/storage.js',
  './js/api.js',
  './js/app.js',
  './manifest.json'
];

// Pre-cache aset statis inti saat instalasi
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    })
  );
  self.skipWaiting();
});

// Bersihkan cache versi lama saat aktivasi
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

// Strategi Fetch: Network-Only untuk Google Apps Script, Cache-First untuk aset statis
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Network-Only untuk request ke Google Apps Script
  if (
    url.hostname === 'script.google.com' ||
    url.hostname === 'script.googleusercontent.com'
  ) {
    event.respondWith(fetch(event.request));
    return;
  }

  // Hanya cache request GET untuk aset statis
  if (event.request.method !== 'GET') {
    return;
  }

  // Cache-First dengan fallback network
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(event.request).then((networkResponse) => {
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          networkResponse.type === 'basic'
        ) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      });
    })
  );
});