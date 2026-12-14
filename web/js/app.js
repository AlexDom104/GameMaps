(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let catalog = null;
  let game = null;        // juego actual (original o borrador)
  let map = null, imageLayer = null;
  let markerLayers = {};  // id -> L.Marker
  let prefs = {};
  let editor = false;
  let mode = null;        // null | "suggest" | "calibrate"
  let calib = [];         // pares {f:{x,y}, i:{x,y}} para calibrar
  let localImageUrl = null;

  // ---------- utilidades ----------
  function toast(msg, ms = 2600) {
    const t = $("#toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), ms);
  }
  function download(name, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function getJSON(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.json();
  }
  // Los marcadores usan las coordenadas del "marco" de referencia (p. ej. el mapa de la wiki).
  // La imagen mostrada puede ser otra (la tuya): transform convierte marco → píxeles de la imagen.
  // En Leaflet usamos lat = -y_imagen, lng = x_imagen (origen arriba-izquierda, compatible con teselas).
  const frame = () => game.frame || { width: game.image.width, height: game.image.height };
  function tf() {
    if (game.image.transform) return game.image.transform;
    const f = frame();
    return { ax: game.image.width / f.width, bx: 0, ay: game.image.height / f.height, by: 0 };
  }
  const toLatLng = (x, y) => { const t = tf(); return L.latLng(-(t.ay * y + t.by), t.ax * x + t.bx); };
  const imgOf = (ll) => ({ x: ll.lng, y: -ll.lat });
  const fromLatLng = (ll) => {
    const t = tf(), i = imgOf(ll);
    return { x: Math.round(((i.x - t.bx) / t.ax) * 10) / 10, y: Math.round(((i.y - t.by) / t.ay) * 10) / 10 };
  };
  const catOf = (id) => game.categories.find((c) => c.id === id) || { id, name: id, icon: "📍", color: "#999" };

  // ---------- rutas ----------
  async function route() {
    const parts = location.hash.replace(/^#\/?/, "").split("/");
    if (!catalog) catalog = await getJSON("games/catalog.json");
    if (parts[0] === "g" && parts[1]) return openGame(parts[1], parts[3]);
    showHome();
  }

  // ---------- inicio ----------
  for (const s of Slots.slots) $("#slot").add(new Option(s.name, s.id));
  $("#slot").value = Slots.current.id;
  $("#slot").onchange = e => Slots.select(e.target.value);
  $("#new-slot").onclick = () => {
    const name = prompt("Nombre de la nueva partida local (hasta 32 caracteres)")?.trim();
    if (!name) return;
    if (name.length > 32) return toast("Usa hasta 32 caracteres");
    try { Slots.create(name); } catch (err) { toast(err.message); }
  };
  $("#account-btn").hidden = !Cloud.enabled;
  $("#saved-only").onchange = showHome;
  const bundled = location.protocol === "app:";
  $("#offline-btn").hidden = bundled;
  async function showHome() {
    document.title = "GameMaps — Mapas interactivos gratis";
    $("#game-title").textContent = "";
    $("#mapview").hidden = true; $("#home").hidden = false;
    const offline = await offlineSet();
    $("#catalog").innerHTML = catalog.games.filter(g => !$("#saved-only").checked || offline.has(g.id)).map((g) => {
      const found = Progress.count(g.id);
      return `<article class="card" style="--accent:${g.accent}"><a href="#/g/${g.id}">
        <div class="card-top"><span class="card-short">${esc(g.shortName)}</span>
          ${offline.has(g.id) ? '<span class="badge">Disponible ✓</span>' : ""}</div>
        <h3>${esc(g.name)}</h3>
        <p>${esc(g.mapName)} · ${g.year}</p>
        <p class="card-progress">${found} encontrados${g.total ? " de " + g.total : ""}</p>
        <progress aria-label="Avance" value="${found}" max="${g.total || found || 1}"></progress>
        <strong>Abrir mapa →</strong></a>
        ${bundled ? "" : `<button class="btn" data-save="${g.id}">${offline.has(g.id) ? "Quitar descarga" : "Descargar" + (g.bytes ? " · " + (g.bytes/1e6).toFixed(2) + " MB" : "")}</button>`}
      </article>`;
    }).join("") || "<p>Aún no hay mapas descargados.</p>";
  }

  // ---------- mapa ----------
  async function openGame(id, focusId) {
    const entry = catalog.games.find((g) => g.id === id);
    if (!entry) { location.hash = "#/"; return; }
    $("#home").hidden = true; $("#mapview").hidden = false; // visible antes de medir el mapa
    if (!game || game.id !== id) {
      let original;
      try { original = await getJSON(entry.path); } catch { location.hash = "#/"; return toast("Mapa no disponible. Conéctate y descárgalo primero."); }
      original._base = entry.path.replace(/game\.json$/, "");
      const draft = Drafts.get(id);
      game = draft ? { ...draft, _base: original._base } : original;
      $("#draft-banner").hidden = !draft;
      prefs = Prefs.get(id);
      if (prefs.v !== 2) delete prefs.view; // vistas guardadas con el sistema de coordenadas antiguo
      prefs.v = 2;
      if (!prefs.hidden) {
        // Mapas con miles de puntos: empieza mostrando solo algunas categorías
        prefs.hidden = game.markers.length > 800 ? game.categories.slice(6).map((c) => c.id) : [];
      }
      localImageUrl = null;
      buildMap();
    }
    document.title = `${game.name} — Mapa interactivo | GameMaps`;
    $("#game-title").textContent = `${game.shortName} · ${Slots.current.name} · ${game.mapName}`;
    map.invalidateSize();
    if (focusId) focusMarker(focusId);
  }

  function imageUrl() {
    if (localImageUrl) return localImageUrl;
    const u = game.image.url;
    return /^(https?:|data:|blob:)/.test(u) ? u : game._base + u;
  }

  function buildMap() {
    document.documentElement.style.setProperty("--accent", game.accent || "#4cc9f0");
    $("#sample-banner").hidden = !game.sample;
    $("#image-banner").hidden = !game.needsImage || !!localImageUrl;
    renderCredits();
    const W = game.image.width, Hh = game.image.height;
    const bounds = L.latLngBounds([[-Hh, 0], [0, W]]);
    if (!map) {
      map = L.map("map", { crs: L.CRS.Simple, minZoom: -8, maxZoom: 3, zoomSnap: 0.25, attributionControl: false, zoomControl: false });
      L.control.zoom({ position: "topright" }).addTo(map);
      map.on("click", onMapClick);
      map.on("moveend", () => { prefs.view = { c: map.getCenter(), z: map.getZoom() }; Prefs.set(game.id, prefs); });
    }
    if (imageLayer) imageLayer.remove();
    const fitZ = map.getBoundsZoom(bounds);
    map.setMinZoom(Math.floor(fitZ) - 1);
    if (game.image.tiles && !localImageUrl) {
      // Imagen grande cortada en teselas con tools/teselas.mjs
      const levels = game.image.levels; // nivel levels-1 = resolución original
      imageLayer = L.tileLayer(game._base + game.image.tiles, {
        tileSize: 256, noWrap: true, bounds,
        minNativeZoom: -(levels - 1), maxNativeZoom: 0, zoomOffset: levels - 1, minZoom: -20, maxZoom: 3,
      }).addTo(map);
      map.setMaxZoom(2);
    } else {
      imageLayer = L.imageOverlay(imageUrl(), bounds).addTo(map);
      // Si la imagen del mapa no está publicada (p. ej. map.jpg solo en tu PC), usa la cuadrícula
      imageLayer.once("error", () => { if (!localImageUrl && game.image.url !== "map.svg") imageLayer.setUrl(game._base + "map.svg"); });
      map.setMaxZoom(Math.max(2, Math.ceil(fitZ) + 5));
    }
    map.setMaxBounds(bounds.pad(0.25));
    if (prefs.view) map.setView(prefs.view.c, prefs.view.z);
    else map.fitBounds(bounds);
    renderMarkers();
    renderCategories();
    fillCatSelect();
  }

  function iconFor(m, found) {
    const c = catOf(m.cat);
    return L.divIcon({
      className: "",
      html: `<div class="pin${found ? " found" : ""}" style="--c:${c.color}"><span>${c.icon}</span></div>`,
      iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14],
    });
  }

  function popupHtml(m) {
    const c = catOf(m.cat);
    const found = Progress.isFound(game.id, m.id);
    return `<div class="popup">
      <div class="popup-cat" style="color:${c.color}">${c.icon} ${esc(c.name)}</div>
      <h4>${esc(m.title)}</h4>
      ${m.desc ? `<p>${esc(m.desc)}</p>` : ""}
      <label class="check"><input type="checkbox" data-found="${esc(m.id)}" ${found ? "checked" : ""}/> Encontrado</label>
      <div class="popup-actions">
        <button class="link" data-share="${esc(m.id)}">🔗 Copiar enlace</button>
        ${/^https:\/\//.test(m.link || "") ? `<a class="link" href="${esc(m.link)}" target="_blank" rel="noopener">Ver en la wiki ↗</a>` : ""}
        ${editor ? `<button class="link" data-edit="${esc(m.id)}">✏️ Editar</button>
        <button class="link danger" data-del="${esc(m.id)}">🗑 Borrar</button>` : ""}
      </div></div>`;
  }

  function renderMarkers() {
    Object.values(markerLayers).forEach((l) => l.remove());
    markerLayers = {};
    for (const m of game.markers) {
      const found = Progress.isFound(game.id, m.id);
      const lm = L.marker(toLatLng(m.x, m.y), { icon: iconFor(m, found), draggable: editor, title: m.title });
      lm.bindPopup(() => popupHtml(m));
      lm.on("click", () => { if (mode === "calibrate") { lm.closePopup(); calibPickMarker(m); } });
      lm.on("dragend", () => {
        Object.assign(m, fromLatLng(lm.getLatLng()));
        saveDraft();
      });
      markerLayers[m.id] = lm;
    }
    applyVisibility();
    updateProgress();
  }

  function isVisible(m) {
    if (prefs.hidden.includes(m.cat)) return false;
    if (prefs.hideFound && Progress.isFound(game.id, m.id)) return false;
    return true;
  }
  function applyVisibility() {
    for (const m of game.markers) {
      const lm = markerLayers[m.id];
      if (!lm) continue;
      if (isVisible(m)) lm.addTo(map); else lm.remove();
    }
    $("#hide-found").checked = !!prefs.hideFound;
  }

  function updateProgress() {
    const ids = new Set(game.markers.map((m) => m.id));
    const p = Progress.get(game.id);
    const done = [...ids].filter((id) => p[id]?.f === 1).length;
    $("#progress-text").textContent = `${done} / ${ids.size}`;
    $("#progress-bar").style.width = ids.size ? `${(done / ids.size) * 100}%` : "0";
    renderCategories();
  }

  function renderCategories() {
    const p = Progress.get(game.id);
    $("#categories").innerHTML = game.categories.map((c) => {
      const ms = game.markers.filter((m) => m.cat === c.id);
      const done = ms.filter((m) => p[m.id]?.f === 1).length;
      const on = !prefs.hidden.includes(c.id);
      return `<li class="${on ? "" : "off"}" data-cat="${esc(c.id)}" style="--c:${c.color}">
        <span class="cat-icon">${c.icon}</span><span class="cat-name">${esc(c.name)}</span>
        <span class="cat-count">${done}/${ms.length}</span></li>`;
    }).join("");
  }

  function setFound(id, found) {
    Progress.set(game.id, id, found);
    const m = game.markers.find((x) => x.id === id);
    if (m && markerLayers[id]) markerLayers[id].setIcon(iconFor(m, found));
    applyVisibility();
    updateProgress();
  }

  function focusMarker(id) {
    const m = game.markers.find((x) => x.id === id);
    if (!m) return;
    if (prefs.hidden.includes(m.cat)) { prefs.hidden = prefs.hidden.filter((c) => c !== m.cat); applyVisibility(); renderCategories(); }
    const lm = markerLayers[id];
    lm.addTo(map);
    map.setView(lm.getLatLng(), Math.max(map.getZoom(), 0));
    lm.openPopup();
  }

  // ---------- eventos de la barra lateral ----------
  $("#categories").addEventListener("click", (e) => {
    const li = e.target.closest("li[data-cat]"); if (!li) return;
    const id = li.dataset.cat;
    prefs.hidden = prefs.hidden.includes(id) ? prefs.hidden.filter((c) => c !== id) : [...prefs.hidden, id];
    Prefs.set(game.id, prefs); applyVisibility(); renderCategories();
  });
  $("#cats-all").onclick = () => { prefs.hidden = []; Prefs.set(game.id, prefs); applyVisibility(); renderCategories(); };
  $("#cats-none").onclick = () => { prefs.hidden = game.categories.map((c) => c.id); Prefs.set(game.id, prefs); applyVisibility(); renderCategories(); };
  $("#hide-found").onchange = (e) => { prefs.hideFound = e.target.checked; Prefs.set(game.id, prefs); applyVisibility(); };
  $("#sidebar-toggle").onclick = () => { $("#sidebar").classList.toggle("collapsed"); setTimeout(() => map && map.invalidateSize(), 250); };

  $("#search").addEventListener("input", (e) => {
    const q = e.target.value.trim().toLowerCase();
    if (!q) { $("#search-results").innerHTML = ""; return; }
    const hits = game.markers.filter((m) => (m.title + " " + (m.desc || "")).toLowerCase().includes(q)).slice(0, 30);
    $("#search-results").innerHTML = hits.map((m) =>
      `<button data-go="${esc(m.id)}">${catOf(m.cat).icon} ${esc(m.title)}</button>`).join("") || '<p class="hint">Sin resultados</p>';
  });
  $("#search-results").addEventListener("click", (e) => {
    const b = e.target.closest("[data-go]"); if (b) focusMarker(b.dataset.go);
  });

  // Delegación para botones dentro de los globos del mapa
  document.addEventListener("change", (e) => {
    const id = e.target.dataset?.found;
    if (id) setFound(id, e.target.checked);
  });
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-share],[data-edit],[data-del]"); if (!t) return;
    if (t.dataset.share) {
      const url = `${location.href.split("#")[0]}#/g/${game.id}/m/${t.dataset.share}`;
      navigator.clipboard?.writeText(url).then(() => toast("Enlace copiado"), () => prompt("Copia el enlace:", url));
    } else if (t.dataset.edit) {
      openMarkerForm(game.markers.find((m) => m.id === t.dataset.edit));
    } else if (t.dataset.del) {
      if (!confirm("¿Borrar este marcador del borrador?")) return;
      game.markers = game.markers.filter((m) => m.id !== t.dataset.del);
      map.closePopup(); saveDraft(); renderMarkers();
    }
  });

  // ---------- herramientas ----------
  $("#export-progress").onclick = () => {
    const all = {};
    for (const id of Progress.allGames()) all[id] = Progress.get(id);
    download(`gamemaps-progreso-${Slots.current.name}-${new Date().toISOString().slice(0, 10)}.json`, { app: "gamemaps", version: 1, progress: all });
  };
  $("#import-progress").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.app !== "gamemaps") throw new Error("Archivo no válido");
      for (const [id, p] of Object.entries(data.progress)) Progress.replace(id, Progress.merge(Progress.get(id), p));
      renderMarkers(); toast("Progreso importado y fusionado");
    } catch (err) { toast("No se pudo importar: " + err.message); }
    e.target.value = "";
  };
  $("#reset-progress").onclick = () => {
    if (!confirm(`¿Reiniciar todo tu progreso de ${game.name}?`)) return;
    Progress.reset(game.id); renderMarkers(); toast("Progreso reiniciado");
  };

  // ---------- sin conexión ----------

  async function offlineSet() {
    if (bundled) return new Set(catalog.games.map(g => g.id));
    const set = new Set();
    try {
      const c = await caches.open("gm-games");
      for (const g of catalog.games) {
        const res = await c.match(g.path);
        if (!res) continue;
        const url = (await res.json()).image.url;
        if (url && await c.match(g.path.replace("game.json", url))) set.add(g.id);
      }
    } catch (err) { console.warn(err); }
    return set;
  }
  const pending = new Set();
  async function manageMap(id, button, allowRemove) {
    if (pending.has(id)) return;
    if (!navigator.serviceWorker || !window.caches) return toast("Usa HTTPS o localhost para descargar mapas");
    const entry = catalog.games.find(g => g.id === id);
    const label = button.textContent;
    pending.add(id);
    button.disabled = true;
    button.textContent = "Preparando…";
    try {
      const c = await caches.open("gm-games");
      if ((await offlineSet()).has(id)) {
        if (!allowRemove) return toast("Ya está disponible sin conexión");
        if (!confirm("¿Quitar la descarga de " + entry.mapName + "? Conservarás el avance de todas las partidas.")) return;
        const img = (await (await c.match(entry.path)).json()).image.url;
        await c.delete(entry.path);
        await c.delete(entry.path.replace("game.json", img));
        toast("Descarga eliminada. Avance conservado.");
      } else {
        button.textContent = "Descargando…";
        await navigator.serviceWorker.register("sw.js");
        await Promise.race([navigator.serviceWorker.ready, new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Modo sin conexión no disponible")), 20000))]);
        const original = await getJSON(entry.path);
        if (!original.image.url || original.image.tiles) throw new Error("Este mapa requiere conexión");
        await c.addAll([entry.path, entry.path.replace("game.json", original.image.url)]);
        toast("Mapa disponible sin conexión");
      }
    } catch (err) { toast("No se pudo completar la operación. " + err.message); }
    finally {
      pending.delete(id);
      button.disabled = false;
      button.textContent = label;
      if (!$("#home").hidden) showHome();
    }
  }
  $("#catalog").onclick = e => {
    const button = e.target.closest("[data-save]");
    if (button) manageMap(button.dataset.save, button, true);
  };
  $("#offline-btn").onclick = e => manageMap(game.id, e.currentTarget, false);

  // ---------- editor ----------
  function saveDraft() {
    const { _base, ...clean } = game;
    Drafts.set(game.id, clean);
    $("#draft-banner").hidden = false;
  }
  $("#draft-discard").onclick = async () => {
    if (!confirm("¿Descartar todos los cambios del editor para este juego?")) return;
    Drafts.clear(game.id);
    const id = game.id; game = null; await openGame(id);
    toast("Borrador descartado");
  };
  $("#editor-toggle").onchange = (e) => {
    editor = e.target.checked;
    $("#map").classList.toggle("editing", editor);
    renderMarkers();
    toast(editor ? "Editor activo: haz clic en el mapa para añadir un marcador" : "Editor desactivado");
  };
  function fillCatSelect() {
    $("#marker-form").elements.cat.innerHTML = game.categories.map((c) => `<option value="${esc(c.id)}">${c.icon} ${esc(c.name)}</option>`).join("");
  }
  function setMode(m) {
    mode = m;
    $("#map").classList.toggle("picking", !!m);
  }
  function onMapClick(e) {
    if (mode === "calibrate") return calibPickImage(e.latlng);
    if (mode === "suggest") { setMode(null); return openSuggestForm(fromLatLng(e.latlng)); }
    if (!editor) return;
    const { x, y } = fromLatLng(e.latlng);
    openMarkerForm({ id: "", title: "", desc: "", cat: game.categories[0]?.id, x, y });
  }

  // ---------- calibración (alinear los marcadores con tu propia imagen) ----------
  // Eliges 2 marcadores alejados entre sí y haces clic en su posición real en la imagen.
  $("#calib-start").onclick = () => {
    calib = []; setMode("calibrate");
    toast("Calibrar 1/2: haz clic en un marcador conocido (lejos del centro)", 6000);
  };
  $("#calib-reset").onclick = () => {
    delete game.image.transform; saveDraft(); renderMarkers();
    toast("Calibración restablecida (escala proporcional)");
  };
  function calibPickMarker(m) {
    if (calib.length && !calib[calib.length - 1].i) return toast("Ahora haz clic en la posición real de ese marcador en la imagen");
    calib.push({ f: { x: m.x, y: m.y } });
    toast(`Ahora haz clic donde está realmente «${m.title}» en tu imagen`, 6000);
  }
  function calibPickImage(ll) {
    const last = calib[calib.length - 1];
    if (!last || last.i) return toast("Primero haz clic en un marcador");
    last.i = imgOf(ll);
    if (calib.length < 2) return toast("Calibrar 2/2: haz clic en otro marcador, lo más lejos posible del primero", 6000);
    const [a, b] = calib, f = frame();
    if (Math.abs(b.f.x - a.f.x) < f.width * 0.1 || Math.abs(b.f.y - a.f.y) < f.height * 0.1) {
      calib = []; return toast("Los dos marcadores están demasiado cerca o alineados. Vuelve a empezar con otros.", 6000);
    }
    const ax = (b.i.x - a.i.x) / (b.f.x - a.f.x), ay = (b.i.y - a.i.y) / (b.f.y - a.f.y);
    game.image.transform = { ax, bx: a.i.x - ax * a.f.x, ay, by: a.i.y - ay * a.f.y };
    setMode(null); calib = []; saveDraft(); renderMarkers();
    toast("Calibración guardada ✓ Exporta game.json para publicarla.", 5000);
  }

  // ---------- sugerencias de la comunidad ----------
  $("#suggest-btn").onclick = () => {
    if (!Cloud.enabled) return toast("Las sugerencias necesitan que el sitio tenga cuentas activadas (ver README).", 5000);
    if (!Cloud.user) { toast("Inicia sesión para sugerir marcadores"); return $("#account-btn").click(); }
    setMode("suggest");
    $("#sidebar").classList.add("collapsed");
    setTimeout(() => map.invalidateSize(), 250);
    toast("Haz clic en el mapa donde está lo que quieres sugerir", 5000);
  };
  function openSuggestForm(pos) {
    const f = $("#suggest-form");
    f.elements.cat.innerHTML = game.categories.map((c) => `<option value="${esc(c.id)}">${c.icon} ${esc(c.name)}</option>`).join("");
    f.elements.x.value = pos.x; f.elements.y.value = pos.y;
    $("#sidebar").classList.remove("collapsed");
    f.hidden = false; f.elements.title.focus();
  }
  $("#suggest-cancel").onclick = () => { $("#suggest-form").hidden = true; };
  $("#suggest-form").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      await Cloud.suggest({
        game_id: game.id, cat: f.elements.cat.value, title: f.elements.title.value.trim(),
        description: f.elements.desc.value.trim(), x: +f.elements.x.value, y: +f.elements.y.value,
      });
      f.reset(); f.hidden = true;
      toast("¡Gracias! Tu sugerencia queda pendiente de revisión.");
    } catch (err) { toast("No se pudo enviar: " + err.message, 5000); }
  };

  // ---------- créditos (obligatorios por la licencia CC BY-SA) ----------
  function renderCredits() {
    const s = game.sources || [];
    $("#credits").hidden = !s.length;
    if (!s.length) return;
    const sites = [...new Set(s.map((x) => x.site))];
    $("#credits").innerHTML = `<summary>Datos: ${sites.map(esc).join(", ")} · CC BY-SA</summary>
      <p class="hint">Ubicaciones de ${sites.map(esc).join(", ")}, con licencia
      <a href="https://creativecommons.org/licenses/by-sa/3.0/deed.es" target="_blank" rel="noopener">CC BY-SA 3.0</a>.
      Adaptadas (traducción y conversión de coordenadas). Estos datos se comparten con la misma licencia.</p>
      <ul class="sources">${s.map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a> <span class="hint">(${esc(x.date)})</span></li>`).join("")}</ul>`;
  }
  function openMarkerForm(m) {
    const f = $("#marker-form");
    $("#editor-panel").open = true;
    $("#sidebar").classList.remove("collapsed");
    f.hidden = false;
    for (const k of ["id", "title", "cat", "desc", "x", "y"]) f.elements[k].value = m[k] ?? "";
    f.elements.title.focus();
  }
  $("#marker-cancel").onclick = () => { $("#marker-form").hidden = true; };
  $("#marker-form").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    const data = { title: f.elements.title.value.trim(), cat: f.cat.value, desc: f.desc.value.trim(), x: +f.x.value, y: +f.y.value };
    let m = game.markers.find((x) => x.id === f.elements.id.value);
    if (m) Object.assign(m, data);
    else {
      const n = game.markers.filter((x) => x.cat === data.cat).length + 1;
      let id = `${data.cat}-${n}`;
      while (game.markers.some((x) => x.id === id)) id += "x";
      m = { id, ...data };
      game.markers.push(m);
    }
    f.hidden = true; saveDraft(); renderMarkers(); focusMarker(m.id);
  };
  $("#cat-form").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    const c = { id: f.elements.id.value.trim(), name: f.elements.name.value.trim(), icon: f.icon.value || "📍", color: f.color.value };
    const i = game.categories.findIndex((x) => x.id === c.id);
    if (i >= 0) game.categories[i] = c; else game.categories.push(c);
    saveDraft(); fillCatSelect(); renderMarkers(); f.reset();
    toast(`Categoría «${c.name}» guardada`);
  };
  $("#map-image").onchange = (e) => {
    const file = e.target.files[0]; if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      localImageUrl = url;
      // Los marcadores conservan su marco de coordenadas; la imagen nueva se ajusta por escala
      // (y luego, si hace falta, con «Calibrar»).
      game.frame ||= { width: game.image.width, height: game.image.height };
      game.image = { url: file.name, width: img.naturalWidth, height: img.naturalHeight };
      game.sample = false; game.needsImage = false;
      prefs.view = null;
      saveDraft(); buildMap();
      toast(`Imagen cargada (${img.naturalWidth}×${img.naturalHeight})`);
    };
    img.src = url;
  };
  $("#export-game").onclick = () => {
    const { _base, ...clean } = game;
    download("game.json", clean);
    toast(`Copia game.json (y tu imagen «${game.image.url}») a web/games/${game.id}/`, 6000);
  };

  // ---------- cuenta ----------
  const statusText = { local: "💾 Guardado en este dispositivo", offline: "💾 Local (sin sesión)", pending: "⏳ Cambios pendientes", saving: "⏳ Guardando…", synced: "☁️ Sincronizado", error: "⚠️ Error al sincronizar" };
  Cloud.onStatus((s, user) => {
    $("#sync-status").textContent = statusText[s] || "";
    $("#account-btn").textContent = user ? "Mi cuenta" : "Iniciar sesión";
    if (s === "synced" && game && !$("#mapview").hidden) renderMarkers();
  });
  $("#account-btn").onclick = () => {
    $("#auth-disabled").hidden = Cloud.enabled;
    $("#auth-signed-out").hidden = !Cloud.enabled || !!Cloud.user;
    $("#auth-signed-in").hidden = !Cloud.enabled || !Cloud.user;
    if (Cloud.user) $("#auth-email").textContent = Cloud.user.email;
    $("#auth-msg").textContent = "";
    $("#auth-dialog").showModal();
  };
  $("#auth-form").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, mode = e.submitter?.value || "login";
    $("#auth-msg").textContent = "Un momento…";
    try {
      if (mode === "signup") {
        const r = await Cloud.signUp(f.email.value, f.password.value);
        $("#auth-msg").textContent = r === "confirm" ? "Cuenta creada. Revisa tu correo para confirmarla y luego entra." : "¡Cuenta creada!";
        if (r === "ok") $("#auth-dialog").close();
      } else {
        await Cloud.signIn(f.email.value, f.password.value);
        $("#auth-dialog").close(); toast("Sesión iniciada. Sincronizando tu progreso…");
      }
    } catch (err) { $("#auth-msg").textContent = "Error: " + err.message; }
  };
  $("#logout-btn").onclick = async () => { await Cloud.signOut(); $("#auth-dialog").close(); toast("Sesión cerrada. Tu progreso sigue guardado aquí."); };

  // ---------- arranque ----------
  if (matchMedia("(max-width: 720px)").matches) $("#sidebar").classList.add("collapsed");
  window.addEventListener("hashchange", route);
  route().catch((err) => { console.error(err); toast("Error al cargar: " + err.message, 8000); });

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch((e) => console.warn("SW", e));
  }
})();
