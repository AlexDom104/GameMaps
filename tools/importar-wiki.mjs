// Importa ubicaciones reales desde los mapas interactivos de wikis de Fandom.
// El TEXTO de Fandom tiene licencia CC BY-SA 3.0: se puede reutilizar citando la fuente
// y compartiendo los datos derivados con la misma licencia (ver web/games/LICENCIA-DATOS.md).
// No se descarga ninguna imagen (las imágenes de Fandom NO son CC BY-SA).
//
// Uso:  node tools/importar-wiki.mjs            (todos los juegos)
//       node tools/importar-wiki.mjs gta5 kcd1  (solo algunos)

import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "web", "games");
const UA = { "User-Agent": "GameMapsImporter/1.0 (fan project; respects CC BY-SA)" };

const GTA = "gta.fandom.com";
const KCD = "kingdom-come-deliverance.fandom.com";

// collapse: une todas las categorías del mapa en una sola (el nombre original pasa al título)
const GAMES = [
  {
    id: "gta5", name: "Grand Theft Auto V", shortName: "GTA V", mapName: "Los Santos y Blaine County", year: 2013, accent: "#7bd389",
    wiki: GTA,
    maps: [
      { title: "Map:GTA V: Letter Scraps", name: "Trozos de carta", icon: "✉️" },
      { title: "Map:GTA V: Submarine Pieces", name: "Piezas de submarino", icon: "⚙️" },
      { title: "Map:GTA V: Nuclear Waste", name: "Residuos nucleares", icon: "☢️" },
      { title: "Map:GTA V: Monkey Mosaics", name: "Mosaicos de mono", icon: "🐒" },
      { title: "Map:GTA V: Epsilon Tracts", name: "Tratados de Epsilon", icon: "📘" },
      { title: "Map:GTA V & GTA Online: Unique Stunt Jumps", name: "Saltos acrobáticos", icon: "🏍️" },
      { title: "Map:GTA V: Under the Bridge", name: "Bajo el puente", icon: "🌉" },
      { title: "Map:GTA V: Knife Flights", name: "Vuelos a cuchillo", icon: "✈️" },
      { title: "Map:GTA V: For Sale Signs", name: "Carteles «Se vende»", icon: "🪧" },
      { title: "Map:GTA V: Convenience Store Robberies", name: "Robos a tiendas", icon: "💵", collapse: true },
    ],
  },
  {
    id: "gta4", name: "Grand Theft Auto IV", shortName: "GTA IV", mapName: "Liberty City", year: 2008, accent: "#f4a261",
    wiki: GTA,
    maps: [
      { title: "Map:GTA IV: Flying Rats", name: "Palomas", icon: "🕊️" },
      { title: "Map:GTA IV: Unique Stunt Jumps", name: "Saltos únicos", icon: "🏍️" },
      { title: "Map:GTA IV: Under The Radar", name: "Bajo el radar (puentes)", icon: "🚁" },
      { title: "Map:GTA IV: Stevie's Car Thefts", name: "Robos de coches de Stevie", icon: "🚗", collapse: true },
      { title: "Map:GTA IV: Random Characters", name: "Personajes aleatorios", icon: "🧍", collapse: true },
      { title: "Map:GTA IV & Episodes from Liberty City: Cash Registers", name: "Cajas registradoras", icon: "💵" },
      { title: "Map:GTA IV & Episodes from Liberty City: Items and Weapons", name: "Armas y objetos", icon: "🔫", collapse: true },
      { title: "Map:GTA IV Places of Interest", prefix: "" },
    ],
  },
  {
    id: "gta6", name: "Grand Theft Auto VI", shortName: "GTA VI", mapName: "Leonida", year: 2026, accent: "#ff4fa3",
    wiki: GTA,
    maps: [{ title: "Map:GTA VI Places of Interest" }],
  },
  {
    id: "kcd1", name: "Kingdom Come: Deliverance", shortName: "KCD", mapName: "Región de Sasau", year: 2018, accent: "#d4a373",
    wiki: KCD,
    maps: [{ title: "Map:Sasau region" }],
  },
  {
    id: "kcd2-trosky", name: "Kingdom Come: Deliverance II", shortName: "KCD II", mapName: "Región de Trosky", year: 2025, accent: "#e76f51",
    wiki: KCD,
    maps: [{ title: "Map:Trosky region" }],
  },
  {
    id: "kcd2-kuttenberg", name: "Kingdom Come: Deliverance II", shortName: "KCD II", mapName: "Región de Kuttenberg", year: 2025, accent: "#c1121f",
    wiki: KCD,
    maps: [{ title: "Map:Kuttenberg region" }],
  },
];

// Traducciones de categorías frecuentes (el resto se deja en inglés, como en la wiki)
const ES = {
  "Fast travel": "Viaje rápido", "Interesting site": "Lugar de interés", "Interesting sites": "Lugares de interés",
  "Your bed": "Tu cama", "Alchemy bench": "Mesa de alquimia", "Grindstone": "Piedra de afilar", "Trader": "Comerciante",
  "Blacksmith": "Herrero", "Armoursmith": "Armero", "Armourer": "Armero", "Tavern": "Taberna", "Bathhouse": "Baños",
  "Apothecary": "Boticario", "Archery range": "Campo de tiro con arco", "Bandit camp": "Campamento de bandidos",
  "Treasure": "Tesoro", "Treasures": "Tesoros", "Treasure chest": "Cofre del tesoro", "Herbs": "Hierbas", "Herb": "Hierba",
  "Tailor": "Sastre", "Shoemaker": "Zapatero", "Butcher": "Carnicero", "Baker": "Panadero", "Miller": "Molinero",
  "Huntsman": "Montero", "Scribe": "Escriba", "Weaponsmith": "Armero", "Herbalist": "Herbolario", "Saddler": "Talabartero",
  "Dice": "Dados", "Dice table": "Mesa de dados", "Skill books": "Libros de habilidad", "Skill book": "Libro de habilidad",
  "Shrine": "Santuario", "Shrines": "Santuarios", "Wayside shrine": "Santuario del camino", "Camp": "Campamento", "Camps": "Campamentos",
  "Missions": "Misiones", "Side Missions": "Misiones secundarias", "Landmarks": "Lugares destacados", "Interactable": "Interactivo",
  "Health": "Salud", "Body Armor": "Chaleco antibalas", "Bank": "Banco", "Gym": "Gimnasio", "Club": "Discoteca",
  "Gas Station": "Gasolinera", "Hospital": "Hospital", "Police Station": "Comisaría", "Clothing Store": "Tienda de ropa",
  "Barber Shop": "Barbería", "Tattoo Parlor": "Tatuajes", "Safehouse": "Piso franco", "Restaurant": "Restaurante",
  "Nest": "Nido", "Grave": "Tumba", "Roe hunting spot": "Caza de corzos", "Deer hunting spot": "Caza de ciervos",
  "Conciliation cross": "Cruz de conciliación", "Fish trap": "Nasa de pesca", "Woodland garden": "Huerto del bosque",
  "Beehive": "Colmena", "Enemy camp": "Campamento enemigo", "Drying rack": "Secadero", "Smokehouse": "Ahumadero",
  "Laundry": "Lavandería", "Well": "Pozo", "Bathhouse": "Baños", "Scribe": "Escriba", "Under the Bridge": "Bajo el puente",
  "Stunt Jumps": "Saltos acrobáticos", "Meteorite": "Meteorito", "Bus Stop": "Parada de autobús", "Bar": "Bar",
  "Street Food": "Comida callejera", "Electric Charger": "Cargador eléctrico", "Standout Vehicle": "Vehículo destacado",
  "Cocaine Flamingo": "Flamenco de cocaína", "Unique Weapon Variant": "Variante de arma única",
  "Vendors": "Vendedores", "Utilities": "Servicios", "NPC": "PNJ", "Accident": "Accidente", "Cave": "Cueva",
};

const ICONS = [
  [/fast travel|viaje/i, "🧭"], [/treasure|tesoro|chest|cofre/i, "💰"], [/herb|hierba/i, "🌿"], [/bed|cama/i, "🛏️"],
  [/alchemy|alquimia|apothecary/i, "⚗️"], [/smith|armou?r|grindstone|herrero/i, "⚒️"], [/trader|vendor|merchant|shop|store|tienda/i, "🛒"],
  [/tavern|bar|club|pub/i, "🍺"], [/bath/i, "🛁"], [/bandit|camp/i, "⛺"], [/archery/i, "🏹"], [/book|libro/i, "📖"],
  [/shrine|church|monastery/i, "⛪"], [/mission/i, "⭐"], [/landmark|interest|site/i, "📍"], [/npc|character/i, "🧍"],
  [/atm|bank|loan|cash/i, "🏦"], [/jewel/i, "💎"], [/ammu|weapon|gun/i, "🔫"], [/gym/i, "🏋️"], [/gas|fuel/i, "⛽"],
  [/hospital|health|medical/i, "➕"], [/police/i, "🚓"], [/car|vehicle|garage|mod/i, "🚗"], [/food|restaurant|burger|pizza|cafe/i, "🍔"],
  [/cloth|barber|tattoo/i, "👕"], [/safehouse|property|house|home/i, "🏠"], [/dice|gambl|casino/i, "🎲"], [/cave/i, "🕳️"],
  [/accident/i, "⚠️"], [/fish/i, "🎣"], [/boat|marina|port/i, "⚓"], [/air|heli/i, "✈️"],
];
const PALETTE = ["#4cc9f0", "#ffd23f", "#7bd389", "#ff6b6b", "#b388ff", "#f77f00", "#e9ecef", "#06d6a0", "#ef476f",
  "#118ab2", "#ffb4a2", "#90be6d", "#f9c74f", "#577590", "#c77dff", "#ff9f1c", "#2ec4b6", "#e76f51", "#a8dadc", "#d4a373"];
const iconFor = (name) => (ICONS.find(([re]) => re.test(name)) || [null, "📍"])[1];

const slug = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "cat";

// Wikitexto → texto plano
function clean(s = "") {
  return String(s)
    .replace(/\[\[(?:File|Image|Archivo):[^\]]*\]\]/gi, "")
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1")
    .replace(/\[\[([^\]]*)\]\]/g, "$1")
    .replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, "$1")
    .replace(/\{\{[^}]*\}\}/g, "")
    .replace(/<br\s*\/?>/gi, " · ")
    .replace(/<[^>]+>/g, "")
    .replace(/'''?/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\s*·\s*(·\s*)+/g, " · ")
    .replace(/^\s*·\s*|\s*·\s*$/g, "")
    .replace(/\s+/g, " ")
    .replace(/^\*+\s*/, "")
    .replace(/^Location:\s*/i, "Ubicación: ")
    .trim();
}

async function api(wiki, params) {
  const u = `https://${wiki}/api.php?` + new URLSearchParams({ ...params, format: "json", formatversion: "2" });
  const r = await fetch(u, { headers: UA });
  if (!r.ok) throw new Error(`${r.status} ${u}`);
  return r.json();
}

async function loadMap(wiki, title) {
  const d = await api(wiki, { action: "query", prop: "revisions", rvprop: "content|ids|timestamp", rvslots: "main", titles: title });
  const page = d.query.pages[0];
  if (page.missing) throw new Error(`No existe: ${title}`);
  const rev = page.revisions[0];
  return { data: JSON.parse(rev.slots.main.content), revid: rev.revid, timestamp: rev.timestamp };
}

// Convierte la posición de Fandom a píxeles con origen arriba-izquierda
function frameOf(m) {
  const order = m.coordinateOrder || "yx";
  const b = m.mapBounds[1];
  const [W, H] = order === "xy" ? [b[0], b[1]] : [b[1], b[0]];
  return { W, H, order, origin: m.origin || "top-left" };
}
function toPixel(pos, f) {
  let [x, y] = f.order === "xy" ? pos : [pos[1], pos[0]];
  if (f.origin === "bottom-left") y = f.H - y;
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

async function importGame(g) {
  const categories = [], markers = [], sources = [];
  let frame = null, image = null;
  const seenCat = new Set();

  for (const spec of g.maps) {
    const { data: m, revid, timestamp } = await loadMap(g.wiki, spec.title);
    const f = frameOf(m);
    if (!frame) { frame = f; image = m.mapImage; }
    else if (m.mapImage !== image) {
      console.warn(`  ⚠ ${spec.title} usa otra imagen (${m.mapImage}); se omite para no descuadrar.`);
      continue;
    }
    sources.push({
      title: spec.title.replace(/^Map:/, ""),
      url: `https://${g.wiki}/wiki/${encodeURIComponent(spec.title.replace(/ /g, "_"))}`,
      revid, date: timestamp.slice(0, 10),
    });

    const catMap = {};
    for (const c of m.categories || []) {
      let id, name, icon;
      if (spec.collapse || (spec.name && (m.categories.length === 1))) {
        id = slug(spec.name); name = spec.name; icon = spec.icon || iconFor(spec.name);
      } else {
        name = ES[c.name] || c.name; id = slug(c.name); icon = iconFor(c.name);
      }
      if (seenCat.has(id) && !spec.collapse && !(spec.name && m.categories.length === 1)) id = slug(spec.title + "-" + c.name);
      catMap[c.id] = { id, original: c.name };
      if (!seenCat.has(id)) {
        seenCat.add(id);
        // Muchas categorías de la wiki comparten el mismo color: se asigna uno distinto
        const used = new Set(categories.map((x) => x.color.toLowerCase()));
        const color = c.color && !used.has(c.color.toLowerCase()) ? c.color
          : PALETTE.find((p) => !used.has(p)) || PALETTE[categories.length % PALETTE.length];
        categories.push({ id, name, icon, color });
      }
    }

    let n = 0;
    for (const mk of m.markers || []) {
      const cat = catMap[mk.categoryId];
      if (!cat || !Array.isArray(mk.position)) continue;
      const [x, y] = toPixel(mk.position, f);
      if (!(x >= 0 && y >= 0 && x <= f.W && y <= f.H)) continue; // fuera del mapa
      const title = clean(mk.popup?.title) || cat.original;
      const desc = clean(mk.popup?.description);
      const out = {
        id: `${cat.id}-${mk.id ?? ++n}`, cat: cat.id, x, y,
        title: spec.collapse && title !== cat.original ? `${cat.original}: ${title}` : title,
      };
      if (desc) out.desc = desc;
      const link = mk.popup?.link?.url;
      if (link) out.link = /^https?:/.test(link) ? link : `https://${g.wiki}/wiki/${encodeURIComponent(link.replace(/ /g, "_"))}`;
      while (markers.some((x) => x.id === out.id)) out.id += "x";
      markers.push(out);
    }
    console.log(`  ✓ ${spec.title}: ${m.markers?.length || 0} marcadores`);
  }

  // Numerar títulos repetidos ("Spaceship Part" → "Spaceship Part #3")
  const byTitle = {};
  for (const mk of markers) (byTitle[mk.cat + "|" + mk.title] ||= []).push(mk);
  for (const list of Object.values(byTitle)) if (list.length > 1) list.forEach((mk, i) => (mk.title += ` #${i + 1}`));

  // Quitar categorías vacías
  const used = new Set(markers.map((m) => m.cat));
  const cats = categories.filter((c) => used.has(c.id));

  const dir = join(ROOT, g.id);
  mkdirSync(dir, { recursive: true });

  // Conserva la imagen propia si ya se configuró una
  const prevPath = join(dir, "game.json");
  const prev = existsSync(prevPath) ? JSON.parse(readFileSync(prevPath, "utf8")) : null;
  const keepImage = prev?.image && !prev.needsImage && prev.image.url !== "map.svg" ? prev.image : null;

  if (!keepImage) writeFileSync(join(dir, "map.svg"), placeholderSvg(frame.W, frame.H, g));
  const game = {
    id: g.id, name: g.name, shortName: g.shortName, mapName: g.mapName, accent: g.accent,
    needsImage: !keepImage,
    frame: { width: frame.W, height: frame.H, reference: image },
    image: keepImage || { url: "map.svg", width: frame.W, height: frame.H },
    license: "CC BY-SA 3.0",
    sources: sources.map((s) => ({ ...s, site: g.wiki.split(".")[0] === "gta" ? "GTA Wiki (Fandom)" : "Kingdom Come: Deliverance Wiki (Fandom)" })),
    categories: cats, markers,
  };
  writeFileSync(prevPath, JSON.stringify(game));
  console.log(`→ ${g.id}: ${markers.length} marcadores, ${cats.length} categorías, marco ${frame.W}×${frame.H}`);
  return g;
}

function placeholderSvg(W, H, g) {
  const step = Math.round(Math.max(W, H) / 16);
  const fs = Math.round(Math.max(W, H) / 45);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs><pattern id="g" width="${step}" height="${step}" patternUnits="userSpaceOnUse"><path d="M${step} 0H0V${step}" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="${Math.max(2, step / 120)}"/></pattern></defs>
<rect width="${W}" height="${H}" fill="#14202b"/><rect width="${W}" height="${H}" fill="url(#g)"/>
<rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="#4cc9f0" stroke-opacity=".4" stroke-width="${fs / 4}"/>
<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="${fs}" fill="#fff" fill-opacity=".35">${g.mapName}: ubicaciones reales, falta la imagen del mapa</text>
<text x="${W / 2}" y="${H / 2 + fs * 1.5}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="${fs * 0.6}" fill="#fff" fill-opacity=".3">Modo editor → «Usar mi propia imagen de mapa» y «Calibrar»</text>
</svg>`;
}

// ---- catálogo ----
const only = process.argv.slice(2);
const list = only.length ? GAMES.filter((g) => only.includes(g.id)) : GAMES;
for (const g of list) {
  console.log(`\n${g.name} — ${g.mapName}`);
  await importGame(g);
}

const catPath = join(ROOT, "catalog.json");
const catalog = existsSync(catPath) ? JSON.parse(readFileSync(catPath, "utf8")) : { version: 1, games: [] };
for (const g of GAMES) {
  const entry = { id: g.id, name: g.name, shortName: g.shortName, mapName: g.mapName, year: g.year, accent: g.accent, path: `games/${g.id}/game.json` };
  const i = catalog.games.findIndex((x) => x.id === g.id);
  if (i >= 0) catalog.games[i] = { ...catalog.games[i], ...entry }; else catalog.games.push(entry);
}
// El KCD II genérico de ejemplo queda sustituido por sus dos regiones reales
catalog.games = catalog.games.filter((x) => x.id !== "kcd2");
const order = GAMES.map((g) => g.id);
catalog.games.sort((a, b) => (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99));
writeFileSync(catPath, JSON.stringify(catalog, null, 2));
console.log("\nCatálogo actualizado.");
