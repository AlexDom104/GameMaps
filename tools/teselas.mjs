// Corta una imagen de mapa grande en teselas (como Google Maps) para que cargue rápido.
// Uso:
//   cd tools && npm install
//   node teselas.mjs <id-del-juego> <ruta-a-tu-imagen.png|jpg|webp>
// Resultado: web/games/<id>/tiles/{z}/{x}/{y}.webp y game.json actualizado.

import sharp from "sharp";
import { mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

sharp.cache(false);
const [id, src] = process.argv.slice(2);
if (!id || !src) {
  console.log("Uso: node teselas.mjs <id-del-juego> <imagen>");
  process.exit(1);
}
const gameDir = join(dirname(fileURLToPath(import.meta.url)), "..", "web", "games", id);
const gamePath = join(gameDir, "game.json");
if (!existsSync(gamePath)) throw new Error(`No existe ${gamePath}`);

const TILE = 256;
const meta = await sharp(src, { limitInputPixels: false }).metadata();
const W = meta.width, H = meta.height;
// niveles hasta que la imagen completa quepa en una tesela
const levels = Math.max(1, Math.ceil(Math.log2(Math.max(W, H) / TILE)) + 1);
const outDir = join(gameDir, "tiles");
rmSync(outDir, { recursive: true, force: true });

let total = 0;
for (let z = 0; z < levels; z++) {
  const scale = 2 ** (z - (levels - 1));
  const w = Math.max(1, Math.ceil(W * scale)), h = Math.max(1, Math.ceil(H * scale));
  const level = await sharp(src, { limitInputPixels: false }).resize(w, h).raw().toBuffer({ resolveWithObject: true });
  const cols = Math.ceil(w / TILE), rows = Math.ceil(h / TILE);
  for (let x = 0; x < cols; x++) {
    mkdirSync(join(outDir, String(z), String(x)), { recursive: true });
    for (let y = 0; y < rows; y++) {
      const left = x * TILE, top = y * TILE;
      const tw = Math.min(TILE, w - left), th = Math.min(TILE, h - top);
      await sharp(level.data, { raw: level.info })
        .extract({ left, top, width: tw, height: th })
        .extend({ right: TILE - tw, bottom: TILE - th, background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .webp({ quality: 82 })
        .toFile(join(outDir, String(z), String(x), `${y}.webp`));
      total++;
    }
  }
  console.log(`nivel ${z}: ${w}×${h} → ${cols * rows} teselas`);
}

const game = JSON.parse(readFileSync(gamePath, "utf8"));
game.frame ||= { width: game.image.width, height: game.image.height };
const prevTransform = game.image.transform;
game.image = { tiles: "tiles/{z}/{x}/{y}.webp", levels, width: W, height: H };
if (prevTransform && game.image.width === W) game.image.transform = prevTransform;
game.needsImage = false;
delete game.sample;
writeFileSync(gamePath, JSON.stringify(game));
console.log(`\nListo: ${total} teselas en ${outDir}`);
console.log("Abre el juego en la web; si los marcadores no cuadran usa «Modo editor → Calibrar con 2 puntos».");
