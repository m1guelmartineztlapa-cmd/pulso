-- Pulso · correos automáticos de mensualidades (fase 2)
-- Requiere haber corrido antes supabase/pagos.sql (fase 1).
-- Pegar entero en Supabase › SQL Editor › New query › Run. Se puede repetir sin error:
-- la clave del programa se crea solo la primera vez y después se conserva.
-- OJO: equipo.sql reemplaza recordatorios_del_dia() con el filtro del interruptor «Correos automáticos».
-- Si vuelves a correr este archivo, corre equipo.sql otra vez después, o se ignorará ese interruptor.

begin;

create extension if not exists pgcrypto;

-- 1) Configuración privada ───────────────────────────────────────
-- Aquí vive la clave que usa el programa de Google (Apps Script).
-- RLS activado y SIN políticas: por la API nadie puede leer ni escribir esta tabla
-- (ni visitantes ni usuarios con sesión). Solo las funciones de abajo, que son
-- "security definer" (corren como el dueño de la tabla), pueden consultarla.
create table if not exists config_privada (
  clave text primary key,
  valor text not null
);
alter table config_privada enable row level security;
revoke all on config_privada from anon, authenticated;

insert into config_privada (clave, valor)
values ('recordatorios_token', encode(gen_random_bytes(24), 'hex'))
on conflict (clave) do nothing;

-- 2) Avisos ya enviados (para no repetir) ─────────────────────────
-- tipo 'alumno': ref = id del alumno, clave = fecha de vencimiento (un correo por vencimiento)
-- tipo 'profe' : ref = id del entrenador, clave = fecha de hoy (máximo un correo al día)
-- tipo 'sistema': ref = 0000…, clave = fecha de hoy (el programa corrió ese día)
create table if not exists avisos_enviados (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,
  ref uuid not null,
  clave text not null,
  creado timestamptz not null default now(),
  unique (tipo, ref, clave)
);
alter table avisos_enviados enable row level security;
revoke all on avisos_enviados from anon, authenticated;
grant select, delete on avisos_enviados to authenticated;   -- solo el admin pasa la regla de abajo
drop policy if exists p_admin_todo on avisos_enviados;
create policy p_admin_todo on avisos_enviados for all to authenticated using (es_admin()) with check (es_admin());

-- 3) Lista de correos del día ─────────────────────────────────────
-- Devuelve { hoy, alumnos: [...], profes: [...] } solo si la clave coincide.
-- Con una clave equivocada (o vacía) lanza un error y no entrega ningún dato.
create or replace function recordatorios_del_dia(p_token text) returns json
language plpgsql stable security definer set search_path = public as
$$
declare
  hoy date := (now() at time zone 'America/Mexico_City')::date;
  r json;
begin
  if p_token is null or not exists (select 1 from config_privada where clave = 'recordatorios_token' and valor = p_token) then
    raise exception 'Clave no válida' using errcode = '28000';
  end if;

  select json_build_object(
    'hoy', hoy,
    -- Alumnos: faltan de 0 a 5 días, activos, con fecha, sin aviso de «Ya pagué», con correo y sin correo ya mandado para ese vencimiento
    'alumnos', coalesce((
      select json_agg(a order by a.cobro_proximo, a.nombre) from (
        select c.id as cliente_id,
               c.nombre,
               coalesce(nullif(trim(u.email), ''), nullif(trim(c.email), '')) as email,
               c.cobro_proximo,
               c.cobro_monto,
               e.marca,
               e.nombre as profe,
               e.datos_pago,
               ue.email as profe_email
          from clientes c
          join entrenadores e on e.id = c.entrenador_id
          left join auth.users u  on u.id = c.user_id
          left join auth.users ue on ue.id = e.id
         where c.activo
           and c.cobro_inicio is not null
           and c.cobro_proximo is not null
           and c.pago_avisado is null
           and c.cobro_proximo between hoy and hoy + 5
           and coalesce(nullif(trim(u.email), ''), nullif(trim(c.email), '')) is not null
           and not exists (select 1 from avisos_enviados v
                            where v.tipo = 'alumno' and v.ref = c.id and v.clave = c.cobro_proximo::text)
      ) a), '[]'::json),
    -- Profes: los que tienen alumnos vencidos o por confirmar y no recibieron correo hoy
    'profes', coalesce((
      select json_agg(p order by p.nombre) from (
        select e.id as entrenador_id,
               e.nombre,
               e.marca,
               ue.email,
               e.datos_pago,
               json_agg(json_build_object(
                 'cliente_id', c.id,
                 'nombre', c.nombre,
                 'telefono', c.telefono,
                 'cobro_proximo', c.cobro_proximo,
                 'cobro_monto', c.cobro_monto,
                 'estado', case when c.pago_avisado is not null then 'por_confirmar' else 'vencido' end
               ) order by (c.pago_avisado is null), c.cobro_proximo, c.nombre) as alumnos
          from entrenadores e
          join auth.users ue on ue.id = e.id
          join clientes c on c.entrenador_id = e.id
         where c.activo
           and c.cobro_inicio is not null
           and c.cobro_proximo is not null
           and (c.pago_avisado is not null or c.cobro_proximo < hoy)
           and nullif(trim(ue.email), '') is not null
           and not exists (select 1 from avisos_enviados v
                            where v.tipo = 'profe' and v.ref = e.id and v.clave = hoy::text)
         group by e.id, e.nombre, e.marca, ue.email, e.datos_pago
      ) p), '[]'::json)
  ) into r;
  return r;
end
$$;

-- 4) Registrar un aviso enviado ───────────────────────────────────
create or replace function marcar_aviso(p_token text, p_tipo text, p_ref uuid, p_clave text) returns void
language plpgsql security definer set search_path = public as
$$
begin
  if p_token is null or not exists (select 1 from config_privada where clave = 'recordatorios_token' and valor = p_token) then
    raise exception 'Clave no válida' using errcode = '28000';
  end if;
  if p_tipo not in ('alumno', 'profe', 'sistema') or p_ref is null or coalesce(p_clave, '') = '' then
    raise exception 'Datos no válidos';
  end if;
  insert into avisos_enviados (tipo, ref, clave) values (p_tipo, p_ref, p_clave)
  on conflict (tipo, ref, clave) do nothing;
end
$$;

-- 5) ¿Los correos automáticos están funcionando? (para la pantalla Cobros)
-- Solo dice sí/no: el programa corrió en los últimos 3 días. No entrega ningún otro dato.
create or replace function correos_activos() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from avisos_enviados where tipo = 'sistema' and creado > now() - interval '3 days') $$;

revoke execute on function recordatorios_del_dia(text) from public;
revoke execute on function marcar_aviso(text, text, uuid, text) from public;
revoke execute on function correos_activos() from public;
grant execute on function recordatorios_del_dia(text) to anon;
grant execute on function marcar_aviso(text, text, uuid, text) to anon;
grant execute on function correos_activos() to authenticated;

commit;

-- 6) Para copiar la clave del programa: borra los dos guiones del inicio de la línea de abajo,
--    selecciona solo esa línea y pulsa Run. Copia lo que sale en la columna "valor".
-- select valor from config_privada where clave = 'recordatorios_token';
