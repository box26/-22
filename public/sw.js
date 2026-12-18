const cacheName = "planner-shell-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([
    "/", "/manifest.webmanifest", "/planner.svg", "/icon-192.png", "/icon-512.png",
  ])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("message", (event) => {
  if (event.data?.type !== "CACHE_SHELL") return;
  const paths = event.data.paths.filter((path) => new URL(path).origin === self.location.origin &&
    new URL(path).pathname.startsWith("/_next/static/"));
  event.waitUntil(caches.open(cacheName).then((cache) => Promise.allSettled(paths.map((path) => cache.add(path)))));
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (event.request.mode === "navigate" && url.pathname === "/") {
    event.respondWith(fetch(event.request).then(async (response) => {
      if (response.ok) {
        const cache = await caches.open(cacheName);
        await cache.put("/", response.clone());
      }
      return response;
    }).catch(async () => (await caches.match("/")) || Response.error()));
  } else if (url.pathname.startsWith("/_next/static/") || ["/manifest.webmanifest", "/planner.svg", "/icon-192.png", "/icon-512.png"].includes(url.pathname)) {
    event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request).then(async (response) => {
      if (response.ok) {
        const cache = await caches.open(cacheName);
        await cache.put(event.request, response.clone());
      }
      return response;
    })));
  }
});
