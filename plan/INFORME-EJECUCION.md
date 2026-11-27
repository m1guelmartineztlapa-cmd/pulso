# Informe de ejecución · Fase 1 (cobro de mensualidades en la app)

Fecha: 2026-11-27 · Versión publicada: `20261126a`

## Criterios de «Terminado cuando»

| | Criterio | Prueba |
|---|---|---|
| ✅ | `node pruebas/cobros.test.js` en verde | 41 de 41 pruebas bien: 31 ene → 28 feb → 31 mar, 29 feb bisiesto → 29 mar, 15 dic → 15 ene, los 4 estados (6, 5 y 0 días, vencido), por confirmar, sin fecha, pausado, textos de WhatsApp. |
| ✅ | Demo profe: Cobros calcula bien | Lista ordenada vencidos → por vencer → sin fecha. A Sofía le puse inicio 29 oct y $750 → pasó a «Por vencer» (2 días), antes que Ana (3 días); los totales subieron de $600 a $1,350. |
| ✅ | Pagado y Deshacer regresan los datos | Se compararon los datos guardados antes y después: «Pagado» de Ana → próximo 30 dic + 1 pago nuevo; «Deshacer» del aviso → datos **idénticos** (comparación exacta = true). El «Deshacer» del historial borró el último pago y regresó el próximo pago al 30 oct. |
| ✅ | Inicio muestra solo vencidos, por confirmar y por vencer | Con la semilla aparecen Carlos (vencido) y Ana (por vencer); al marcar pagada a Ana, sale de la tarjeta. Sofía sin fecha no aparece. |
| ✅ | WhatsApp con el texto correcto | Ana: «Hola Ana, te recuerdo que tu mensualidad de $600 vence el lunes 30 de noviembre. [datos] ¡Gracias!». Carlos (sin monto): «Hola Carlos, tu mensualidad venció el 23 de noviembre. Cuando puedas, me confirmas tu pago. [datos] ¡Gracias!». Sofía sin fecha: no hay recordatorio, sale «Configurar cobro». |
| ✅ | Demo alumno: tarjeta en Hoy y fila en Perfil, solo lectura | Como Ana se ve la tarjeta con monto, fecha y datos para pagar. Perfil › «Mi mensualidad» abre una hoja con próximo pago, monto, datos e historial y **0 campos editables**. |
| ✅ | «Ya pagué» → el profe confirma | Ana tocó «Ya pagué» → la tarjeta dice «Avisaste a tu profe · esperando confirmación». Como profe, Inicio la mostró «Avisó que ya pagó» con botón «Confirmar»; al confirmar: próximo pago 30 dic y aviso borrado. |
| ✅ | Sin el SQL, la app no muestra errores | Interruptor de prueba en el demo (`localStorage.pulso_simular_sin_pagos = "1"`) que hace fallar la tabla `pagos`, las columnas y `avisar_pago` igual que Supabase. Resultado: Inicio, Clientes, ficha, Ajustes, Hoy y Perfil esconden lo de cobros; Cobros dice «Todavía no está activado»; consola sin errores; ningún aviso rojo. |
| ⚠️ | `supabase/pagos.sql` se puede repetir y conserva `mi_cliente()` | **Revisado a mano, no ejecutado**: no hay Postgres en esta computadora ni acceso a Supabase. Ver «Por qué el SQL se puede repetir». Lo comprueba Miguel al correrlo (dos veces). |
| ✅ | Publicado en main con `20261126a` | Ver el commit en `git log -1` (abajo, en el mensaje final). |
| ✅ | Tamaño celular 375×812 | Inicio, Cobros, Clientes, ficha, Ajustes, Hoy y Perfil revisados en capturas: sin desborde horizontal (ancho de página 375 = ventana). Corregí 3 cortes de texto que salieron en la primera revisión (detalle de filas, historial y la etiqueta «Por vencer»). |

## Paso 1 · Lo que se usa (revisado antes de escribir)
- El alumno lee su ficha con el RPC `mi_cliente()` (versión vigente en `fotos-y-videos.sql`: id, entrenador_id, user_id, nombre, objetivo, activo, foto_path). Su entrenador lo lee con `select *` de `entrenadores` gracias a la política `p_ent_cliente`, así que `datos_pago` le llega sin cambios extra.
- `entrenadores` tiene `p_ent_propio` (dueño), `p_ent_cliente` (su alumno lee) y `p_admin_todo`.
- Los alumnos se crean/editan con `hojaCliente` (`DB.ins/upd("clientes")`) y se listan con `select *`, por eso las columnas nuevas llegan solas.
- Columnas nuevas: `clientes.cobro_inicio, cobro_monto, cobro_proximo, pago_avisado`; `entrenadores.datos_pago`; tabla `pagos`. Funciones: `mi_cliente()` (recreada), `avisar_pago()` (nueva), y se reutilizan `mi_cliente_id()` y `es_admin()`.

## Por qué el SQL se puede repetir
- Todo va entre `begin; … commit;`: si algo falla, no se aplica nada, y `mi_cliente()` nunca queda borrada sin su reemplazo.
- `alter table … add column if not exists`: la segunda vez no hace nada.
- `create table if not exists pagos` y `create index if not exists`.
- Políticas: cada `create policy` va precedido de `drop policy if exists` con el mismo nombre.
- `drop function if exists mi_cliente()` + `create function` (no `create or replace`, porque cambian las columnas que devuelve). Devuelve los 7 campos de antes en el mismo orden más los 3 nuevos, y repite el `grant`.
- `create or replace function avisar_pago()`; `revoke`/`grant` se pueden repetir.
- `grant … on pagos` y `enable row level security` se pueden repetir.

## Decisiones que tomé
- **Primer pago al poner la fecha de inicio:** el próximo pago es el primer vencimiento que cae hoy o después (contando un mes desde el inicio). Así, al dar de alta a alumnos antiguos, no salen todos «vencidos» de golpe. Si el inicio es hoy o futuro, el primer pago es ese mismo día.
- **«Pagado» cubre el vencimiento pendiente:** guarda el pago con `periodo` = ese vencimiento y recorre un mes. Si alguien debe varios meses, el profe toca «Pagado» una vez por mes.
- **«Sin correo»** = sin cuenta en la app **y** sin correo anotado. El profe no puede ver el correo de la cuenta del alumno (está en `auth.users`), pero toda cuenta tiene correo, así que basta con saber si tiene cuenta.
- **La regla del alumno sobre `pagos`** usa `mi_cliente_id()` (que es exactamente `clientes.user_id = auth.uid()`) en lugar de una subconsulta a `clientes`: el alumno ya no puede leer `clientes` directo (se quitó `p_cli_yo`), así que la subconsulta le daría siempre vacío.
- **La regla del profe** además revisa que el alumno del pago sea suyo, para que nadie registre pagos en alumnos ajenos.
- **«Ya pagué»** solo marca si el alumno tiene cobro configurado, y en la pantalla Hoy solo aparece por vencer, vencido o por confirmar.
- **Fila «Mi mensualidad» del Perfil** solo aparece si el profe ya le configuró el cobro.
- **Acceso a Cobros desde Clientes:** botón redondo «$» junto al «+» (sin pestaña nueva). Desde Inicio: «Ver todos» en la tarjeta Cobros. También desde Ajustes («Ver cobros de mis alumnos»).
- **Totales del mes:** «Cobrado» = suma de pagos registrados este mes; «Por cobrar este mes» = montos de los alumnos cuyo próximo pago vence este mes o ya venció.
- **«Deshacer»** del aviso dura 6 segundos y regresa exactamente lo de antes (incluido el aviso del alumno). El del historial pide confirmación.
- **Demo guardado de versiones anteriores:** al abrir, si no tenía tabla `pagos`, se le agregan los cobros de ejemplo (probado).
- **`foto_path`** se vuelve a declarar con `add column if not exists` en el SQL por si una base no corrió `fotos-y-videos.sql` (no cambia nada si ya existe).

## Pendiente
- Correr `supabase/pagos.sql` en Supabase (Miguel) y probar con la cuenta real del profe y un alumno.
- Fase 2 (correos automáticos): no se tocó, como pedía el prompt.

## Sugerencias (no hechas, fuera del plan)
- Si en el futuro se vuelve a correr `esquema.sql` completo, su bloque inicial borra **todas** las políticas `p_*` (también las de `pagos`, como ya pasa con las de admin). Habría que volver a correr `pagos.sql` después. Conviene anotarlo en `SUPABASE.md`.
- Probar el SQL en una base de prueba antes de producción (por ejemplo, un proyecto gratis de Supabase aparte) si se quiere eliminar el ⚠️ sin tocar la base real.

## El prompt no decía…
- Qué fecha es el primer pago al configurar a un alumno antiguo → decidí «el siguiente vencimiento a partir de hoy» (ver Decisiones).
- Cómo saber si un alumno con cuenta tiene correo sin poder leer `auth.users` → «tiene cuenta = tiene correo».
- Cómo simular «el SQL no existe» en local → interruptor en el motor demo (`pulso_simular_sin_pagos`), que se queda en el código porque solo afecta al modo demo.
- `UI.aviso` no tenía botón de acción → hice un aviso con «Deshacer» propio en `entrenador.js`, con el mismo estilo.
- `preview_start pulso` no encontró `docs/.claude/launch.json` (lo busca en la raíz del repo) → arranqué el mismo servidor (`python -m http.server 5178` en `docs/`) a mano.

---

# Fase 2 · Correos automáticos (2026-11-27) · versión `20261127a`

## Criterios de «Terminado cuando»

| | Criterio | Prueba |
|---|---|---|
| ✅ | `node pruebas/correos.test.js` y `node pruebas/cobros.test.js` en verde | 60 de 60 y 41 de 41. Casos pedidos: alumno con monto y datos; alumno sin monto (ningún «$» en el correo); profe con 3 vencidos (enlaces `wa.me` con 52, sin teléfono → `wa.me/?text=`, `+52` limpio, texto codificado e **idéntico** al `textoWhatsApp` de la app); falla el 2.º correo (no se marca, los otros 2 salen y se marcan); cupo agotado (manda lo que alcanza, no marca el resto, lo dice en el log); respuestas vacías (`""`, `null`, `{}`, listas nulas) sin tronar. Extra: Supabase rechaza (401) → error claro y 0 correos; falta `TOKEN` → dice cuál falta; disparador diario a las 8 en `America/Mexico_City`; los `.gs` no usan nada de Node ni del navegador. |
| ⚠️ | `recordatorios.sql` se puede repetir, no deja leer la clave y sin clave no entrega datos | **Revisado línea por línea, no ejecutado** (sin acceso a Supabase ni Postgres local). Argumento abajo. |
| ✅ | Correos de ejemplo en `pruebas/salida/` | `correo-alumno.html` y `correo-profe.html`, generados con `correosDeEjemplo_()` (la misma función de `probarCorreo`). Revisados a 375 px: legibles, fondo claro, botones azul `#3B7BFF` y verde WhatsApp. |
| ✅ | `plan/GUIA-CORREOS.md` completa | 8 pasos numerados con «Debes ver» en cada uno, la pantalla «Google no verificó esta app», qué hacer con cada error, cómo revisar Ejecuciones y qué hacer si llega a spam. |
| ✅ | Línea en Cobros y commit en main | En `/?demo#/cobros` la línea se ve y la consola no tiene errores. Versión de caché `20261127a`. |
| ⚠️ | Funciona con el Gmail y el Supabase reales | No se puede probar sin la cuenta de Google ni la base. Se comprueba con los pasos 5 a 8 de la guía. |

## Por qué el SQL es seguro y se puede repetir
- **Repetible:** todo en `begin/commit`; `create table if not exists`; la clave se inserta con `on conflict (clave) do nothing` (la segunda vez no cambia); `drop policy if exists` antes de `create policy`; `create or replace function` (funciones nuevas, no cambian nada existente); `revoke`/`grant` se pueden repetir.
- **La API no puede leer `config_privada`:** la API de Supabase entra siempre como `anon` o `authenticated`. La tabla tiene RLS activado **sin políticas**, y para esos roles eso significa «ninguna fila» al leer y escribir. Además se les quitan todos los permisos (`revoke all`). Solo la leen las funciones `security definer`, que corren como el dueño de la tabla (al dueño no le aplica RLS).
- **Sin la clave correcta no sale nada:** `recordatorios_del_dia` y `marcar_aviso` revisan primero que `p_token` sea exactamente el valor guardado; si no (o si viene vacío), lanzan «Clave no válida» antes de leer datos. La clave tiene 48 caracteres al azar: adivinarla no es posible en la práctica.
- **`avisos_enviados`:** RLS con solo la regla de admin; invisible para la API normal.
- **`correos_activos()`:** solo devuelve sí/no (si el programa corrió en los últimos 3 días) y solo a usuarios con sesión.
- Nunca se usa la llave secreta de Supabase.

## Decisiones que tomé
- **La línea en Cobros sale solo si los correos funcionan:** el programa deja una «señal de vida» (`avisos_enviados` tipo `sistema`) al terminar cada mañana, y la app pregunta `correos_activos()`. Así la línea nunca promete algo que no está instalado. En el demo sale siempre; antes de correr el SQL, la consulta falla en silencio y no sale.
- **Llave nueva de Supabase:** la de `config.js` es `sb_publishable_…` (no es JWT). El programa la manda solo en el encabezado `apikey`; si se usara una llave antigua (`eyJ…`), también va como `Authorization: Bearer`. Probado en los dos casos.
- **Alumnos «por confirmar» en el correo del profe:** salen con «Avisó que ya pagó · confírmalo en Cobros» y su WhatsApp usa el texto según la fecha, igual que la app. Los vencidos usan el texto de vencido.
- **Correo al alumno:** además de las condiciones del prompt, exige `cobro_inicio` (sin fecha no hay cobro). Dice «vence hoy…» o «vence mañana…» cuando aplica; el asunto siempre es «Tu mensualidad vence el {día} {fecha}».
- **Remitente:** «{marca} · Pulso»; si la marca es «Pulso», solo «Pulso».
- **Permisos de Google (4):** enviar correo, conectarse a Supabase, administrar disparadores (para `instalarDisparador`) y ver el correo propio (para `probarCorreo`). Los dos últimos no estaban en los «mínimos» del prompt, pero sin ellos esas funciones no corren.
- **Si el correo sale pero falla el registro:** se anota en el log («podría repetirse mañana»). Preferí arriesgar un correo repetido a perder uno.
- **Quité el emoji ✉️** de la línea de Cobros: en el navegador de pruebas salía como un cuadro.
- **Datos de ejemplo:** marca «Judo Ejemplo», profe «Juan Pérez», correos `@ejemplo.com` (ningún correo real en el repo).

## Pendiente (le toca a Miguel, con la guía)
- Correr `recordatorios.sql`, crear el Gmail, pegar los 3 archivos, poner las 3 propiedades y correr `probarCorreo`, `probarConexion` e `instalarDisparador`.

## Sugerencias
- El cupo de Gmail (~100 al día) alcanza para varios profes; con más de ~60 alumnos por vencer el mismo día habría que pensar en otro servicio de envío.
- Si se vuelve a correr `esquema.sql`, su bloque inicial borra todas las políticas `p_*`; conviene volver a correr `pagos.sql` y `recordatorios.sql` después.

## El prompt no decía…
- Cómo saber en la app si los correos están instalados → «señal de vida» + `correos_activos()`.
- Que la llave de `config.js` es del formato nuevo y no sirve como `Bearer` → solo `apikey`.
- Qué WhatsApp lleva un alumno «por confirmar» que todavía no vence → texto según la fecha.
- Que `instalarDisparador` y `probarCorreo` necesitan 2 permisos más que «enviar correo y fetch».
