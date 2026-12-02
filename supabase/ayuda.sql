-- Pulso · «Pedir ayuda» (apoyo psicológico: primera sesión con psicólogo gratis)
-- Requiere haber corrido antes: esquema.sql y equipo.sql.
-- Pegar entero en Supabase › SQL Editor › New query › Run. Se puede repetir sin error.
-- Va dentro de una transacción: si algo falla, no se aplica nada.
--
-- Quién ve qué (son datos de salud, por eso es estricto):
--   · El alumno CREA solicitudes solo para sí mismo y solo si su profe tiene «Apoyo psicológico» encendido.
--     Solo LEE las suyas. No puede cambiarlas ni borrarlas.
--   · El profe y los miembros de su equipo LEEN las de sus alumnos y solo pueden marcarlas como atendidas.
--   · A propósito NO hay regla de administrador (p_admin_todo) en esta tabla: menos gente con acceso.
--   · Nadie sin sesión (anon) puede tocarla.

begin;

-- 0) Revisar que ya se corrieron los SQL anteriores ────────────────
do $$
begin
  if to_regclass('public.entrenadores') is null or to_regclass('public.clientes') is null
     or to_regprocedure('public.mi_cliente_id()') is null or to_regprocedure('public.mi_entrenador_de_cliente()') is null then
    raise exception 'Falta correr primero supabase/esquema.sql';
  end if;
  if to_regprocedure('public.es_mi_equipo(uuid)') is null then
    raise exception 'Falta correr primero supabase/equipo.sql (equipo de profes)';
  end if;
end $$;

-- 1) Interruptor por profe: apagado por defecto (para los profes actuales no cambia nada) ─
alter table entrenadores add column if not exists ayuda_activa boolean not null default false;

-- 2) Solicitudes ──────────────────────────────────────────────────
create table if not exists solicitudes_ayuda (
  id uuid primary key default gen_random_uuid(),
  entrenador_id uuid not null references entrenadores on delete cascade,
  cliente_id uuid not null references clientes on delete cascade,
  mensaje text check (mensaje is null or char_length(mensaje) <= 1000),
  creado timestamptz not null default now(),
  atendida boolean not null default false,
  atendida_el timestamptz
);
create index if not exists solicitudes_ayuda_ent on solicitudes_ayuda(entrenador_id, atendida, creado desc);
create index if not exists solicitudes_ayuda_cli on solicitudes_ayuda(cliente_id, creado desc);

alter table solicitudes_ayuda enable row level security;

-- Permisos por columna: al crear solo se llenan profe, alumno y mensaje (la fecha y «atendida» las pone
-- la base); al editar solo se puede cambiar «atendida» y su fecha. El mensaje nunca se puede reescribir.
revoke all on solicitudes_ayuda from public, anon, authenticated;
grant select on solicitudes_ayuda to authenticated;
grant insert (entrenador_id, cliente_id, mensaje) on solicitudes_ayuda to authenticated;
grant update (atendida, atendida_el) on solicitudes_ayuda to authenticated;

-- 3) Reglas ───────────────────────────────────────────────────────
drop policy if exists p_ayuda_cli_ver on solicitudes_ayuda;
drop policy if exists p_ayuda_cli_crear on solicitudes_ayuda;
drop policy if exists p_ayuda_ent_ver on solicitudes_ayuda;
drop policy if exists p_ayuda_ent_atender on solicitudes_ayuda;
drop policy if exists p_admin_todo on solicitudes_ayuda;   -- por si alguien la agregó a mano: aquí no va

-- Alumno: solo las suyas.
create policy p_ayuda_cli_ver on solicitudes_ayuda for select to authenticated
  using (cliente_id = mi_cliente_id());

-- Alumno: crea solo a su nombre, para su propio profe y solo si ese profe encendió «Apoyo psicológico».
create policy p_ayuda_cli_crear on solicitudes_ayuda for insert to authenticated
  with check (cliente_id = mi_cliente_id()
              and entrenador_id = mi_entrenador_de_cliente()
              and exists (select 1 from entrenadores e where e.id = solicitudes_ayuda.entrenador_id and e.ayuda_activa));

-- Profe y su equipo: leen las de sus alumnos.
create policy p_ayuda_ent_ver on solicitudes_ayuda for select to authenticated
  using (es_mi_equipo(entrenador_id));

-- Profe y su equipo: marcan como atendida (solo esas dos columnas, por los permisos de arriba).
create policy p_ayuda_ent_atender on solicitudes_ayuda for update to authenticated
  using (es_mi_equipo(entrenador_id))
  with check (es_mi_equipo(entrenador_id));

commit;
