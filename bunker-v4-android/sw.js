// Protocol Bunker v4 — Android companion service worker v0.2 (stabilized)
// Plan OMEGA AI : SW versionné, mise à jour propre, cache sûr.
// Règles : app shell seulement en cache ; jamais de données sensibles,
// jamais d'appel API en cache, jamais de requête non-GET interceptée.
const VERSION = "v0.2";
const CACHE = "bunker-v4-android-" + VERSION;
const SHELL = ["index.html", "manifest.json", "icon-192.png", "icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // cache:"reload" : toujours récupérer la version fraîche du shell,
    // jamais une copie périmée servie par un ancien service worker.
    await cache.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    // Purge de tous les anciens caches (v0.1 et autres).
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Permet à la page de forcer l'activation d'une mise à jour en attente.
self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return; // jamais intercepter POST & co.
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // API serveur : réseau direct, aucun cache

  // Navigation : réseau d'abord (page fraîche), repli sur le shell en cache hors ligne.
  if (req.mode === "navigate") {
    e.respondWith((async () => {
      try {
        return await fetch(req);
      } catch (_) {
        const cache = await caches.open(CACHE);
        return (await cache.match("index.html")) || Response.error();
      }
    })());
    return;
  }

  // Ressources du shell : cache d'abord, réseau en repli (et mise en cache).
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && SHELL.some((f) => url.pathname.endsWith("/" + f))) {
      cache.put(req, res.clone());
    }
    return res;
  })());
});
