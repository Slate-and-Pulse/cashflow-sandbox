const CACHE_NAME = 'cashflow-sandbox-v__APP_VERSION__';

const PRECACHE_URLS = [
  './',
  './index.html',
  './landing.css',
  './landingInstall.js',
  './app/',
  './app/index.html',
  './app.css',
  './web.js',
  './snapshot.js',
  './manifest.webmanifest',
  './privacy.html',
  './favicon-32.png',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png',
];

const ICON_EXT_RE = /\.(png|ico|svg)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    // Never cache or intercept cross-origin requests
    return;
  }

  // Cache-first + background refresh for static icons
  if (ICON_EXT_RE.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: true });
        const networkPromise = fetch(req)
          .then((res) => {
            if (res && res.ok) {
              cache.put(req, res.clone());
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
    return;
  }

  // Network-first with ignoreSearch cache fallback for HTML, JS, CSS, manifest
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) {
          cache.put(req, fresh.clone());
        }
        return fresh;
      } catch {
        const cached = await cache.match(req, { ignoreSearch: true });
        if (cached) return cached;
        if (req.mode === 'navigate') {
          if (url.pathname === '/app' || url.pathname.startsWith('/app/')) {
            const appFallback = await cache.match('./app/index.html', { ignoreSearch: true });
            if (appFallback) return appFallback;
          }
          const fallback = await cache.match('./index.html', { ignoreSearch: true });
          if (fallback) return fallback;
        }
        throw new Error('Offline and not cached');
      }
    })
  );
});
