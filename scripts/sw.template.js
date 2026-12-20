// The build supplies URLs and integrity hashes for this release.
const scope = self.registration.scope;
const prefix = "infusion-lab:" + scope + ":";
const cacheName = prefix + "__VERSION__";
const assets = __ASSETS__;
const shell = new URL("index.html", scope).href;

self.addEventListener("install", event => {
  // addAll commits atomically. A partial or mixed deployment fails installation.
  const requests = Object.entries(assets).map(([path, integrity]) =>
    new Request(new URL(path, scope), {cache: "reload", integrity})
  );
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(requests)));
  // The new release waits so open recipe tabs keep working; the page offers a reload.
});

// Sent only when the reader taps the page's reload banner.
self.addEventListener("message", event => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(scope)) return;
  const url = new URL(request.url);
  const path = url.pathname.slice(new URL(scope).pathname.length);
  const isApp = request.mode === "navigate" && (path === "" || path === "index.html");
  const key = isApp ? shell : request.url;
  if (isApp || Object.hasOwn(assets, path + url.search)) {
    event.respondWith(caches.open(cacheName).then(async cache =>
      (await cache.match(key)) || fetch(request)));
  } else if (path.startsWith("photos/") && !url.search && request.destination === "image") {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      const saved = await cache.match(request);
      if (saved) return saved;
      const response = await fetch(request);
      if (response.ok && response.headers.get("Content-Type")?.startsWith("image/")) {
        try { await cache.put(request, response.clone()); } catch { /* Storage may be full. */ }
      }
      return response;
    })());
  }
});
