// Progreso guardado en el dispositivo (localStorage).
// Formato por juego: { [markerId]: { f: 1 | 0, t: timestampMs } }
// Guardar la fecha de cada cambio permite fusionar dispositivos sin perder datos.
(function () {
  const slots = JSON.parse(localStorage.getItem("gm:slots") || "[]");
  slots.unshift({ id: "", name: "Principal" });
  const current = slots.find(s => s.id === localStorage.getItem("gm:active")) || slots[0];
  window.Slots = {
    slots, current,
    select(id) {
      localStorage.setItem("gm:active", id);
      location.reload();
    },
    create(name) {
      if (slots.some(s => s.name.toLowerCase() === name.toLowerCase()))
        throw new Error("Ese nombre ya existe");
      const id = crypto.randomUUID();
      localStorage.setItem("gm:slots", JSON.stringify([...slots.slice(1), { id, name }]));
      this.select(id);
    }
  };
  const prefix = current.id ? "gm:slot:" + current.id + ":" : "gm:";
  const KEY = (gameId) => `${prefix}progress:${gameId}`;
  const listeners = new Set();

  function read(gameId) {
    try { return JSON.parse(localStorage.getItem(KEY(gameId))) || {}; } catch { return {}; }
  }
  function write(gameId, data, source = "local") {
    localStorage.setItem(KEY(gameId), JSON.stringify(data));
    listeners.forEach((fn) => fn(gameId, data, source));
  }

  // Fusión "el cambio más reciente gana" marcador a marcador.
  function merge(a = {}, b = {}) {
    const out = { ...a };
    for (const [id, v] of Object.entries(b)) {
      if (!out[id] || (v && v.t > out[id].t)) out[id] = v;
    }
    return out;
  }

  window.Progress = {
    get: read,
    isFound: (gameId, id) => read(gameId)[id]?.f === 1,
    set(gameId, id, found) {
      const data = read(gameId);
      data[id] = { f: found ? 1 : 0, t: Date.now() };
      write(gameId, data);
    },
    replace: write,
    merge,
    reset(gameId) {
      const data = read(gameId), now = Date.now();
      for (const id of Object.keys(data)) data[id] = { f: 0, t: now };
      write(gameId, data);
    },
    count: (gameId) => Object.values(read(gameId)).filter((v) => v.f === 1).length,
    onChange: (fn) => listeners.add(fn),
    allGames() {
      const ids = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k.startsWith(prefix + "progress:")) ids.push(k.slice(prefix.length + 9));
      }
      return ids;
    },
  };

  // Preferencias de vista (categorías ocultas, etc.)
  window.Prefs = {
    get(gameId) {
      try { return JSON.parse(localStorage.getItem(`${prefix}prefs:${gameId}`)) || {}; } catch { return {}; }
    },
    set(gameId, prefs) { localStorage.setItem(`${prefix}prefs:${gameId}`, JSON.stringify(prefs)); },
  };

  // Borrador del editor
  window.Drafts = {
    get(gameId) {
      try { return JSON.parse(localStorage.getItem(`${prefix}draft:${gameId}`)); } catch { return null; }
    },
    set(gameId, game) { localStorage.setItem(`${prefix}draft:${gameId}`, JSON.stringify(game)); },
    clear(gameId) { localStorage.removeItem(`${prefix}draft:${gameId}`); },
  };

  // Respaldo automático en progreso.json cuando se usa GameMaps.exe portable
  if (location.hostname === "127.0.0.1" || location.hostname === "localhost") {
    let timer = null;
    const dumpAll = () => {
      const progress = {};
      for (const id of Progress.allGames()) progress[id] = Progress.get(id);
      return { app: "gamemaps", version: 1, progress };
    };
    fetch("/api/local-progress").then((r) => (r.ok ? r.json() : null)).then((data) => {
      if (!data || data.app !== "gamemaps" || !data.progress) return;
      for (const [id, p] of Object.entries(data.progress)) {
        write(id, merge(read(id), p), "local-file");
      }
    }).catch(() => {});
    Progress.onChange((_, __, source) => {
      if (source === "local-file") return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        fetch("/api/local-progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(dumpAll()),
        }).catch(() => {});
      }, 350);
    });
  }
})();
