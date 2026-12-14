// Genera mapas y marcadores DE EJEMPLO para cada juego.
// Uso:  node tools/generar-ejemplos.mjs
// Sustituye luego web/games/<id>/map.svg por tu propia imagen del mapa
// y edita los marcadores con el editor integrado en la web.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "web", "games");
const W = 2048, H = 2048;

const games = [
  {
    id: "gta6", name: "Grand Theft Auto VI", shortName: "GTA VI", mapName: "Leonida", year: 2026,
    accent: "#ff4fa3", land: "#3f6b4a", sea: "#1b4f72", seed: 6,
    islands: [[900, 1000, 620], [1600, 600, 260], [1650, 1500, 200], [400, 1700, 160]],
    categories: [
      ["coleccionables", "Coleccionables", "🦩", "#ff4fa3"],
      ["misiones", "Misiones", "⭐", "#ffd23f"],
      ["tiendas", "Tiendas", "🛒", "#3ddc97"],
      ["vehiculos", "Vehículos únicos", "🚗", "#4cc9f0"],
      ["armas", "Armas", "🔫", "#f77f00"],
    ],
  },
  {
    id: "gta5", name: "Grand Theft Auto V", shortName: "GTA V", mapName: "Los Santos y Blaine County", year: 2013,
    accent: "#7bd389", land: "#6b7d4f", sea: "#215d7a", seed: 5,
    islands: [[1050, 1050, 720], [1500, 1750, 170]],
    categories: [
      ["nave", "Piezas de nave", "🛸", "#b388ff"],
      ["cartas", "Cartas", "🃏", "#ff6b6b"],
      ["saltos", "Saltos acrobáticos", "🏍️", "#ffd23f"],
      ["peyote", "Peyote", "🌵", "#7bd389"],
      ["misiones", "Misiones", "⭐", "#4cc9f0"],
    ],
  },
  {
    id: "gta4", name: "Grand Theft Auto IV", shortName: "GTA IV", mapName: "Liberty City", year: 2008,
    accent: "#f4a261", land: "#5a5a5a", sea: "#24435c", seed: 4,
    islands: [[600, 1000, 380], [1150, 900, 300], [1550, 1150, 330], [1100, 1600, 200]],
    categories: [
      ["palomas", "Palomas", "🕊️", "#e9ecef"],
      ["saltos", "Saltos únicos", "🏍️", "#ffd23f"],
      ["armas", "Armas", "🔫", "#f77f00"],
      ["misiones", "Misiones", "⭐", "#4cc9f0"],
    ],
  },
  {
    id: "kcd1", name: "Kingdom Come: Deliverance", shortName: "KCD", mapName: "Bohemia", year: 2018,
    accent: "#d4a373", land: "#6f8f4e", sea: "#3a5a40", seed: 11,
    islands: [[1024, 1024, 900]],
    categories: [
      ["tesoros", "Tesoros", "💰", "#ffd23f"],
      ["hierbas", "Hierbas", "🌿", "#7bd389"],
      ["herreros", "Herreros y tiendas", "⚒️", "#adb5bd"],
      ["misiones", "Misiones secundarias", "📜", "#d4a373"],
      ["lugares", "Lugares", "🏰", "#4cc9f0"],
    ],
  },
  {
    id: "kcd2", name: "Kingdom Come: Deliverance II", shortName: "KCD II", mapName: "Bohemia (Trosky y Kuttenberg)", year: 2025,
    accent: "#e76f51", land: "#7a8f55", sea: "#344e41", seed: 12,
    islands: [[1024, 1024, 920]],
    categories: [
      ["tesoros", "Tesoros", "💰", "#ffd23f"],
      ["hierbas", "Hierbas", "🌿", "#7bd389"],
      ["comerciantes", "Comerciantes", "⚖️", "#adb5bd"],
      ["misiones", "Misiones secundarias", "📜", "#e76f51"],
      ["lugares", "Lugares", "🏰", "#4cc9f0"],
    ],
  },
];

function rng(seed) {
  let s = seed * 9301 + 49297;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function blob(r, cx, cy, rad) {
  const waves = Array.from({ length: 5 }, (_, k) => [0.06 + r() * 0.12 / (k + 1), r() * Math.PI * 2, k + 2]);
  const pts = [];
  for (let i = 0; i < 90; i++) {
    const t = (i / 90) * Math.PI * 2;
    let m = 1;
    for (const [a, p, f] of waves) m += a * Math.sin(f * t + p);
    pts.push([cx + Math.cos(t) * rad * m, cy + Math.sin(t) * rad * m]);
  }
  return pts;
}

function inside(pt, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

for (const g of games) {
  const r = rng(g.seed);
  const polys = g.islands.map(([x, y, rad]) => blob(r, x, y, rad));
  const onLand = (p) => polys.some((poly) => inside(p, poly));
  const randLand = () => {
    for (;;) {
      const p = [80 + r() * (W - 160), 80 + r() * (H - 160)];
      if (onLand(p)) return p.map(Math.round);
    }
  };

  const path = (poly) => "M" + poly.map((p) => p.map((n) => n.toFixed(1)).join(",")).join("L") + "Z";
  const roads = Array.from({ length: 14 }, () => {
    const a = randLand(), b = randLand();
    const mx = (a[0] + b[0]) / 2 + (r() - 0.5) * 300, my = (a[1] + b[1]) / 2 + (r() - 0.5) * 300;
    return `<path d="M${a}Q${mx},${my} ${b}" />`;
  }).join("");
  const towns = Array.from({ length: 7 }, () => {
    const [x, y] = randLand();
    return `<circle cx="${x}" cy="${y}" r="${30 + r() * 40}" />`;
  }).join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>
  <pattern id="grid" width="128" height="128" patternUnits="userSpaceOnUse"><path d="M128 0H0V128" fill="none" stroke="#ffffff" stroke-opacity=".06" stroke-width="2"/></pattern>
  <radialGradient id="sea" cx="50%" cy="50%" r="75%"><stop offset="0" stop-color="${g.sea}"/><stop offset="1" stop-color="#0b1d2a"/></radialGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#sea)"/>
<g fill="none" stroke="#ffffff" stroke-opacity=".12" stroke-width="22">${polys.map((p) => `<path d="${path(p)}"/>`).join("")}</g>
<g fill="${g.land}" stroke="#e9e2c7" stroke-width="5">${polys.map((p) => `<path d="${path(p)}"/>`).join("")}</g>
<g fill="#000" fill-opacity=".18">${towns}</g>
<g fill="none" stroke="#f1e3b5" stroke-opacity=".55" stroke-width="7" stroke-linecap="round">${roads}</g>
<rect width="${W}" height="${H}" fill="url(#grid)"/>
<text x="${W / 2}" y="${H - 60}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="46" fill="#fff" fill-opacity=".5">${g.mapName} — MAPA DE EJEMPLO (sustitúyelo por el tuyo)</text>
</svg>`;

  const categories = g.categories.map(([id, name, icon, color]) => ({ id, name, icon, color }));
  const markers = [];
  for (const c of categories) {
    const n = 6 + Math.floor(r() * 8);
    for (let i = 1; i <= n; i++) {
      const [x, y] = randLand();
      markers.push({
        id: `${c.id}-${i}`,
        cat: c.id,
        x, y,
        title: `${c.name} #${i}`,
        desc: "Marcador de ejemplo. Edítalo o bórralo con el modo editor.",
      });
    }
  }

  const game = {
    id: g.id, name: g.name, shortName: g.shortName, mapName: g.mapName,
    accent: g.accent, sample: true,
    image: { url: "map.svg", width: W, height: H },
    categories, markers,
  };

  const dir = join(root, g.id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "map.svg"), svg);
  writeFileSync(join(dir, "game.json"), JSON.stringify(game, null, 2));
}

const catalog = games.map((g) => ({
  id: g.id, name: g.name, shortName: g.shortName, mapName: g.mapName, year: g.year, accent: g.accent,
  path: `games/${g.id}/game.json`,
}));
mkdirSync(root, { recursive: true });
writeFileSync(join(root, "catalog.json"), JSON.stringify({ version: 1, games: catalog }, null, 2));
console.log(`Generados ${games.length} juegos en ${root}`);
