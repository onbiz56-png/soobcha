const CACHE = "soobscha-static-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// Сеть в приоритете; статика (изображения, шрифты, _next/static) кэшируется для быстрой загрузки.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/admin")) return;
  const cacheable = url.pathname.startsWith("/_next/static") || url.pathname.startsWith("/images/");
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (cacheable && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || new Response("Нет соединения", { status: 503 }))),
  );
});
