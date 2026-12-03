-- Pulso · el admin ve las cuentas de un equipo como las ve el miembro (2026-12-01)
-- Cuando el admin entra a la cuenta de alguien que es miembro de un equipo, la app le abre
-- los datos del dueño del equipo (lo mismo que ve el miembro al entrar con su sesión).
-- Requiere haber corrido antes: admin.sql (es_admin) y equipo.sql.
-- Pegar entero en Supabase › SQL Editor › New query › Run. Se puede repetir sin error.

begin;

do $$
begin
  if to_regprocedure('public.es_admin()') is null then
    raise exception 'Falta correr primero supabase/admin.sql';
  end if;
  if to_regclass('public.equipo_miembros') is null then
    raise exception 'Falta correr primero supabase/equipo.sql';
  end if;
end $$;

-- Id del dueño del equipo al que pertenece p_user. Solo responde al admin; a cualquier otro le da null.
create or replace function admin_equipo_de(p_user uuid) returns uuid
language sql stable security definer set search_path = public as
$$ select m.entrenador_id from equipo_miembros m where es_admin() and m.user_id = p_user $$;

revoke execute on function admin_equipo_de(uuid) from public, anon;
grant execute on function admin_equipo_de(uuid) to authenticated;

-- Lo mismo que mi_equipo() le da a un dueño, pero de la cuenta p_ent, para que el admin vea
-- la sección «Equipo» de Ajustes igual que el profe. Solo responde al admin.
create or replace function admin_mi_equipo(p_ent uuid) returns json
language plpgsql security definer set search_path = public as
$$
declare v_codigo text; r json;
begin
  if p_ent is null or not es_admin() or not exists (select 1 from entrenadores where id = p_ent) then return null; end if;
  select codigo_equipo into v_codigo from entrenadores where id = p_ent;
  if v_codigo is null then
    v_codigo := encode(gen_random_bytes(6), 'hex');
    update entrenadores set codigo_equipo = v_codigo where id = p_ent;
  end if;
  select json_build_object('rol', 'dueno', 'codigo', v_codigo, 'miembros', coalesce((
      select json_agg(json_build_object('user_id', m.user_id, 'nombre', coalesce(e.nombre, ''), 'email', coalesce(u.email, '')) order by m.creado)
        from equipo_miembros m
        left join entrenadores e on e.id = m.user_id
        left join auth.users u on u.id = m.user_id
       where m.entrenador_id = p_ent), '[]'::json))
    into r;
  return r;
end
$$;

revoke execute on function admin_mi_equipo(uuid) from public, anon;
grant execute on function admin_mi_equipo(uuid) to authenticated;

commit;
