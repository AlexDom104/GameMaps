// Actualiza los game.json de GTA IV, V, VI y KCD 1 para usar map.jpg,
// y genera web/games/witcher3/game.json desde witcher3map/witcher3map.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const gamesDir = join(root, "web", "games");

// 1. Actualizar gta4, gta5, gta6, kcd1
for (const id of ["gta4", "gta5", "gta6", "kcd1"]) {
  const jpgPath = join(gamesDir, id, "map.jpg");
  const jsonPath = join(gamesDir, id, "game.json");
  if (!existsSync(jpgPath) || !existsSync(jsonPath)) continue;
  const data = JSON.parse(readFileSync(jsonPath, "utf8"));
  data.image.url = "map.jpg";
  delete data.needsImage;
  writeFileSync(jsonPath, JSON.stringify(data));
  console.log(`Actualizado ${id}/game.json -> image.url = map.jpg (${data.markers.length} marcadores)`);
}

// 2. Generar witcher3/game.json desde witcher3map/witcher3map (open-source)
const res = await fetch("https://raw.githubusercontent.com/witcher3map/witcher3map/master/assets/scripts/custom/mapdata-hos_velen.js");
if (!res.ok) throw new Error(`No se pudo descargar mapdata-hos_velen.js: ${res.status}`);
const jsText = await res.text();

// Evaluar mapdata_hos_velen en un sandbox mínimo con stub de L.latLng y $.t
const sandboxL = { latLng: (a, b) => [a, b] };
const labels = {
  "abandoned.label": "Sitio abandonado", "abandoned.desc": "Lugar abandonado.",
  "alchemy.label": "Suministros de alquimia", "alchemy.desc": "Vendedor de alquimia.",
  "armourer.label": "Armero", "armourer.desc": "Forja y repara armaduras.",
  "armourerstable.label": "Banco de armero", "armourerstable.desc": "Mejora armadura.",
  "banditcamp.label": "Campamento de bandidos", "banditcamp.desc": "Campamento enemigo.",
  "barber.label": "Barbero", "barber.desc": "Cambia corte de pelo y barba.",
  "blacksmith.label": "Herrero", "blacksmith.desc": "Forja y repara armas.",
  "brothel.label": "Burdel", "brothel.desc": "Casa de placer.",
  "grindstone.label": "Piedra de afilar", "grindstone.desc": "Mejora daño de armas.",
  "guarded.label": "Tesoro protegido", "guarded.desc": "Tesoro vigilado por monstruos.",
  "gwent.label": "Jugador de Gwynt", "gwent.desc": "Desafía a Gwynt.",
  "harbor.label": "Puerto", "harbor.desc": "Viaje rápido en barca.",
  "herbalist.label": "Herbolario", "herbalist.desc": "Vende hierbas y fórmulas.",
  "hidden.label": "Tesoro oculto", "hidden.desc": "Cofre escondido.",
  "innkeep.label": "Tabernero", "innkeep.desc": "Vende comida, bebida y cartas de Gwynt.",
  "monsterden.label": "Guarida de monstruos", "monsterden.desc": "Guarida peligrosa.",
  "monsternest.label": "Nido de monstruos", "monsternest.desc": "Destruir con bomba.",
  "notice.label": "Tablón de anuncios", "notice.desc": "Contratos y misiones secundarias.",
  "pid.label": "Persona en apuros", "pid.desc": "Prisionero por rescatar.",
  "pop.label": "Lugar de poder", "pop.desc": "Otorga +1 punto de habilidad.",
  "shopkeeper.label": "Mercader", "shopkeeper.desc": "Compra y vende objetos.",
  "signpost.label": "Poste indicador", "signpost.desc": "Punto de viaje rápido.",
  "smugglers.label": "Alijo de contrabandista", "smugglers.desc": "Cofres en el agua o costa.",
  "spoils.label": "Botín de guerra", "spoils.desc": "Restos de batalla."
};
const sandbox$ = {
  t: (k) => {
    const clean = String(k).replace(/^v:/, "");
    return labels[clean] || clean.split(".").pop();
  }
};
const win = {};
const fn = new Function("window", "L", "$", jsText + "\nreturn window.mapdata_hos_velen;");
const mapdata = fn(win, sandboxL, sandbox$);

const catMeta = {
  signpost: ["Postes indicadores", "🧭", "#4cc9f0"],
  notice: ["Tablones de anuncios", "📜", "#ffd23f"],
  pop: ["Lugares de poder", "✨", "#b388ff"],
  monsternest: ["Nidos de monstruos", "💀", "#ff6b6b"],
  monsterden: ["Guaridas de monstruos", "👹", "#e63946"],
  guarded: ["Tesoros protegidos", "💎", "#f77f00"],
  hidden: ["Tesoros ocultos", "💰", "#ffd166"],
  smugglers: ["Alijos de contrabandista", "📦", "#06d6a0"],
  spoils: ["Botines de guerra", "⚔️", "#adb5bd"],
  abandoned: ["Sitios abandonados", "🏚️", "#e76f51"],
  banditcamp: ["Campamentos de bandidos", "⛺", "#d62828"],
  pid: ["Personas en apuros", "🆘", "#ff9f1c"],
  armourer: ["Armeros", "🛡️", "#7bd389"],
  blacksmith: ["Herreros", "⚒️", "#a8dadc"],
  alchemy: ["Alquimistas", "⚗️", "#c77dff"],
  herbalist: ["Herbolarios", "🌿", "#2ec4b6"],
  innkeep: ["Taberneros", "🍺", "#f4a261"],
  shopkeeper: ["Mercaderes", "🛒", "#90be6d"],
  gwent: ["Jugadores de Gwynt", "🃏", "#ff4fa3"],
  grindstone: ["Piedras de afilar", "🗡️", "#ced4da"],
  armourerstable: ["Bancos de armero", "🔧", "#dee2e6"],
  harbor: ["Puertos", "⚓", "#48cae4"],
  barber: ["Barberos", "✂️", "#ffb4a2"],
  brothel: ["Burdeles", "🌹", "#f72585"]
};

const stripHtml = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const categories = [];
const markers = [];
let idx = 0;

for (const [catId, items] of Object.entries(mapdata)) {
  if (!Array.isArray(items) || !items.length) continue;
  const [name, icon, color] = catMeta[catId] || [catId, "📍", "#999999"];
  categories.push({ id: catId, name, icon, color });
  for (const item of items) {
    const coords = item.coords || [];
    for (const c of coords) {
      if (!Array.isArray(c) || c.length < 2) continue;
      // En witcher3map: lat in [0..256], lng in [0..256] sobre mapa 2048x2048 (factor 8)
      const x = Math.round(c[1] * 8 * 10) / 10;
      const y = Math.round((2048 - c[0] * 8) * 10) / 10;
      const title = stripHtml(item.label) || name;
      const desc = stripHtml(item.popup);
      markers.push({ id: `${catId}-${++idx}`, cat: catId, x, y, title, ...(desc ? { desc } : {}) });
    }
  }
}

const w3Json = {
  id: "witcher3",
  name: "The Witcher 3: Wild Hunt",
  shortName: "Witcher 3",
  mapName: "Velen y Novigrad",
  accent: "#c1121f",
  image: { url: "map.jpg", width: 2048, height: 2048 },
  license: "Open Source (witcher3map)",
  sources: [{ title: "witcher3map (Velen & Novigrad)", url: "https://github.com/witcher3map/witcher3map", site: "GitHub" }],
  categories,
  markers
};
writeFileSync(join(gamesDir, "witcher3", "game.json"), JSON.stringify(w3Json));
console.log(`Generado witcher3/game.json -> ${categories.length} categorías, ${markers.length} marcadores`);

// 3. Añadir witcher3 a catalog.json si no está
const catPath = join(gamesDir, "catalog.json");
const catalog = JSON.parse(readFileSync(catPath, "utf8"));
if (!catalog.games.some((g) => g.id === "witcher3")) {
  catalog.games.push({
    id: "witcher3",
    name: "The Witcher 3: Wild Hunt",
    shortName: "Witcher 3",
    mapName: "Velen y Novigrad",
    year: 2015,
    accent: "#c1121f",
    path: "games/witcher3/game.json"
  });
  writeFileSync(catPath, JSON.stringify(catalog, null, 2));
  console.log("Añadido witcher3 a catalog.json");
}
