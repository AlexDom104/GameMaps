// Service worker: permite usar la web sin conexión e instalarla como app (PWA).
const SHELL = "gm-shell-v8";
const GAMES = "gm-games"; // mapas descargados con el botón «Descargar…»
const SHELL_FILES = [
  "js/packages.js", "js/packs.js", "icons/app-192.png", "icons/app-512.png",
  "games/gta6/game.json","icons/custom/collectible.svg","icons/custom/card.svg","icons/custom/vault.svg","icons/custom/camera.svg","icons/custom/book.svg","icons/custom/compass.svg","icons/custom/fish.svg","icons/custom/music.svg","icons/custom/hoop.svg","icons/custom/stunt.svg","icons/custom/car.svg","icons/custom/plane.svg","icons/custom/gun.svg","icons/custom/arcade.svg","icons/custom/person.svg","icons/custom/diamond.svg","icons/custom/shop.svg","icons/custom/wrench.svg","icons/custom/drink.svg","icons/custom/spray.svg","icons/custom/bridge.svg","icons/custom/star.svg","icons/custom/shield.svg","icons/custom/food.svg","icons/custom/train.svg","icons/custom/landmark.svg","games/gta5/game.json","icons/custom/radiation.svg","games/gta4/game.json","games/gta-sa/game.json","games/rdr1/game.json","games/rdr2/game.json","games/kcd2-trosky/game.json","icons/kcd/player.png","icons/kcd/fast_travel.png","icons/kcd/interesting_site.png","icons/kcd/your_bed.png","icons/kcd/tavern.png","icons/kcd/trader.png","icons/kcd/alchemy_bench.png","icons/kcd/grindstone.png","icons/kcd/blacksmith.png","icons/kcd/archery_range.png","icons/kcd/apothecary.png","icons/kcd/lockpicking.png","icons/kcd/herbalist.png","icons/kcd/scribe.png","icons/kcd/tailor.png","icons/kcd/cobbler.png","icons/kcd/horse_trader.png","icons/kcd/butcher.png","icons/kcd/grocer.png","icons/kcd/tanner.png","icons/kcd/baths.png","icons/kcd/fishing_spot.png","icons/kcd/combat_arena.png","icons/kcd/camps.png","icons/kcd/bandit_camp.png","icons/kcd/woodland_garden.png","icons/kcd/grave.png","icons/kcd/cave.png","icons/kcd/deer_hunting_spot.png","icons/kcd/hunting.png","icons/kcd/boar_hunting_spot.png","icons/kcd/gathering.png","icons/kcd/home.png","icons/kcd/shrine.png","icons/kcd/nest.png","icons/kcd/star.png","icons/kcd/quest.png","icons/kcd/treasure_chest.png","games/kcd2-kuttenberg/game.json","icons/kcd/armourer.png","icons/kcd/weaponsmith.png","icons/kcd/baker.png","icons/kcd/beehive.png","games/kcd1/game.json","icons/kcd/accident.png","icons/kcd/charcoal_burner.png","icons/kcd/conciliation_cross.png","icons/kcd/church.png","icons/kcd/fish_trap.png","icons/kcd/huntsman.png","icons/kcd/lodgings.png","icons/kcd/miller.png","icons/kcd/mine.png","icons/kcd/cities.png","games/witcher3/game.json","icons/witcher3/abandoned.png","icons/witcher3/alchemy.png","icons/witcher3/armourer.png","icons/witcher3/armourerstable.png","icons/witcher3/banditcamp.png","icons/witcher3/barber.png","icons/witcher3/blacksmith.png","icons/witcher3/brothel.png","icons/witcher3/entrance.png","icons/witcher3/grindstone.png","icons/witcher3/guarded.png","icons/witcher3/gwent.png","icons/witcher3/harbor.png","icons/witcher3/herbalist.png","icons/witcher3/hidden.png","icons/witcher3/tavern.png","icons/witcher3/monsterden.png","icons/witcher3/monsternest.png","icons/witcher3/notice.png","icons/witcher3/pid.png","icons/witcher3/pop.png","icons/witcher3/poi.png","icons/witcher3/merchant.png","icons/witcher3/fasttravel.png","icons/witcher3/smugglers.png","icons/witcher3/spoils.png","games/witcher3-skellige/game.json","games/witcher3-toussaint/game.json","icons/witcher3/hansebase.png","icons/witcher3/vineyardinfestation.png","games/witcher3-orchard/game.json","games/witcher3-kaer/game.json","games/skyrim/game.json","games/fallout4/game.json","games/cyberpunk2077/game.json","icons/custom/bolt.svg",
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
  if (url.pathname.includes("/packs-v1/")) return;
  e.respondWith((async () => {
    // Imágenes y teselas de mapas descargados: caché primero (pesan mucho y casi no cambian).
    // Datos (game.json, catálogo, scripts): red primero, para que las correcciones lleguen siempre.
    if (/\.(webp|jpe?g|png|svg)$/i.test(url.pathname)) {
      const saved = await caches.match(e.request);
      if (saved) return saved;
    }
    try {
      const res = await fetch(e.request);
      if (res.ok) {
        // Actualiza copias ya guardadas (shell o mapas descargados)
        for (const name of [SHELL, GAMES]) {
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
