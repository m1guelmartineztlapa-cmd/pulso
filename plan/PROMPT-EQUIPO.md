# Equipo + interruptor de correos — Ejecución

## Objetivo
1. **Equipo:** que dos o más profes manejen los mismos alumnos, cada uno con su propia cuenta. El caso real es el profe de judo y su novia, que llevan el lugar juntos.
2. **Interruptor de correos automáticos:** el dueño de la cuenta puede apagarlos, porque este profe manda los recordatorios por WhatsApp. El sistema de correos se queda en el código.

## Contexto
- **Plan aprobado:** `C:\Users\m1gue\claude\proyectos\pulso\plan\PLAN-EQUIPO.md`. Si algo de este prompt choca con el plan, manda el plan.
- **Proyecto:** `C:\Users\m1gue\claude\proyectos\pulso`. Lee primero `CLAUDE.md`: arquitectura, cómo probar, cómo publicar y reglas de SQL.
- **Cómo se guardan hoy los datos:** `entrenadores.id = auth.uid()`. Todas las tablas usan `entrenador_id` y sus políticas comparan `entrenador_id = auth.uid()` (`supabase/esquema.sql`, `alimentacion.sql`, `pagos.sql`, `fotos-y-videos.sql`, `ia.sql`). El admin ya puede trabajar «como» otro profe: tiene una política aditiva `p_admin_todo` en cada tabla (`supabase/admin-v7.sql`, que lo hace en un bucle) y en la app usa `window.__suplanta` (en `docs/js/app.js` › `detectarRol`, y en `docs/js/db.js:55`, que pone el `entrenador_id` al insertar). El profe del equipo debe trabajar **igual que ese mecanismo**.
- **Correos:** `supabase/recordatorios.sql` (`recordatorios_del_dia()` devuelve `alumnos` y `profes`), `apps-script/` y `pruebas/correos.test.js`. La línea «Pulso le manda un correo…» está en `docs/js/entrenador.js` › `V.cobros` (`#lineaCorreos`, que usa `correos_activos`).
- **Decisiones cerradas:**
  - Tabla `equipo_miembros (entrenador_id → entrenadores, user_id → auth.users, creado)`, con un **único** equipo por `user_id`. Columna `entrenadores.codigo_equipo` (texto aleatorio que el dueño puede cambiar para anular el enlace viejo).
  - Función `security definer` `es_mi_equipo(eid uuid)`: verdadera si `eid = auth.uid()` o si el usuario es miembro de `eid`.
  - Políticas **aditivas** `p_equipo_*` en cada tabla con `entrenador_id` y en storage (rutas `logos/`, `fotos/` y `videos/` que empiezan con `<entrenador_id>/`). **No modifiques ninguna política existente.**
  - El miembro **no** puede: cambiar la fila `entrenadores` del dueño (marca, logo, datos de pago, `correos_auto`, `codigo_equipo`), invitar ni quitar miembros. Puede leer la fila del dueño y salir del equipo. Todo lo demás, igual que el dueño (alumnos, ejercicios, rutinas, asignaciones, sesiones, medidas, dietas, pagos, fotos).
  - RPC (todas `security definer`, con permisos revisados): `unirme_al_equipo(p_codigo)` (rechaza si la cuenta que se une tiene alumnos propios, si ya está en un equipo o si es el dueño mismo), `salir_del_equipo()`, `quitar_del_equipo(p_user)` (solo el dueño), `mi_equipo()` (el dueño ve nombre y correo de sus miembros; el miembro ve el nombre o la marca del dueño), `nuevo_codigo_equipo()` (solo el dueño).
  - Interruptor: `entrenadores.correos_auto boolean not null default true`. `recordatorios_del_dia()` excluye alumnos **y** profes con `correos_auto = false`. Para cambiar esa función usa `create or replace` con **la misma firma y la misma forma de salida**, para que el Apps Script ya instalado siga funcionando sin volver a pegarlo.
  - En la app: si el usuario es miembro de un equipo, `detectarRol` lo abre como `entrenador` con `APP.ent` = entrenador del dueño, `APP.equipo = { rol: "miembro", ... }` y el `entrenador_id` del dueño al insertar. Esto va **antes** de usar su propia fila de entrenador, que puede existir vacía. Revisa que la lista de tablas de `db.js:55` cubra todo lo que el profe inserta.
  - Invitación: Ajustes › «Equipo» (sección nueva) › «Invitar a otro profe» abre WhatsApp con un enlace `…/pulso/?equipo=<codigo>`. Al abrirlo, si no tiene sesión, entra o crea cuenta de entrenador y después se une; si ya tiene sesión, se le pide confirmar «¿Unirte al equipo de X?». Imita el flujo de invitación de alumnos (`LLAVE_INV` en `app.js`).
  - Ajustes › Cobros: interruptor «Correos automáticos» con una línea de ayuda («Recordatorio al alumno 5 días antes y aviso diario de vencidos. Apágalo si prefieres mandarlos tú por WhatsApp.»). Solo lo ve el dueño.
  - Si falta el SQL nuevo (las consultas de equipo o `correos_auto` fallan), se oculta Equipo y el interruptor sin errores. Sigue el patrón de `DB.cobrosListos()`.
  - Modo demo: el motor demo (`db.js`) debe permitir probar el flujo. Agrega en la semilla un segundo profe de demo y una forma de entrar como él (por ejemplo un botón «Entrar como segundo profe» junto a los de demo, o `?demo&equipo`). Decide tú la forma más simple y anótala.
- Usa la skill `planificar`, camino Ejecutar.

## Restricciones
- No cambies la paleta ni el estilo. Imita `tarjeta`, `lista`/`item`, `UI.hoja`, `titulo-sec` y `aviso-card`. Los estilos nuevos van al final de `estilos.css`, en un bloque comentado.
- No toques los SQL ya entregados: todo lo nuevo va en `supabase/equipo.sql`, también el cambio de `recordatorios_del_dia()`. Debe ser repetible (`begin; … commit;`, `if not exists`, `drop policy if exists` antes de cada `create policy`, `on conflict do nothing`) y debe fallar con un mensaje claro si no se corrió antes `recordatorios.sql` o `pagos.sql`. Si alguna parte depende de un SQL opcional, protégela con un `do $$ … $$` que revise si la tabla o la función existe.
- No toques `apps-script/` salvo que sea imprescindible. Si lo tocas, explica por qué en el informe.
- No borres nada del sistema de correos.
- No uses la llave service_role ni pongas correos o datos reales en el repo (el repo es público).
- Texto visible en español neutro, sin jerga.
- Nada fuera del plan: ni registro de quién hizo qué, ni varios equipos por usuario, ni juntar cuentas que ya tienen alumnos. Si se te ocurre algo, va a «Sugerencias».

## Pasos
1. Lee `CLAUDE.md`, `PLAN-EQUIPO.md` y los SQL nombrados. Haz una lista de **todas** las tablas con `entrenador_id`, todas las políticas de storage y todas las funciones o RPC que comparan con `auth.uid()`, incluida `supabase/functions/ia/index.ts`. — Comprobar: la lista va en el informe y cada elemento dice si necesita cambio.
2. Escribe `supabase/equipo.sql`: tabla, columnas, `es_mi_equipo`, políticas `p_equipo_*`, RPC, `correos_auto` y `recordatorios_del_dia()` con el filtro. — Comprobar: revisión línea por línea contra las reglas de SQL de `CLAUDE.md`. El miembro no puede hacer `update` ni `delete` sobre `entrenadores` ni sobre `equipo_miembros` de otros. Ninguna función expone correos a quien no es dueño.
3. Revisa qué pasa con los valores por defecto la primera vez que se corre el SQL: `correos_auto` en `true` no cambia nada para los profes actuales, y `codigo_equipo` vacío no rompe nada. — Comprobar: anotado en el informe.
4. Interruptor en Ajustes › Cobros y línea condicional en Cobros (`correos_activos` **y** `correos_auto`). Si cambiaste lo que simulan las pruebas de correos, actualiza `pruebas/correos.test.js` para que cubra el filtro. — Comprobar: en demo, apagar y encender guarda el valor y la línea aparece o desaparece.
5. Equipo en la app: `detectarRol`, `APP.equipo`, el `entrenador_id` del dueño al insertar, la sección Equipo en Ajustes (dueño: lista, invitar, nuevo código, quitar; miembro: «Eres parte del equipo de X», salir), el flujo del enlace `?equipo=` y lo que el miembro no debe ver (marca, logo, datos de pago, interruptor). — Comprobar: en demo, el recorrido completo de «Terminado cuando».
6. Simula que falta el SQL de equipo (por ejemplo con una bandera de `localStorage` como `pulso_simular_sin_pagos`). — Comprobar: no aparece ningún error en consola y Equipo y el interruptor quedan ocultos.
7. Pruebas de Node, revisión a 375×812, subir la versión de caché (`index.html` y `sw.js`), commit y `git push origin main`. — Comprobar: pruebas en verde y la app en vivo carga la versión nueva.
8. Escribe `plan/PASOS-EQUIPO-MIGUEL.md` en lenguaje sin jerga: (a) qué SQL pegar en Supabase y en qué orden; (b) cómo saber si el programa de correos de Google está instalado y corriendo (script.google.com › proyecto › Activadores / Ejecuciones); (c) cómo apagar los correos del profe (él mismo en Ajustes, o Miguel entrando a su cuenta como admin); (d) cómo invitar a la novia; (e) una lista de 8-10 pruebas con las dos cuentas reales (ella ve los alumnos, crea uno y él lo ve, ella no ve los datos de pago, ella sale del equipo, él la quita, el enlace viejo deja de servir tras «nuevo código»). — Comprobar: cada paso dice dónde tocar.

## Terminado cuando
- [ ] `supabase/equipo.sql` existe, es repetible y cumple las reglas de `CLAUDE.md`. Ninguna política existente cambió (`git diff supabase/` solo muestra el archivo nuevo).
- [ ] En demo, el dueño invita, el segundo profe acepta y ve los mismos alumnos; el segundo profe crea un alumno y una rutina y el dueño los ve; marca un pago y el dueño lo ve en Cobros.
- [ ] En demo, el miembro no ve Invitar, Quitar, Nuevo código, la marca, el logo, los datos de pago ni el interruptor. Puede salir del equipo y vuelve a su cuenta propia.
- [ ] Una cuenta con alumnos propios que intenta unirse recibe un mensaje claro y no se une (demo y SQL).
- [ ] Con `correos_auto = false`, `recordatorios_del_dia()` no incluye a ese equipo en `alumnos` ni en `profes` (revisado en el SQL), y la línea de correos de Cobros no aparece.
- [ ] Sin el SQL nuevo, la app funciona igual que hoy y no aparece ningún error en consola.
- [ ] `node pruebas/cobros.test.js` y `node pruebas/correos.test.js` en verde.
- [ ] Revisado a 375×812, versión de caché subida, publicado en `main`.
- [ ] `plan/PASOS-EQUIPO-MIGUEL.md` completo (puntos a-e).

## Si algo bloquea
Si es una decisión pequeña y reversible, decide y anótalo. Si cambia el alcance o el coste, o no se puede deshacer, pregunta a Miguel. Si algo no se puede probar aquí (Supabase real, Gmail real), dilo tal cual en el informe y pásalo a `PASOS-EQUIPO-MIGUEL.md`.

## Entrega
`supabase/equipo.sql`, los cambios en `docs/`, `plan/PASOS-EQUIPO-MIGUEL.md` y `plan/INFORME-EQUIPO.md` (cada criterio con ✅, ⚠️ o ❌ y su prueba; decisiones tomadas; pendiente; sugerencias; «el prompt no decía…»). No sobrescribas `plan/INFORME-EJECUCION.md`: es el de cobros.
