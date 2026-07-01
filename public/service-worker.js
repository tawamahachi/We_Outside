/**
 * We Outside — PWA service worker.
 *
 * Strategy:
 *   - Only same-origin GET requests are handled. Cross-origin calls (Supabase
 *     API/auth, map tiles, fonts, etc.) fall straight through to the network and
 *     are NEVER cached.
 *   - Navigations: network-first, falling back to the cached app shell offline.
 *     This keeps new deploys fresh and avoids serving a stale index.html that
 *     references content-hashed bundles that no longer exist.
 *   - Content-hashed static assets (/_expo/static/...): cache-first — the hash in
 *     the filename guarantees they never go stale.
 *   - Everything else same-origin (icons, manifest, favicon): stale-while-revalidate.
 */

const CACHE = "weoutside-v1";
const APP_SHELL = "/index.html";
const PRECACHE_URLS = [
  "/",
  APP_SHELL,
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // Tolerate individual misses so a single 404 (e.g. an icon path) never
      // fails the whole install.
      .then((cache) => Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (data === "SKIP_WAITING" || (data && data.type === "SKIP_WAITING")) {
    self.skipWaiting();
  }
});

function cachePut(request, response) {
  // Only cache complete, successful, basic (same-origin) responses.
  if (response && response.status === 200 && response.type === "basic") {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copy));
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;

  // Ignore non-GET and cross-origin requests entirely — the browser handles them.
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigations → network-first with offline app-shell fallback.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(APP_SHELL, copy));
          }
          return response;
        })
        .catch(() => caches.match(APP_SHELL).then((cached) => cached || caches.match("/"))),
    );
    return;
  }

  // Content-hashed static assets → cache-first.
  if (url.pathname.startsWith("/_expo/static/")) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((res) => cachePut(request, res))),
    );
    return;
  }

  // Everything else same-origin → stale-while-revalidate.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((res) => cachePut(request, res))
        .catch(() => cached);
      return cached || network;
    }),
  );
});
