// SPDX-License-Identifier: MIT
/* Schemarick service worker — bump SCHEMARICK_VERSION on every JS/CSS-changing release.
   1.5.0 fixes the blank-black refresh bug: the version had been stuck at 1.4.0 across many
   deploys, so browsers never installed a new SW; combined with HTTP-cached stale index.html
   (old chunk hashes -> 404 JS -> nothing boots) and an unguarded response.clone() that threw
   "Response body is already used" as an uncaught promise rejection. */

interface SWExtendableEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}

interface SWFetchEvent extends SWExtendableEvent {
  readonly request: Request;
  respondWith(response: Response | Promise<Response>): void;
}

interface SWMessageEvent extends SWExtendableEvent {
  readonly data: { type?: string } | null | undefined;
}

interface SWClients {
  claim(): Promise<void>;
}

interface SWGlobalScope {
  readonly location: Location;
  readonly clients: SWClients;
  skipWaiting(): Promise<void>;
  addEventListener(type: 'install' | 'activate', listener: (event: SWExtendableEvent) => void): void;
  addEventListener(type: 'fetch', listener: (event: SWFetchEvent) => void): void;
  addEventListener(type: 'message', listener: (event: SWMessageEvent) => void): void;
}

declare const self: SWGlobalScope;

const SCHEMARICK_VERSION = '3.5.2'; // keep in sync with package.json
const STATIC = `schemarick-static-v${SCHEMARICK_VERSION}`;
const RUNTIME = `schemarick-runtime-v${SCHEMARICK_VERSION}`;
// Scope-relative paths so the SW works at '/' and under a '/Schemarick/' subpath (GitHub Pages).
const BASE = new URL('./', self.location.href).pathname;
// Dynamic API / auth / collaboration endpoints are never cached: they are per-user,
// per-session and must always hit the network (hardening 0912).
const DYNAMIC_PATH = /^\/(api|auth|collab|collaboration|socket|rtc|graphql|oauth)(\/|$)/;
const SHELL: string[] = [
  BASE,
  BASE + 'index.html',
  BASE + 'manifest.webmanifest',
  BASE + 'favicon.svg',
  BASE + 'icons/icon-192.png',
  BASE + 'icons/icon-512.png',
  BASE + 'icons/icon-maskable-512.png'
];
// Build-time injected list of hashed bundle assets (relative to BASE) so a cold
// offline reload boots the app shell without relying on a prior runtime fetch.
const PRECACHE: string[] = /* __SCHEMARICK_PRECACHE__ */ [];
const SHELL_PAGE = BASE + 'index.html';

/* Cache a response without ever throwing: clone() can fail when the body was already disturbed
   (the reported uncaught TypeError), and put() can reject (quota/locked body). Both are swallowed —
   caching is best-effort; the response itself is always returned to the page untouched. */
function safePut(cacheName: string, key: RequestInfo | URL, response: Response): void {
  try {
    const copy = response.clone();
    void caches.open(cacheName).then((cs) => cs.put(key, copy)).catch(() => undefined);
  } catch {
    /* body already used — skip caching this one */
  }
}

/* A new worker installs and then WAITS: the page shows "New version available"
   (src/main.tsx) and only posts SKIP_WAITING when the user accepts, so an update
   never force-reloads mid-edit (hardening 0911). */
self.addEventListener('install', (e) => {
  const urls = SHELL.concat(PRECACHE.map((path) => BASE + path));
  e.waitUntil(Promise.allSettled(urls.map((u) => caches.open(STATIC).then((c) => c.add(u)))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      // Only prune this app's own versioned caches; the origin may host other Schemarick apps.
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('schemarick-') && k !== STATIC && k !== RUNTIME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') void self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Never cache dynamic API/auth/collaboration traffic or authenticated requests.
  const path = url.pathname.startsWith(BASE) ? url.pathname.slice(BASE.length - 1) : url.pathname;
  if (DYNAMIC_PATH.test(path) || request.headers.has('authorization')) return;
  if (url.hostname.endsWith('wikimedia.org') && request.destination === 'image') {
    // Real-photo thumbnails: cache-first so repeat Compare views are instant offline too.
    e.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((r) => {
        if (r.ok || r.type === 'opaque') safePut(RUNTIME, request, r);
        return r;
      }).catch(() => hit || new Response('', { status: 504, statusText: 'Offline (no cached image)' })))
    );
    return;
  }
  if (url.origin !== self.location.origin) return; // datasheets / DigiKey: browser handles, never cached
  if (request.headers.has('range')) return;
  if (request.mode === 'navigate') {
    // Network-first with revalidation: NEVER serve an HTTP-cached stale shell whose hashed
    // chunk URLs no longer exist (that was the blank-black-on-refresh bug).
    e.respondWith(
      fetch(request, { cache: 'reload' }).then((r) => {
        if (r.ok) {
          safePut(STATIC, SHELL_PAGE, r);
          return r;
        }
        // GH Pages serves the app shell as 404.html body for deep paths — boot from the fresh body.
        if (r.status === 404 && url.pathname.startsWith(BASE)) {
          safePut(STATIC, SHELL_PAGE, r);
          return r;
        }
        return caches.match(SHELL_PAGE, { ignoreVary: true }).then((hit) => hit || r);
      }).catch(() =>
        caches.match(SHELL_PAGE, { ignoreVary: true })
          .then((hit) => hit || fetch(SHELL_PAGE, { cache: 'no-cache' }))
          .catch(() => new Response('', { status: 504, statusText: 'Offline' }))
      )
    );
    return;
  }
  const isWasm = url.pathname.endsWith('.wasm');
  if (isWasm || ['script', 'style', 'font', 'image', 'worker'].includes(request.destination)) {
    const emptyMime = isWasm
      ? 'application/wasm'
      : request.destination === 'script' || request.destination === 'worker'
        ? 'application/javascript'
        : request.destination === 'style' ? 'text/css' : 'application/octet-stream';
    e.respondWith(
      caches.match(request, { ignoreVary: true })
        .catch(() => undefined)
        .then((hit) => hit || fetch(request).then((r) => {
          if (r.ok) safePut(RUNTIME, request, r);
          return r;
        }))
        .catch(() => fetch(request))
        .catch(() => new Response('', {
          status: 504,
          statusText: 'Offline',
          headers: { 'Content-Type': emptyMime }
        }))
    );
  }
});

export {};
