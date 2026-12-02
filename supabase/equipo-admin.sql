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

commit;
