-- =====================================================================
--  INCIDENCIAS · esquema multiusuario para Supabase
--  Pégalo en Supabase → SQL Editor → New query → Run (una sola vez)
-- =====================================================================

-- 1) Perfiles (rol y nombre de cada usuario)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  nombre text,
  rol text not null default 'USUARIO' check (rol in ('ADMIN','USUARIO','VISOR')),
  created_at timestamptz default now()
);

-- El primer usuario que se crea es ADMIN; los demás, USUARIO.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, email, nombre, rol)
  values (new.id, new.email, split_part(new.email,'@',1),
          case when (select count(*) from public.profiles) = 0 then 'ADMIN' else 'USUARIO' end);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Rol del usuario actual (para las reglas de seguridad)
create or replace function public.mi_rol() returns text
language sql stable security definer set search_path = public as $$
  select rol from public.profiles where id = auth.uid()
$$;

-- 2) Incidencias (cada una es un JSON; "rev" detecta ediciones simultáneas)
create table if not exists public.incidencias (
  id uuid primary key default gen_random_uuid(),
  num bigint not null unique,
  rev int not null default 1,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  updated_by uuid references auth.users(id)
);
create or replace function public.inc_touch() returns trigger
language plpgsql as $$
begin
  new.rev := old.rev + 1; new.updated_at := now(); new.updated_by := auth.uid();
  return new;
end $$;
drop trigger if exists inc_touch on public.incidencias;
create trigger inc_touch before update on public.incidencias
  for each row execute function public.inc_touch();

-- 3) Configuración compartida (categorías, estados, plantillas, logo…)
create table if not exists public.config (
  id int primary key check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz default now()
);

-- 3b) Documentación de equipos (manuales, fichas, certificados…): metadatos; el archivo va al almacén
create table if not exists public.docs_equipo (
  id uuid primary key default gen_random_uuid(),
  equipo text not null,
  data jsonb not null default '{}'::jsonb,
  creado_por uuid default auth.uid(),
  created_at timestamptz default now()
);
alter table public.docs_equipo enable row level security;
drop policy if exists "docs_lectura" on public.docs_equipo;
drop policy if exists "docs_alta"    on public.docs_equipo;
drop policy if exists "docs_borrado" on public.docs_equipo;
create policy "docs_lectura" on public.docs_equipo for select to authenticated using (true);
create policy "docs_alta"    on public.docs_equipo for insert to authenticated
  with check (public.mi_rol() in ('ADMIN','USUARIO'));
create policy "docs_borrado" on public.docs_equipo for delete to authenticated
  using (public.mi_rol() = 'ADMIN' or (public.mi_rol() = 'USUARIO' and creado_por = auth.uid()));

-- 4) Seguridad por filas (RLS): solo usuarios autenticados; escritura según rol
alter table public.profiles    enable row level security;
alter table public.incidencias enable row level security;
alter table public.config      enable row level security;

drop policy if exists "perfiles_lectura" on public.profiles;
drop policy if exists "perfiles_admin"   on public.profiles;
create policy "perfiles_lectura" on public.profiles for select to authenticated using (true);
create policy "perfiles_admin"   on public.profiles for update to authenticated
  using (public.mi_rol() = 'ADMIN') with check (public.mi_rol() = 'ADMIN');

drop policy if exists "inc_lectura" on public.incidencias;
drop policy if exists "inc_alta"    on public.incidencias;
drop policy if exists "inc_edicion" on public.incidencias;
drop policy if exists "inc_borrado" on public.incidencias;
create policy "inc_lectura" on public.incidencias for select to authenticated using (true);
create policy "inc_alta"    on public.incidencias for insert to authenticated
  with check (public.mi_rol() in ('ADMIN','USUARIO'));
create policy "inc_edicion" on public.incidencias for update to authenticated
  using (public.mi_rol() in ('ADMIN','USUARIO')) with check (public.mi_rol() in ('ADMIN','USUARIO'));
create policy "inc_borrado" on public.incidencias for delete to authenticated
  using (public.mi_rol() = 'ADMIN');

drop policy if exists "cfg_lectura" on public.config;
drop policy if exists "cfg_alta"    on public.config;
drop policy if exists "cfg_edicion" on public.config;
create policy "cfg_lectura" on public.config for select to authenticated using (true);
create policy "cfg_alta"    on public.config for insert to authenticated with check (public.mi_rol() = 'ADMIN');
create policy "cfg_edicion" on public.config for update to authenticated
  using (public.mi_rol() = 'ADMIN') with check (public.mi_rol() = 'ADMIN');

-- 5) Almacén privado de fotos, adjuntos y planos
insert into storage.buckets (id, name, public) values ('incidencias','incidencias', false)
  on conflict (id) do nothing;

drop policy if exists "st_lectura"  on storage.objects;
drop policy if exists "st_alta"     on storage.objects;
drop policy if exists "st_edicion"  on storage.objects;
drop policy if exists "st_borrado"  on storage.objects;
create policy "st_lectura" on storage.objects for select to authenticated
  using (bucket_id = 'incidencias');
create policy "st_alta"    on storage.objects for insert to authenticated
  with check (bucket_id = 'incidencias' and public.mi_rol() in ('ADMIN','USUARIO'));
create policy "st_edicion" on storage.objects for update to authenticated
  using (bucket_id = 'incidencias' and public.mi_rol() in ('ADMIN','USUARIO'))
  with check (bucket_id = 'incidencias' and public.mi_rol() in ('ADMIN','USUARIO'));
create policy "st_borrado" on storage.objects for delete to authenticated
  using (bucket_id = 'incidencias' and public.mi_rol() = 'ADMIN');

-- Listo. Después: Authentication → Sign In / Providers → desactiva "Allow new users to sign up"
-- y crea tus usuarios en Authentication → Users → Add user.
