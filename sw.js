const CACHE_NAME = "meme-paper-shell-v8";
const APP_FILES = [
  "./",
  "./index.html",
  "./styles.css?v=7",
  "./paper-engine.js?v=7",
  "./live-trading.js?v=7",
  "./app.js?v=7",
  "./manifest.webmanifest?v=7",
  "./icon.svg",
  "./apple-touch-icon.png",
  "./sports.html",
  "./styles.css?v=8",
  "./sports.css?v=1",
  "./sports-engine.js?v=1",
  "./sports.js?v=1",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
    ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) {
    return;
  }
  event.respondWith(
    caches.match(request).then((cached) =>
      cached || fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      }),
    ),
  );
});
