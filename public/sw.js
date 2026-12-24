const CACHE_NAME = 'ruangaset-pwa-v10';
const APP_SHELL = [
  '/',
  '/index.html',
  '/admin.html',
  '/owner.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          APP_SHELL.map((url) =>
            fetch(url, { cache: 'no-store' })
              .then((res) => (res.ok ? cache.put(url, res) : null))
              .catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        const oldKeys = keys.filter((k) => k !== CACHE_NAME);
        return Promise.all(oldKeys.map((k) => caches.delete(k))).then(() => oldKeys.length > 0);
      })
      .then(async (upgradedFromOldVersion) => {
        await self.clients.claim();
        const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of clients) {
          client.postMessage({ type: 'SW_UPDATED', cache: CACHE_NAME });
          // Jika aplikasi terinstall sedang memakai versi lama (termasuk v1),
          // otomatis muat ulang ke versi terbaru TANPA perlu uninstall/install ulang!
          if (upgradedFromOldVersion && typeof client.navigate === 'function') {
            client.navigate(client.url).catch(() => {});
          }
        }
      })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Jangan pernah cache request API atau SSE stream — selalu real-time langsung ke server!
  if (url.pathname.startsWith('/api/')) {
    return;
  }

  // Untuk halaman HTML (index, admin, owner) & manifest: selalu bypass HTTP cache
  if (
    request.mode === 'navigate' ||
    url.pathname.endsWith('.html') ||
    url.pathname === '/manifest.webmanifest'
  ) {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(url.pathname, copy));
          }
          return res;
        })
        .catch(() => caches.match(url.pathname).then((hit) => hit || caches.match('/')))
    );
    return;
  }

  // Aset statis (JS/CSS/ikon): network-first dengan fallback cache untuk mode offline
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
  }
});
