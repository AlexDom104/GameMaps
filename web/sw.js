// Service worker: permite usar la web sin conexión e instalarla como app (PWA).
const SHELL = "gm-shell-v2";
const GAMES = "gm-games"; // mapas descargados con el botón «Descargar…»
const SHELL_FILES = [
  "./", "index.html", "css/style.css", "js/config.js", "js/storage.js", "js/cloud.js", "js/app.js",
  "vendor/leaflet/leaflet.js", "vendor/leaflet/leaflet.css", "vendor/supabase/supabase.js",
  "games/catalog.json", "icons/icon.svg", "manifest.webmanifest",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k.startsWith("gm-shell-") && k !== SHELL).map((k) => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

// Red primero (para tener siempre lo último) y caché si no hay conexión.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith((async () => {
    try {
      const saved = await caches.match(e.request, { cacheName: GAMES });
      if (saved) return saved;
      const res = await fetch(e.request);
      if (res.ok) {
        // Actualiza copias ya guardadas (shell o mapas descargados)
        for (const name of [SHELL]) {
          const c = await caches.open(name);
          if (await c.match(e.request)) c.put(e.request, res.clone());
        }
      }
      return res;
    } catch {
      const hit = await caches.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      if (e.request.mode === "navigate") return caches.match("index.html");
      throw new Error("Sin conexión y sin copia guardada");
    }
  })());
});
