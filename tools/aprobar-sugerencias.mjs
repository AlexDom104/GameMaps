// Pasa las sugerencias APROBADAS (status = 'approved' en Supabase) a los game.json.
// Se ejecuta solo en tu PC: necesita la clave service_role, que NUNCA debe ir en la web.
//
// Uso (PowerShell):
//   $env:SUPABASE_URL="https://xxxx.supabase.co"; $env:SUPABASE_SERVICE_KEY="eyJ..."
//   node tools/aprobar-sugerencias.mjs
// Después: git add, commit y push para publicar.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const { SUPABASE_URL, SUPABASE_SERVICE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.log("Define SUPABASE_URL y SUPABASE_SERVICE_KEY (ver comentario al inicio).");
  process.exit(1);
}
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "web", "games");
const headers = { apikey: SUPABASE_SERVICE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`, "Content-Type": "application/json" };

const res = await fetch(`${SUPABASE_URL}/rest/v1/suggestions?status=eq.approved&select=*`, { headers });
if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
const rows = await res.json();
if (!rows.length) { console.log("No hay sugerencias aprobadas pendientes."); process.exit(0); }

const done = [];
for (const r of rows) {
  const p = join(root, r.game_id, "game.json");
  if (!existsSync(p)) { console.warn(`Juego desconocido: ${r.game_id}`); continue; }
  const game = JSON.parse(readFileSync(p, "utf8"));
  const id = `comunidad-${r.id}`;
  if (!game.markers.some((m) => m.id === id)) {
    game.markers.push({ id, cat: r.cat, x: r.x, y: r.y, title: r.title, ...(r.description ? { desc: r.description } : {}), community: true });
    writeFileSync(p, JSON.stringify(game));
  }
  done.push(r.id);
  console.log(`+ ${r.game_id}: ${r.title}`);
}

// Marca como integradas (se borran de la cola)
if (done.length) {
  const del = await fetch(`${SUPABASE_URL}/rest/v1/suggestions?id=in.(${done.join(",")})`, { method: "DELETE", headers });
  if (!del.ok) console.warn("No se pudieron borrar de la cola:", await del.text());
}
console.log(`\n${done.length} marcadores añadidos.`);
