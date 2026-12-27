const CACHE_VERSION = "astroguesser-shell-v2";
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const ASSET_CACHE = `${CACHE_VERSION}-assets`;
const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/favicon.svg",
  "/favicon-32x32.png",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-512-maskable.png",
];

function isApiPath(pathname) {
  return pathname === "/api" || pathname.startsWith("/api/");
}

function isWebSocketRequest(request, url) {
  const upgrade = (request.headers.get("upgrade") || "").toLowerCase();
  return url.protocol === "ws:" || url.protocol === "wss:" || upgrade === "websocket";
}

function cacheStrategyForRequest(request, url) {
  if (request.method !== "GET") return "bypass";
  if (url.origin !== self.location.origin) return "bypass";
  if (isApiPath(url.pathname)) return "bypass";
  if (isWebSocketRequest(request, url)) return "bypass";
  if (url.pathname === "/sw.js") return "bypass";
  if (request.mode === "navigate" || url.pathname === "/" || url.pathname.endsWith(".html")) {
    return "network-first";
  }
  if (url.pathname.startsWith("/assets/")) return "cache-first";
  return "stale-while-revalidate";
}

async function networkFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.ok) {
      cache.put(request, fresh.clone());
      if (request.mode === "navigate") {
        cache.put("/index.html", fresh.clone());
      }
    }
    return fresh;
  } catch (error) {
    const cached = (await cache.match(request)) || (await cache.match("/index.html")) || (await cache.match("/"));
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const fresh = await fetch(request);
  if (fresh && fresh.ok) cache.put(request, fresh.clone());
  return fresh;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request);
  const fetching = fetch(request)
    .then((fresh) => {
      if (fresh && fresh.ok) cache.put(request, fresh.clone());
      return fresh;
    })
    .catch(() => cached);
  return cached || fetching;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== SHELL_CACHE && key !== ASSET_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  const strategy = cacheStrategyForRequest(request, url);
  if (strategy === "bypass") return;
  if (strategy === "network-first") {
    event.respondWith(networkFirst(request));
    return;
  }
  if (strategy === "cache-first") {
    event.respondWith(cacheFirst(request));
    return;
  }
  event.respondWith(staleWhileRevalidate(request));
});
