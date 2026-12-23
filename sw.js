const CACHE_NAME = "padel-reloj-v3";
const ASSETS = [
  "index.html",
  "app.js",
  "score.js",
  "export.js",
  "record.js",
  "summary.js",
  "stats.js",
  "card.js",
  "backup.js",
  "americano.js",
  "voice.js",
  "players.js",
  "keepalive.js",
  "ui-stats.js",
  "ui-card.js",
  "ui-summary.js",
  "ui-americano.js",
  "ui-backup.js",
  "style.css",
  "manifest.webmanifest",
  "icon.svg",
  "sw.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS.map((file) =>
        new Request(new URL(file, self.registration.scope).href, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith("padel-reloj-") && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      }).catch(() => caches.match(request).then((cached) =>
        cached || caches.match(new URL("index.html", self.registration.scope).href)))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    }))
  );
});
