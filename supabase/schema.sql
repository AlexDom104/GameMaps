-- Ejecuta esto en Supabase → SQL Editor (plan gratuito).
-- Crea la tabla de progreso y las reglas para que cada usuario solo vea y edite lo suyo.

create table if not exists public.progress (
  user_id    uuid not null references auth.users (id) on delete cascade,
  game_id    text not null check (char_length(game_id) <= 64),
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, game_id)
);

alter table public.progress enable row level security;

drop policy if exists "leer mi progreso" on public.progress;
drop policy if exists "crear mi progreso" on public.progress;
drop policy if exists "editar mi progreso" on public.progress;
drop policy if exists "borrar mi progreso" on public.progress;

create policy "leer mi progreso"   on public.progress for select using (auth.uid() = user_id);
create policy "crear mi progreso"  on public.progress for insert with check (auth.uid() = user_id);
create policy "editar mi progreso" on public.progress for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "borrar mi progreso" on public.progress for delete using (auth.uid() = user_id);

-- Límite de tamaño por fila (evita abusos del plan gratuito): ~256 KB
alter table public.progress drop constraint if exists progress_size;
alter table public.progress add constraint progress_size check (pg_column_size(data) < 262144);

-- ============ Sugerencias de marcadores de la comunidad ============
-- Los usuarios con cuenta proponen marcadores; tú los revisas en Supabase → Table Editor → suggestions
-- (cambia status a 'approved' o 'rejected') y luego los pasas al game.json con tools/aprobar-sugerencias.mjs.
create table if not exists public.suggestions (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  game_id     text not null check (char_length(game_id) <= 64),
  cat         text not null check (char_length(cat) <= 64),
  title       text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 500),
  x           double precision not null,
  y           double precision not null,
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at  timestamptz not null default now()
);

alter table public.suggestions enable row level security;

drop policy if exists "enviar sugerencias" on public.suggestions;
drop policy if exists "ver mis sugerencias" on public.suggestions;

-- Cada usuario solo puede crear sugerencias pendientes a su nombre y ver las suyas.
create policy "enviar sugerencias" on public.suggestions for insert
  with check (auth.uid() = user_id and status = 'pending');
create policy "ver mis sugerencias" on public.suggestions for select using (auth.uid() = user_id);
