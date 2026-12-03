-- Pulso · Ajustes compartidos con el equipo + secciones visibles (Rutinas y Nutrición)
-- Requiere haber corrido antes: esquema.sql, admin.sql y equipo.sql.
-- Pegar entero en Supabase › SQL Editor › New query › Run. Se puede repetir sin error.
-- Va dentro de una transacción: si algo falla, no se aplica nada.
--
-- Qué hace:
--   1) Columna entrenadores.secciones (jsonb). {} = todo encendido. {"rutinas": false} oculta
--      «Rutinas y entrenos»; {"nutricion": false} oculta «Nutrición». Ocultar no borra datos.
--   2) Regla p_equipo_ent_editar: el miembro del equipo puede CAMBIAR la fila de su dueño
--      (marca, logo, color, datos de pago, correos automáticos, apoyo psicológico y secciones).
--      Se AGREGA; no se cambia ninguna regla existente.
--   3) Candado: nadie más que el dueño (o el admin) puede cambiar el id ni el código del enlace
--      de invitación (codigo_equipo). Invitar, quitar y cambiar el enlace siguen siendo solo del dueño.
--   · Ojo: volver a correr esquema.sql borra las reglas p_*; después hay que volver a correr
--     equipo.sql y este archivo.

begin;

-- 0) Revisar que ya se corrieron los SQL anteriores ────────────────
do $$
begin
  if to_regclass('public.entrenadores') is null then
    raise exception 'Falta correr primero supabase/esquema.sql';
  end if;
  if to_regprocedure('public.es_admin()') is null then
    raise exception 'Falta correr primero supabase/admin.sql';
  end if;
  if to_regprocedure('public.mi_equipo_id()') is null or to_regclass('public.equipo_miembros') is null then
    raise exception 'Falta correr primero supabase/equipo.sql (equipo de profes)';
  end if;
end $$;

-- 1) Secciones visibles ───────────────────────────────────────────
alter table entrenadores add column if not exists secciones jsonb not null default '{}'::jsonb;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'entrenadores_secciones_objeto') then
    alter table entrenadores add constraint entrenadores_secciones_objeto check (jsonb_typeof(secciones) = 'object');
  end if;
end $$;

-- 2) El miembro puede editar la fila de su dueño ──────────────────
drop policy if exists p_equipo_ent_editar on entrenadores;
create policy p_equipo_ent_editar on entrenadores for update to authenticated
  using (id = mi_equipo_id()) with check (id = mi_equipo_id());

-- 3) Candado: id y codigo_equipo solo los cambia el dueño (o el admin) ─
-- Con auth.uid() vacío (SQL Editor) no se revisa: ahí solo entra Miguel.
create or replace function entrenadores_candado() returns trigger
language plpgsql security definer set search_path = public as
$$
begin
  if auth.uid() is not null and auth.uid() <> old.id and not es_admin() then
    if new.id is distinct from old.id then
      raise exception 'Solo el dueño de la cuenta puede cambiar esto';
    end if;
    if new.codigo_equipo is distinct from old.codigo_equipo then
      raise exception 'Solo el dueño de la cuenta puede cambiar el enlace de invitación';
    end if;
  end if;
  return new;
end
$$;
revoke execute on function entrenadores_candado() from public, anon, authenticated;

drop trigger if exists entrenadores_candado on entrenadores;
create trigger entrenadores_candado before update on entrenadores
  for each row execute function entrenadores_candado();

commit;
