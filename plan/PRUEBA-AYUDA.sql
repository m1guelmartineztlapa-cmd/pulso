-- Pulso · prueba de permisos de «Pedir ayuda» (supabase/ayuda.sql)
-- Pegar entero en Supabase › SQL Editor › New query › Run, DESPUÉS de correr supabase/ayuda.sql.
--
-- Qué hace: crea cuentas y alumnos de prueba inventados, se hace pasar por cada tipo de usuario
-- (alumno, otro alumno, profe de otro equipo, miembro del equipo) con set_config y revisa qué
-- puede ver y hacer cada uno. Al final DESHACE TODO: no queda ningún dato de prueba en la base
-- y no toca a Jorge, a Aimeé ni a ningún alumno real.
--
-- Cómo leer el resultado: sale una tabla con una fila por caso.
--   «sí»         → lo que debe poder hacer, lo hace.
--   «no (bien)»  → lo que NO debe poder hacer, no lo hace.
--   Cualquier fila con «MAL» o «error» es un problema: no encender «Apoyo psicológico» y avisar.

create or replace function pg_temp.prueba_ayuda()
returns table (n int, caso text, resultado text)
language plpgsql as
$prueba$
declare
  yo_original text := current_user;
  -- O = profe dueño (ayuda encendida), M = miembro de su equipo, X = profe de otro equipo
  -- A y B = alumnos de O, Y = alumno de X
  O uuid := gen_random_uuid(); M uuid := gen_random_uuid(); X uuid := gen_random_uuid();
  A uuid := gen_random_uuid(); B uuid := gen_random_uuid(); Y uuid := gen_random_uuid();
  cA uuid := gen_random_uuid(); cB uuid := gen_random_uuid(); cY uuid := gen_random_uuid();
  sA uuid; k int; casos text[] := '{}'; res text[] := '{}';
begin
  if to_regclass('public.solicitudes_ayuda') is null then
    raise exception 'Falta correr primero supabase/ayuda.sql';
  end if;

  begin
    -- Datos de prueba (como administrador de la base)
    insert into auth.users (id, email) values
      (O, 'prueba-ayuda-o@pulso.invalid'), (M, 'prueba-ayuda-m@pulso.invalid'), (X, 'prueba-ayuda-x@pulso.invalid'),
      (A, 'prueba-ayuda-a@pulso.invalid'), (B, 'prueba-ayuda-b@pulso.invalid'), (Y, 'prueba-ayuda-y@pulso.invalid');
    insert into entrenadores (id, nombre, ayuda_activa) values (O, 'Prueba dueño', true), (M, 'Prueba miembro', false), (X, 'Prueba otro', true);
    insert into equipo_miembros (user_id, entrenador_id) values (M, O);
    insert into clientes (id, entrenador_id, user_id, nombre) values (cA, O, A, 'Prueba A'), (cB, O, B, 'Prueba B'), (cY, X, Y, 'Prueba Y');

    -- B (alumno de O) y Y (alumno de X) piden ayuda
    perform set_config('request.jwt.claim.sub', B::text, true), set_config('request.jwt.claims', json_build_object('sub', B, 'role', 'authenticated')::text, true), set_config('role', 'authenticated', true);
    insert into solicitudes_ayuda (entrenador_id, cliente_id, mensaje) values (O, cB, 'prueba B');
    perform set_config('request.jwt.claim.sub', Y::text, true), set_config('request.jwt.claims', json_build_object('sub', Y, 'role', 'authenticated')::text, true), set_config('role', 'authenticated', true);
    insert into solicitudes_ayuda (entrenador_id, cliente_id, mensaje) values (X, cY, 'prueba Y');

    -- 1) Alumno A crea su solicitud y la ve
    perform set_config('request.jwt.claim.sub', A::text, true), set_config('request.jwt.claims', json_build_object('sub', A, 'role', 'authenticated')::text, true), set_config('role', 'authenticated', true);
    begin
      insert into solicitudes_ayuda (entrenador_id, cliente_id, mensaje) values (O, cA, 'prueba A') returning id into sA;
      select count(*) into k from solicitudes_ayuda where id = sA;
      casos := casos || text 'El alumno crea su solicitud y la ve'; res := res || case when k = 1 then 'sí' else 'no (MAL)' end;
    exception when others then
      casos := casos || text 'El alumno crea su solicitud y la ve'; res := res || ('no (MAL): ' || sqlerrm);
    end;

    -- 2) Alumno A NO ve las de otros alumnos (ni del mismo profe ni de otro)
    select count(*) into k from solicitudes_ayuda where cliente_id <> cA;
    casos := casos || text 'El alumno ve solicitudes de otros alumnos'; res := res || case when k = 0 then 'no (bien)' else 'sí (MAL): ve ' || k end;

    -- Extra: A no puede marcar la suya como atendida
    begin
      update solicitudes_ayuda set atendida = true, atendida_el = now() where id = sA;
      get diagnostics k = row_count;
      casos := casos || text 'El alumno marca su solicitud como atendida'; res := res || case when k = 0 then 'no (bien)' else 'sí (MAL)' end;
    exception when others then
      casos := casos || text 'El alumno marca su solicitud como atendida'; res := res || text 'no (bien)';
    end;

    -- Extra: A no puede crear una a nombre de B
    begin
      insert into solicitudes_ayuda (entrenador_id, cliente_id, mensaje) values (O, cB, 'suplantando a B');
      casos := casos || text 'El alumno crea una solicitud a nombre de otro alumno'; res := res || text 'sí (MAL)';
    exception when others then
      casos := casos || text 'El alumno crea una solicitud a nombre de otro alumno'; res := res || text 'no (bien)';
    end;

    -- 3) Profe X (otro equipo) no ve ni toca nada de O
    perform set_config('request.jwt.claim.sub', X::text, true), set_config('request.jwt.claims', json_build_object('sub', X, 'role', 'authenticated')::text, true), set_config('role', 'authenticated', true);
    select count(*) into k from solicitudes_ayuda where entrenador_id = O;
    casos := casos || text 'Un profe de otro equipo ve solicitudes de alumnos ajenos'; res := res || case when k = 0 then 'no (bien)' else 'sí (MAL): ve ' || k end;
    update solicitudes_ayuda set atendida = true where entrenador_id = O;
    get diagnostics k = row_count;
    casos := casos || text 'Un profe de otro equipo marca solicitudes ajenas como atendidas'; res := res || case when k = 0 then 'no (bien)' else 'sí (MAL)' end;

    -- El dueño O ve las 2 de sus alumnos (y no la de Y)
    perform set_config('request.jwt.claim.sub', O::text, true), set_config('request.jwt.claims', json_build_object('sub', O, 'role', 'authenticated')::text, true), set_config('role', 'authenticated', true);
    select count(*) into k from solicitudes_ayuda;
    casos := casos || text 'El profe ve las solicitudes de sus alumnos (solo esas)'; res := res || case when k = 2 then 'sí' else 'no (MAL): ve ' || k end;

    -- 4) Miembro M del equipo de O: ve las de O, no las de X, y marca una como atendida
    perform set_config('request.jwt.claim.sub', M::text, true), set_config('request.jwt.claims', json_build_object('sub', M, 'role', 'authenticated')::text, true), set_config('role', 'authenticated', true);
    select count(*) into k from solicitudes_ayuda where entrenador_id = O;
    casos := casos || text 'El miembro del equipo ve las solicitudes'; res := res || case when k = 2 then 'sí' else 'no (MAL): ve ' || k end;
    select count(*) into k from solicitudes_ayuda where entrenador_id <> O;
    casos := casos || text 'El miembro del equipo ve solicitudes de otro equipo'; res := res || case when k = 0 then 'no (bien)' else 'sí (MAL): ve ' || k end;
    begin
      update solicitudes_ayuda set atendida = true, atendida_el = now() where id = sA;
      get diagnostics k = row_count;
      casos := casos || text 'El miembro del equipo marca una como atendida'; res := res || case when k = 1 then 'sí' else 'no (MAL)' end;
    exception when others then
      casos := casos || text 'El miembro del equipo marca una como atendida'; res := res || ('no (MAL): ' || sqlerrm);
    end;
    begin
      update solicitudes_ayuda set mensaje = 'cambiado' where id = sA;
      casos := casos || text 'El profe o el miembro reescribe el mensaje del alumno'; res := res || text 'sí (MAL)';
    exception when others then
      casos := casos || text 'El profe o el miembro reescribe el mensaje del alumno'; res := res || text 'no (bien)';
    end;

    -- 5) Con «Apoyo psicológico» apagado, el alumno no puede pedir ayuda
    perform set_config('role', yo_original, true);
    update entrenadores set ayuda_activa = false where id = O;
    perform set_config('request.jwt.claim.sub', A::text, true), set_config('request.jwt.claims', json_build_object('sub', A, 'role', 'authenticated')::text, true), set_config('role', 'authenticated', true);
    begin
      insert into solicitudes_ayuda (entrenador_id, cliente_id, mensaje) values (O, cA, 'con el interruptor apagado');
      casos := casos || text 'El alumno pide ayuda con «Apoyo psicológico» apagado'; res := res || text 'sí (MAL)';
    exception when others then
      casos := casos || text 'El alumno pide ayuda con «Apoyo psicológico» apagado'; res := res || text 'no (bien)';
    end;

    -- Deshacer todo lo de la prueba
    raise exception 'deshacer_prueba_ayuda';
  exception when others then
    if sqlerrm <> 'deshacer_prueba_ayuda' then
      casos := casos || text 'La prueba se detuvo por un error'; res := res || ('error: ' || sqlerrm);
    end if;
  end;

  return query select i::int, casos[i], res[i] from generate_subscripts(casos, 1) as i order by i;
end
$prueba$;

select * from pg_temp.prueba_ayuda();
