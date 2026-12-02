-- Pulso · Equipo (dos o más profes con los mismos alumnos) + interruptor de correos automáticos
-- Requiere haber corrido antes: esquema.sql, pagos.sql y recordatorios.sql.
-- Pegar entero en Supabase › SQL Editor › New query › Run. Se puede repetir sin error.
-- Va dentro de una transacción: si algo falla, no se aplica nada.
--
-- Cómo funciona:
--   · Los datos siguen guardados bajo el entrenador_id del DUEÑO. No se mueve nada.
--   · equipo_miembros dice qué otras cuentas (miembros) trabajan con los datos de ese dueño.
--   · Se AGREGAN reglas p_equipo_* (no se cambia ninguna regla existente) para que el miembro
--     lea y escriba lo mismo que el dueño, salvo la fila del dueño en «entrenadores»
--     (marca, logo, datos de pago, correos_auto, codigo_equipo), que solo puede leer.
--   · Ojo: volver a correr esquema.sql borra las reglas p_*; después hay que volver a correr este archivo.

begin;

-- 0) Revisar que ya se corrieron los SQL anteriores ────────────────
do $$
begin
  if to_regclass('public.entrenadores') is null or to_regclass('public.clientes') is null then
    raise exception 'Falta correr primero supabase/esquema.sql';
  end if;
  if to_regclass('public.pagos') is null then
    raise exception 'Falta correr primero supabase/pagos.sql (cobro de mensualidades)';
  end if;
  if to_regprocedure('public.recordatorios_del_dia(text)') is null or to_regclass('public.avisos_enviados') is null then
    raise exception 'Falta correr primero supabase/recordatorios.sql (correos automáticos)';
  end if;
end $$;

create extension if not exists pgcrypto;

-- 1) Columnas nuevas en entrenadores ──────────────────────────────
-- correos_auto: encendido por defecto → para los profes actuales no cambia nada.
alter table entrenadores add column if not exists correos_auto boolean not null default true;
-- codigo_equipo: el código del enlace de invitación. Vacío hasta que el dueño abre Ajustes › Equipo.
alter table entrenadores add column if not exists codigo_equipo text;
create unique index if not exists entrenadores_codigo_equipo on entrenadores(codigo_equipo) where codigo_equipo is not null;

-- 2) Miembros del equipo ──────────────────────────────────────────
-- user_id es la llave: cada cuenta puede estar en un solo equipo.
create table if not exists equipo_miembros (
  user_id uuid primary key references auth.users on delete cascade,
  entrenador_id uuid not null references entrenadores on delete cascade,
  creado timestamptz not null default now(),
  check (user_id <> entrenador_id)
);
create index if not exists equipo_miembros_ent on equipo_miembros(entrenador_id);
-- Nadie la lee ni la escribe por la API: solo las funciones de abajo (security definer).
alter table equipo_miembros enable row level security;
revoke all on equipo_miembros from anon, authenticated;

-- 3) Funciones de ayuda para las reglas ───────────────────────────
-- Id del dueño del equipo al que pertenece quien llama (null si no es miembro de ninguno).
create or replace function mi_equipo_id() returns uuid
language sql stable security definer set search_path = public as
$$ select entrenador_id from equipo_miembros where user_id = auth.uid() $$;

-- ¿Quien llama puede trabajar con los datos de este entrenador? (es él mismo o es miembro de su equipo)
create or replace function es_mi_equipo(eid uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select auth.uid() is not null and eid is not null
          and (eid = auth.uid()
               or exists (select 1 from equipo_miembros m where m.user_id = auth.uid() and m.entrenador_id = eid)) $$;

revoke execute on function mi_equipo_id() from public, anon;
revoke execute on function es_mi_equipo(uuid) from public, anon;
grant execute on function mi_equipo_id() to authenticated;
grant execute on function es_mi_equipo(uuid) to authenticated;

-- 4) Reglas de las tablas (se AGREGAN; las de antes no se tocan) ──
-- entrenadores: el miembro solo LEE la fila de su dueño (no puede cambiarla ni borrarla).
drop policy if exists p_equipo_ent_ver on entrenadores;
create policy p_equipo_ent_ver on entrenadores for select to authenticated using (id = mi_equipo_id());

-- Todas las tablas con entrenador_id: el miembro puede lo mismo que el dueño.
-- Las de alimentación son opcionales: solo se tocan si existen.
do $$
declare t text;
begin
  foreach t in array array['clientes','ejercicios','rutinas','asignaciones','sesiones','medidas','planes_alim','asig_alim','registro_alim'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists p_equipo_todo on %I', t);
      execute format('create policy p_equipo_todo on %I for all to authenticated using (es_mi_equipo(entrenador_id)) with check (es_mi_equipo(entrenador_id))', t);
    end if;
  end loop;
end $$;

-- pagos: igual que p_pag_ent, el pago debe ser de un alumno de ese mismo entrenador.
drop policy if exists p_equipo_todo on pagos;
create policy p_equipo_todo on pagos for all to authenticated
  using (es_mi_equipo(entrenador_id))
  with check (es_mi_equipo(entrenador_id)
              and exists (select 1 from clientes c where c.id = pagos.cliente_id and c.entrenador_id = pagos.entrenador_id));

-- 5) Archivos: logos (fotos de ejercicios y platillos), fotos de progreso y videos ─
-- Rutas que empiezan con <entrenador_id del dueño>/
drop policy if exists p_equipo_logos_subir on storage.objects;
drop policy if exists p_equipo_fotos_ver on storage.objects;
drop policy if exists p_equipo_fotos_subir on storage.objects;
drop policy if exists p_equipo_fotos_borrar on storage.objects;
drop policy if exists p_equipo_videos_subir on storage.objects;
drop policy if exists p_equipo_videos_borrar on storage.objects;
create policy p_equipo_logos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and (storage.foldername(name))[1] = mi_equipo_id()::text);
create policy p_equipo_fotos_ver on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = mi_equipo_id()::text);
create policy p_equipo_fotos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = mi_equipo_id()::text);
create policy p_equipo_fotos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = mi_equipo_id()::text);
create policy p_equipo_videos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and (storage.foldername(name))[1] = mi_equipo_id()::text);
create policy p_equipo_videos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and (storage.foldername(name))[1] = mi_equipo_id()::text);

-- 6) Funciones para la app (todas security definer, con permisos revisados) ─
-- Datos del equipo de quien llama:
--   miembro → { rol: 'miembro', entrenador_id, nombre, marca }   (sin correos)
--   dueño   → { rol: 'dueno', codigo, miembros: [{ user_id, nombre, email }] }
--   otro    → null
-- Si el dueño aún no tiene código, se le crea aquí.
create or replace function mi_equipo() returns json
language plpgsql security definer set search_path = public as
$$
declare
  yo uuid := auth.uid();
  v_dueno uuid;
  v_codigo text;
  r json;
begin
  if yo is null then return null; end if;
  select entrenador_id into v_dueno from equipo_miembros where user_id = yo;
  if v_dueno is not null then
    select json_build_object('rol', 'miembro', 'entrenador_id', e.id, 'nombre', e.nombre, 'marca', e.marca)
      into r from entrenadores e where e.id = v_dueno;
    return r;
  end if;
  if not exists (select 1 from entrenadores where id = yo) then return null; end if;
  select codigo_equipo into v_codigo from entrenadores where id = yo;
  if v_codigo is null then
    v_codigo := encode(gen_random_bytes(6), 'hex');
    update entrenadores set codigo_equipo = v_codigo where id = yo;
  end if;
  select json_build_object('rol', 'dueno', 'codigo', v_codigo, 'miembros', coalesce((
      select json_agg(json_build_object('user_id', m.user_id, 'nombre', coalesce(e.nombre, ''), 'email', coalesce(u.email, '')) order by m.creado)
        from equipo_miembros m
        left join entrenadores e on e.id = m.user_id
        left join auth.users u on u.id = m.user_id
       where m.entrenador_id = yo), '[]'::json))
    into r;
  return r;
end
$$;

-- Para la pantalla de invitación: nombre y marca del dueño de un código (sin correos).
create or replace function equipo_por_codigo(p_codigo text)
returns table (nombre text, marca text, logo_url text, color text)
language sql stable security definer set search_path = public as
$$ select e.nombre, e.marca, e.logo_url, e.color
     from entrenadores e
    where p_codigo is not null and length(p_codigo) >= 8 and e.codigo_equipo = p_codigo
      and not exists (select 1 from equipo_miembros m where m.user_id = e.id) $$;

-- Unirse a un equipo con el código del enlace.
create or replace function unirme_al_equipo(p_codigo text) returns json
language plpgsql security definer set search_path = public as
$$
declare
  yo uuid := auth.uid();
  v_dueno uuid;
  v_actual uuid;
begin
  if yo is null then raise exception 'Inicia sesión para unirte al equipo'; end if;
  select id into v_dueno from entrenadores
   where p_codigo is not null and length(p_codigo) >= 8 and codigo_equipo = p_codigo;
  if v_dueno is null or exists (select 1 from equipo_miembros where user_id = v_dueno) then
    raise exception 'Este enlace ya no sirve. Pide uno nuevo a quien te invitó.';
  end if;
  if v_dueno = yo then raise exception 'Este es el enlace de tu propio equipo. Mándaselo al otro profe.'; end if;
  select entrenador_id into v_actual from equipo_miembros where user_id = yo;
  if v_actual = v_dueno then return mi_equipo(); end if;   -- ya estaba en este equipo
  if v_actual is not null then raise exception 'Ya eres parte de otro equipo. Sal de ese equipo primero (Ajustes › Equipo).'; end if;
  if exists (select 1 from clientes where user_id = yo) then
    raise exception 'Esta cuenta es de alumno. Para unirte al equipo usa una cuenta de entrenador.';
  end if;
  if exists (select 1 from clientes where entrenador_id = yo) then
    raise exception 'Tu cuenta ya tiene alumnos propios y no se puede unir a otro equipo. Usa una cuenta sin alumnos.';
  end if;
  if exists (select 1 from equipo_miembros where entrenador_id = yo) then
    raise exception 'Tu cuenta ya tiene otros profes en su equipo, así que no se puede unir a otro.';
  end if;
  -- Si la cuenta aún no tiene su fila de entrenador, se crea (sirve si un día sale del equipo).
  insert into entrenadores (id, nombre) values (yo, '') on conflict (id) do nothing;
  insert into equipo_miembros (user_id, entrenador_id) values (yo, v_dueno) on conflict (user_id) do nothing;
  return mi_equipo();
end
$$;

-- El miembro sale del equipo (vuelve a su cuenta propia).
create or replace function salir_del_equipo() returns void
language sql security definer set search_path = public as
$$ delete from equipo_miembros where user_id = auth.uid() $$;

-- El dueño quita a un miembro (solo de SU equipo).
create or replace function quitar_del_equipo(p_user uuid) returns void
language sql security definer set search_path = public as
$$ delete from equipo_miembros where entrenador_id = auth.uid() and user_id = p_user $$;

-- El dueño cambia el código: el enlace anterior deja de servir.
create or replace function nuevo_codigo_equipo() returns text
language plpgsql security definer set search_path = public as
$$
declare v text;
begin
  if auth.uid() is null or not exists (select 1 from entrenadores where id = auth.uid())
     or exists (select 1 from equipo_miembros where user_id = auth.uid()) then
    raise exception 'Solo el dueño de la cuenta puede cambiar el enlace';
  end if;
  v := encode(gen_random_bytes(6), 'hex');
  update entrenadores set codigo_equipo = v where id = auth.uid();
  return v;
end
$$;

revoke execute on function mi_equipo() from public, anon;
revoke execute on function equipo_por_codigo(text) from public;
revoke execute on function unirme_al_equipo(text) from public, anon;
revoke execute on function salir_del_equipo() from public, anon;
revoke execute on function quitar_del_equipo(uuid) from public, anon;
revoke execute on function nuevo_codigo_equipo() from public, anon;
grant execute on function mi_equipo() to authenticated;
grant execute on function equipo_por_codigo(text) to anon, authenticated;
grant execute on function unirme_al_equipo(text) to authenticated;
grant execute on function salir_del_equipo() to authenticated;
grant execute on function quitar_del_equipo(uuid) to authenticated;
grant execute on function nuevo_codigo_equipo() to authenticated;

-- 7) Correos del día: igual que en recordatorios.sql + filtro «correos_auto» ─
-- Misma firma y misma forma de salida: el programa de Google ya instalado sigue funcionando
-- sin volver a pegarlo. Con correos_auto = false, ni ese profe ni sus alumnos reciben correos.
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
         where e.correos_auto
           and c.activo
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
         where e.correos_auto
           and c.activo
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
revoke execute on function recordatorios_del_dia(text) from public;
grant execute on function recordatorios_del_dia(text) to anon;

commit;
