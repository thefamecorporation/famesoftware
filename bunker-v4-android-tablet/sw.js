// Protocol Bunker v4 — Android Tablet companion service worker v1.2.4 Ultimum + accès gratuit pour tous lié à l'appareil d'inscription (1000 premiers, code payant si changement d'appareil)
// Mise à jour propre : le nouveau SW attend la confirmation de la page
// (SKIP_WAITING) au lieu de s'imposer pendant une saisie.
// Règles : app shell seulement en cache ; jamais de données sensibles,
// jamais d'appel API en cache, jamais de requête non-GET interceptée.
const VERSION = "v1.2.4";
const CACHE = "bunker-v4-android-tablet-" + VERSION;
const SHELL = ["index.html", "manifest.json", "transparency.json", "icon-192.png", "icon-512.png"];
const NAV_TIMEOUT_MS = 3000;

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Critique bloquant : la page. Le reste en allSettled : une icône
    // manquante ne doit pas tuer toute l'installation.
    await cache.add(new Request("index.html", { cache: "reload" }));
    await Promise.allSettled(
      SHELL.filter((f) => f !== "index.html")
        .map((u) => cache.add(new Request(u, { cache: "reload" })))
    );
    // Pas de skipWaiting ici : la page confirme (ou première installation,
    // où l'activation est automatique sans contrôleur précédent).
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    // Purge de tous les anciens caches (v0.1, v0.2 et autres).
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("bunker-v4-android-tablet-") && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// La page confirme l'application d'une mise à jour en attente.
self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return; // jamais intercepter POST & co.
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // API serveur : réseau direct, aucun cache

  // Navigation : réseau d'abord avec délai maximal ~3 s, sinon shell en cache
  // (jamais d'écran blanc sur réseau lent). Sans cache, on attend le réseau.
  if (req.mode === "navigate") {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match("index.html");
      const network = fetch(req);
      if (!cached) {
        try { return await network; } catch (_) { return Response.error(); }
      }
      const timeout = new Promise((res) => setTimeout(() => res(null), NAV_TIMEOUT_MS));
      try {
        const winner = await Promise.race([network, timeout]);
        if (!winner || !winner.ok) return cached; // réseau lent ou en erreur : shell en cache
        return winner;
      } catch (_) {
        return cached;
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
      e.waitUntil(cache.put(req, res.clone())); // écriture garantie avant arrêt du SW
    }
    return res;
  })());
});
