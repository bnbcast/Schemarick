/* Schemarick service worker — bump SCHEMARICK_VERSION on every JS/CSS-changing release. */
const SCHEMARICK_VERSION = '1.4.0'; // keep in sync with package.json
const STATIC = `schemarick-static-v${SCHEMARICK_VERSION}`;
const RUNTIME = `schemarick-runtime-v${SCHEMARICK_VERSION}`;
// Scope-relative paths so the SW works at '/' and under a '/Schemarick/' subpath (GitHub Pages).
const BASE = new URL('./', self.location.href).pathname;
const SHELL = [BASE, BASE + 'index.html', BASE + 'manifest.webmanifest', BASE + 'favicon.svg',
  BASE + 'icons/icon-192.png', BASE + 'icons/icon-512.png', BASE + 'icons/icon-maskable-512.png'];
const SHELL_PAGE = BASE + 'index.html';

self.addEventListener('install', (e) => {
  e.waitUntil(Promise.allSettled(SHELL.map((u) => caches.open(STATIC).then((c) => c.add(u))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== STATIC && k !== RUNTIME).map((k) => c.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.hostname.endsWith('wikimedia.org') && request.destination === 'image') {
    // Real-photo thumbnails: cache-first so repeat Compare views are instant offline too.
    e.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((r) => {
      if (r.ok || r.type === 'opaque') caches.open(RUNTIME).then((cs) => cs.put(request, r.clone()));
      return r;
    }).catch(() => hit)));
    return;
  }
  if (url.origin !== self.location.origin) return; // datasheets / DigiKey: browser handles, never cached
  if (request.headers.has('range')) return;
  if (request.mode === 'navigate') {
    e.respondWith(fetch(request).then((r) => {
      if (r.ok) { const c = r.clone(); caches.open(STATIC).then((cs) => cs.put(SHELL_PAGE, c)); return r; }
      // CI §7.1: GH Pages serves the app shell as 404.html body for deep paths — boot from the fresh body.
      if (r.status === 404 && url.pathname.startsWith(BASE)) {
        const c = r.clone();
        caches.open(STATIC).then((cs) => cs.put(SHELL_PAGE, c));
        return r;
      }
      return caches.match(SHELL_PAGE).then((hit) => hit || r);
    }).catch(() => caches.match(SHELL_PAGE)));
    return;
  }
  if (['script', 'style', 'font', 'image', 'worker'].includes(request.destination)) {
    e.respondWith(caches.match(request).then((hit) => hit ||
      fetch(request).then((r) => {
        if (r.ok) caches.open(RUNTIME).then((cs) => cs.put(request, r.clone()));
        return r;
      })));
  }
});
