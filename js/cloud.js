// Cuentas y sincronización en la nube (opcional) con Supabase, plan gratuito.
// Si no hay configuración, todo funciona igual con guardado local.
(function () {
  const cfg = window.GAMEMAPS_CONFIG || {};
  const enabled = !Slots.current.id && !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  const client = enabled ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;

  let user = null;
  const pushTimers = {};
  const statusListeners = new Set();
  let status = enabled ? "offline" : "local";

  function setStatus(s) { status = s; statusListeners.forEach((fn) => fn(s, user)); }

  async function pull(gameId) {
    if (!user) return;
    const { data, error } = await client
      .from("progress").select("data").eq("user_id", user.id).eq("game_id", gameId).maybeSingle();
    if (error) throw error;
    const merged = Progress.merge(Progress.get(gameId), data?.data || {});
    Progress.replace(gameId, merged, "cloud");
    await push(gameId); // sube la versión fusionada
  }

  async function push(gameId) {
    if (!user) return;
    setStatus("saving");
    const { error } = await client.from("progress").upsert({
      user_id: user.id, game_id: gameId, data: Progress.get(gameId), updated_at: new Date().toISOString(),
    });
    setStatus(error ? "error" : "synced");
    if (error) console.error(error);
  }

  async function syncAll() {
    if (!user) return;
    setStatus("saving");
    try {
      const { data, error } = await client.from("progress").select("game_id").eq("user_id", user.id);
      if (error) throw error;
      const ids = new Set([...Progress.allGames(), ...(data || []).map((r) => r.game_id)]);
      for (const id of ids) await pull(id);
      setStatus("synced");
    } catch (e) {
      console.error(e);
      setStatus("error");
    }
  }

  // Cada cambio local se sube tras una pequeña espera (agrupa clics rápidos).
  Progress.onChange((gameId, _data, source) => {
    if (!user || source === "cloud") return;
    clearTimeout(pushTimers[gameId]);
    setStatus("pending");
    pushTimers[gameId] = setTimeout(() => push(gameId), 1200);
  });

  if (enabled) {
    client.auth.onAuthStateChange((_event, session) => {
      const prev = user?.id;
      user = session?.user || null;
      setStatus(user ? "synced" : "offline");
      if (user && user.id !== prev) syncAll();
    });
    window.addEventListener("online", syncAll);
  }

  window.Cloud = {
    enabled,
    get user() { return user; },
    get status() { return status; },
    onStatus: (fn) => { statusListeners.add(fn); fn(status, user); },
    async signUp(email, password) {
      const { data, error } = await client.auth.signUp({ email, password });
      if (error) throw error;
      return data.session ? "ok" : "confirm"; // "confirm" = revisa tu correo
    },
    async signIn(email, password) {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    async signOut() { await client.auth.signOut(); },
    syncAll,
    async suggest(row) {
      if (!user) throw new Error("Inicia sesión primero");
      const { error } = await client.from("suggestions").insert({ ...row, user_id: user.id });
      if (error) throw error;
    },
  };
})();
