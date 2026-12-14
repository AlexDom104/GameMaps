# GameMaps — mapas interactivos gratis

Mapas interactivos para **GTA VI, GTA V, GTA IV, Kingdom Come: Deliverance I y II** (y los que quieras añadir).
Todo gratis: alojamiento, cuentas y guardado de progreso.

- 🗺️ Visor con zoom, categorías, búsqueda y enlaces directos a un marcador
- ✅ Marca lo que has encontrado; se guarda en tu dispositivo **sin cuenta**
- ☁️ Cuenta gratuita opcional que sincroniza el progreso entre dispositivos (Supabase, plan Free)
- 📦 Exportar / importar el progreso en un archivo `.json`
- ⬇️ Descargar mapas para usarlos sin conexión e instalar la web como app (PWA)
- 🖥️ Versión de escritorio para Windows (Electron) con todos los mapas incluidos
- ✏️ Editor integrado: crea categorías y marcadores sobre tu propia imagen del mapa y exporta `game.json`

> Los mapas y marcadores actuales son **de ejemplo** (generados por `tools/generar-ejemplos.mjs`).

## Estructura

```
web/                 ← la web completa (esto es lo que se publica)
  index.html, css/, js/, sw.js, manifest.webmanifest
  js/config.js       ← aquí se activan las cuentas (Supabase)
  games/catalog.json ← lista de juegos
  games/<juego>/game.json + imagen del mapa
desktop/             ← app de escritorio (Electron)
supabase/schema.sql  ← base de datos de progreso
tools/               ← generador de datos de ejemplo
.github/workflows/   ← publicación automática en GitHub Pages
```

## Probar en tu PC

```powershell
python -m http.server 8765 --directory web
```
Abre http://localhost:8765

## 1. Publicar la web gratis (GitHub Pages)

1. Crea un repositorio en GitHub (p. ej. `gamemaps`) y sube esta carpeta:
   ```powershell
   git init; git add .; git commit -m "Primera versión"; git branch -M main
   git remote add origin https://github.com/TU_USUARIO/gamemaps.git; git push -u origin main
   ```
2. En GitHub: **Settings → Pages → Source: GitHub Actions**.
3. Cada `git push` publica la web en `https://TU_USUARIO.github.io/gamemaps/`.

Alternativas igual de gratuitas: Cloudflare Pages o Netlify (carpeta a publicar: `web`).

## 2. Activar cuentas gratuitas (opcional)

Sin esto la web funciona igual: el progreso se queda en el navegador de cada persona.

1. Crea una cuenta en https://supabase.com y un proyecto nuevo (plan **Free**).
2. **SQL Editor** → pega el contenido de `supabase/schema.sql` → **Run**.
3. **Authentication → URL Configuration**: pon la URL de tu web en *Site URL*
   (p. ej. `https://TU_USUARIO.github.io/gamemaps/`).
4. **Project Settings → API**: copia *Project URL* y la clave *anon public* en `web/js/config.js`.
5. Sube los cambios (`git push`). Ya aparece «Crear cuenta» en la web.

La clave *anon* es pública por diseño; las reglas RLS del schema hacen que cada usuario solo
pueda leer y escribir su propio progreso. **Nunca** pongas la clave `service_role` en la web.

Límites del plan gratuito (más que suficientes para empezar): 50 000 usuarios activos al mes y
500 MB de base de datos. Cada juego guardado ocupa unos pocos KB por usuario.

## 3. Versión descargable

**Opción A — Instalar la web como app (sin hacer nada extra):** en Chrome/Edge, abre la web y
pulsa el icono «Instalar» de la barra de direcciones. En el móvil: «Añadir a pantalla de inicio».
Usa «Herramientas → Descargar mapa para usar sin conexión» para cada juego.

**Opción B — Programa de Windows (.exe):**
```powershell
cd desktop
npm install
npm start          # abrirla para probar
npm run dist       # genera el instalador y la versión portable en desktop/dist/
```
Sube los `.exe` a **GitHub → Releases** para que la gente los descargue gratis.
La app incluye todos los mapas, funciona sin conexión y también permite iniciar sesión.

## Datos reales de las wikis (legal, CC BY-SA)

`tools/importar-wiki.mjs` descarga las ubicaciones de los mapas interactivos de GTA Wiki y
Kingdom Come Wiki (Fandom), cuyo texto tiene licencia CC BY-SA 3.0. No descarga imágenes.

```powershell
node tools/importar-wiki.mjs          # todos los juegos
node tools/importar-wiki.mjs gta5     # solo uno
```

| Juego | Marcadores | Contenido |
|---|---|---|
| GTA V | 319 | trozos de carta, submarino, residuos nucleares, mosaicos, Epsilon, saltos, puentes, vuelos, carteles, robos |
| GTA IV | 862 | 200 palomas, saltos, puentes, coches de Stevie, personajes, armas, misiones |
| GTA VI | 3233 | puntos de interés (cajeros, tiendas, saltos, flamencos, meteoritos…) |
| KCD (Sasau) | 1067 | lugares, nidos, tumbas, santuarios, campamentos, comerciantes… |
| KCD II Trosky / Kuttenberg | 476 / 631 | viaje rápido, lugares de interés, comerciantes, campamentos… |

Obligaciones de la licencia (ya cumplidas en la web): citar la fuente (panel «Datos» de cada
mapa) y compartir los `game.json` con la misma licencia (`web/games/LICENCIA-DATOS.md`).
Las piezas de nave de GTA V no se incluyen: la wiki las tiene sobre otra imagen distinta.

### Poner la imagen real del mapa

Las coordenadas son las de la imagen de referencia de la wiki (`frame.reference` en el JSON).
Usa una imagen **tuya** (capturas del mapa del juego unidas):

1. **Modo editor → Usar mi propia imagen de mapa**. Los marcadores se escalan a su tamaño.
2. Si no cuadran: **Calibrar con 2 puntos**. Pulsa un marcador que conozcas y haz clic en su
   sitio real; repite con otro alejado. Revisa y **Exportar game.json**.
3. Imagen grande: córtala en teselas para que cargue rápido.
   ```powershell
   cd tools; npm install; node teselas.mjs gta5 C:\ruta\mi-mapa.png
   ```
   Copia la calibración exportada (`image.transform`) al `game.json` si la hiciste antes.

### Sugerencias de la comunidad

Con cuentas activadas, el botón **Sugerir un marcador** guarda propuestas en la tabla
`suggestions` de Supabase. Revísalas en *Table Editor* (status → `approved`) y ejecuta
`tools/aprobar-sugerencias.mjs` (instrucciones dentro) para añadirlas a los `game.json`.

## Añadir tus propios mapas y marcadores

1. Abre el juego en la web → **Modo editor** → «Usar mi propia imagen de mapa».
2. Haz clic en el mapa para crear marcadores, arrástralos, edítalos; crea categorías.
   Todo se guarda como borrador en tu navegador.
3. Pulsa **Exportar game.json** y copia ese archivo y tu imagen a `web/games/<juego>/`.
4. Para un juego nuevo, añade una entrada en `web/games/catalog.json`.

Formato de `game.json`: las coordenadas `x`, `y` son píxeles de la imagen (origen arriba a la izquierda).
Imágenes muy grandes (más de ~8000 px) conviene cortarlas en teselas; avísame si lo necesitas.

## Aviso legal importante

- No copies marcadores, textos ni imágenes de otras webs de mapas (gtabase, gta6map.io, etc.):
  son trabajo suyo y protegido. Crea tus propios datos (jugando, con la comunidad, etc.).
- Las imágenes de los mapas de los juegos pertenecen a Rockstar Games / Warhorse Studios. Muchos
  sitios de fans las usan, pero hazlo sin fines de lucro, citando la fuente y retirándolas si te lo piden.
- Mantén el aviso de «proyecto de fans sin afiliación» del pie de página.
