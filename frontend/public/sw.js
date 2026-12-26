/* XFree Studio — offline app-shell service worker.
 *
 * This file is a build template. `scripts/build-sw.mjs` replaces the two
 * placeholders below with the real precache list and a build id derived from
 * the built files, and writes the result to dist/sw.js. Do not edit dist/sw.js.
 *
 * Caching policy
 *   - Same-origin page navigations: network first, cached page or cached app
 *     shell second, a small offline page last.
 *   - Same-origin static assets: cache first, network fallback (they are
 *     content-hashed by Vite, so a new build means a new URL and a new cache).
 *   - Everything else is never intercepted: Firebase AI Logic, Firestore,
 *     App Check, gstatic and any other cross-origin call, plus the local
 *     Rust backend (/v1, /health) and any request carrying an Authorization
 *     header. Those keep going straight to the network and are not cached.
 */

const BUILD_ID = '__XFREE_BUILD_ID__';
const PRECACHE_URLS = __XFREE_PRECACHE__;

const CACHE_PREFIX = 'xfree-studio-shell-';
const CACHE_NAME = `${CACHE_PREFIX}${BUILD_ID}`;
const APP_SHELL_URL = '/index.html';
/** Paths owned by the local Rust backend or other live APIs — never cached. */
const NETWORK_ONLY_PREFIXES = ['/v1/', '/api/', '/health'];

const OFFLINE_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#050a07"><title>XFree Studio — offline</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#050a07;color:#effff5;font:16px/1.6 system-ui,sans-serif;text-align:center;padding:24px}
main{max-width:34rem}h1{font-size:1.5rem;margin:0 0 .5rem}code{color:#00f86a}p{color:#b1b7d3}button{margin-top:1.25rem;padding:.7rem 1.4rem;border:0;border-radius:10px;background:#00f86a;color:#001407;font:inherit;font-weight:600;cursor:pointer}</style>
</head><body><main>
<h1>XFree Studio is offline</h1>
<p>This page has not been stored on this device yet. Reconnect once to load it, then it opens offline too.</p>
<p>Your projects, files and settings already on this device are still there.</p>
<button type="button" onclick="location.reload()">Try again</button>
</main></body></html>`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(PRECACHE_URLS.map((url) => new Request(url, { cache: 'reload' }))),
    ),
  );
  // A new worker waits until the page asks it to take over, so a tab never
  // runs new JavaScript against old cached assets.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
  if (data.type === 'GET_VERSION' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ buildId: BUILD_ID, cacheName: CACHE_NAME, precacheCount: PRECACHE_URLS.length });
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/sw.js') return;
  if (NETWORK_ONLY_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return;
  if (request.headers.has('authorization')) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }
  event.respondWith(handleAsset(request));
});

async function handleNavigation(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (isCacheable(response)) {
      const copy = response.clone();
      cache.put(request, copy).catch(() => {});
    }
    return response;
  } catch {
    const cachedPage = await cache.match(request, { ignoreSearch: true });
    if (cachedPage) return cachedPage;
    const shell = (await cache.match(APP_SHELL_URL)) || (await cache.match('/'));
    if (shell) return shell;
    return new Response(OFFLINE_HTML, {
      status: 503,
      statusText: 'Offline',
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
}

async function handleAsset(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (isCacheable(response)) {
      const copy = response.clone();
      cache.put(request, copy).catch(() => {});
    }
    return response;
  } catch {
    // An asset that is neither cached nor reachable: let the page see the
    // network error instead of inventing a response it cannot render.
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

function isCacheable(response) {
  return Boolean(response) && response.ok && response.type === 'basic' && response.status === 200;
}
