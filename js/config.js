// Configuración de cuentas (opcional).
// Deja los valores vacíos para funcionar solo con guardado local.
// Para activar cuentas gratuitas, crea un proyecto en https://supabase.com (plan Free),
// ejecuta supabase/schema.sql y pega aquí la "Project URL" y la clave "anon public".
// La clave anon es pública por diseño: la seguridad la dan las políticas RLS del schema.
window.GAMEMAPS_CONFIG = {
  supabaseUrl: "",
  supabaseAnonKey: "",
};

// URL pública del ZIP cuando esté publicado.
window.GAMEMAPS_CONFIG.portableUrl = "";
