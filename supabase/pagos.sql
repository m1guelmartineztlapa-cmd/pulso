-- Pulso · cobro de mensualidades (fase 1: todo dentro de la app, sin correos)
-- Pegar entero en Supabase › SQL Editor › New query › Run. Se puede repetir sin error.
-- Va dentro de una transacción: si algo falla, no se aplica nada (la función mi_cliente()
-- nunca se queda borrada a medias y los alumnos siguen entrando).

begin;

-- 1) Columnas nuevas ─────────────────────────────────────────────
-- Alumno: cuándo empezó a pagar, cuánto, cuándo le toca el siguiente pago y si avisó que ya pagó.
alter table clientes add column if not exists cobro_inicio  date;
alter table clientes add column if not exists cobro_monto   numeric;
alter table clientes add column if not exists cobro_proximo date;
alter table clientes add column if not exists pago_avisado  timestamptz;
-- (ya existía desde fotos-y-videos.sql; se repite por si acaso, no cambia nada si ya está)
alter table clientes add column if not exists foto_path text;

-- Entrenador: sus datos para que le paguen (texto libre: cuenta, CLABE, efectivo…)
alter table entrenadores add column if not exists datos_pago text;

-- 2) Historial de pagos ──────────────────────────────────────────
create table if not exists pagos (
  id uuid primary key default gen_random_uuid(),
  entrenador_id uuid not null default auth.uid() references entrenadores on delete cascade,
  cliente_id uuid not null references clientes on delete cascade,
  periodo date not null,            -- la fecha de vencimiento que cubre este pago
  monto numeric,                    -- opcional, en pesos
  pagado_el date not null default current_date,
  creado timestamptz not null default now()
);
create index if not exists pagos_cli on pagos(cliente_id, periodo desc);
create index if not exists pagos_ent on pagos(entrenador_id, pagado_el desc);

grant select, insert, update, delete on pagos to authenticated;
alter table pagos enable row level security;

-- Reglas: el entrenador es dueño de los pagos de SUS alumnos; el alumno solo lee los suyos;
-- el administrador puede todo (igual que en admin-v7.sql).
drop policy if exists p_pag_ent on pagos;
drop policy if exists p_pag_cli on pagos;
drop policy if exists p_admin_todo on pagos;
create policy p_pag_ent on pagos for all
  using (entrenador_id = auth.uid())
  with check (entrenador_id = auth.uid()
              and exists (select 1 from clientes c where c.id = cliente_id and c.entrenador_id = auth.uid()));
-- mi_cliente_id() = id del alumno cuyo clientes.user_id = auth.uid() (función segura de esquema.sql)
create policy p_pag_cli on pagos for select using (cliente_id = mi_cliente_id());
create policy p_admin_todo on pagos for all to authenticated using (es_admin()) with check (es_admin());

-- 3) Ficha del alumno: se agregan los datos de su mensualidad ────
-- Hay que borrarla y crearla de nuevo porque cambian las columnas que devuelve.
-- Conserva TODO lo que ya devolvía (id, entrenador_id, user_id, nombre, objetivo, activo, foto_path).
drop function if exists mi_cliente();
create function mi_cliente()
returns table (id uuid, entrenador_id uuid, user_id uuid, nombre text, objetivo text, activo boolean, foto_path text,
               cobro_proximo date, cobro_monto numeric, pago_avisado timestamptz)
language sql stable security definer set search_path = public as
$$ select c.id, c.entrenador_id, c.user_id, c.nombre, c.objetivo, c.activo, c.foto_path,
          c.cobro_proximo, c.cobro_monto, c.pago_avisado
   from clientes c where c.user_id = auth.uid() limit 1 $$;
grant execute on function mi_cliente() to authenticated;

-- 4) «Ya pagué»: el alumno solo puede marcar su propia fila (y solo si tiene cobro) ─
create or replace function avisar_pago() returns void
language sql security definer set search_path = public as
$$ update clientes set pago_avisado = now()
    where user_id = auth.uid() and cobro_proximo is not null $$;
revoke execute on function avisar_pago() from public, anon;
grant execute on function avisar_pago() to authenticated;

commit;
