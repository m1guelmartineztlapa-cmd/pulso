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

---

# Fase 3 · Pruebas de adopción y errores (2026-11-27) · versión `20261127b`

Escenario: demo con 31 alumnos (27 inventados por consola + los 3 de la semilla + 1 creado en la prueba), todos sin cobro, como un profe que abre Cobros por primera vez. Celular 375×812. Cada `.click()` cuenta como un toque; abrir el selector de fecha y elegir el día cuenta como 2.

## Tabla de toques (antes → después)

| Tarea del profe | Antes | Después | Cómo se midió |
|---|---|---|---|
| Descubrir Cobros | Solo por el botón «$» de Clientes (2 toques, sin explicación). Inicio no lo menciona. | Tarjeta «Lleva tus cobros en Pulso» en Inicio: **1 toque**. Desaparece en cuanto hay un alumno con cobro. | Inicio con 0 alumnos configurados. |
| Configurar 1 alumno | 7 toques + escribir el monto (Clientes → $ → alumno → fecha ×2 → monto → Guardar), 3 pantallas | **3 toques** si paga hoy y el monto se repite (tarjeta → alumno → Guardar); 5 si cambia la fecha. 2 pantallas. | Hoja con fecha de hoy y último monto ya puestos. |
| Configurar 30 alumnos | ≈152 toques + 30 montos escritos + bajar en la lista después de cada uno (la lista volvía arriba) | **33 toques** medidos (tarjeta, 1.º alumno, escribir monto una vez, 30 × «Guardar y seguir»). Con fecha distinta para cada uno: ≈93. Sin bajar en la lista. | Recorrido real: 30 de 30 configurados, 30 con $600. |
| Escribir los datos para pagar | 3 toques + bajar en Ajustes para buscar el campo; se quedaba en Ajustes | **2 toques** (tarjeta → Guardar): abre Ajustes con el campo ya enfocado y al guardar vuelve a Cobros. | Comprobado: foco en el campo, campo visible y regreso a `#/cobros`. |
| Cobrar un pago desde Inicio | 1 toque, pero la pantalla saltaba arriba (había que volver a bajar para el siguiente) | **1 toque** y la pantalla se queda donde estaba. Los alumnos que no caben en Inicio: 2 toques («Ver todos» → «Pagado»). ✅ ≤ 2 | Posición de la pantalla 600 px antes y 600 px después. |
| Mandar recordatorio a un vencido | 1 toque (ícono de WhatsApp) + Enviar en WhatsApp | Igual: **1 toque** + Enviar | Texto: «Hola Daniela, tu mensualidad de $650 venció el 18 de noviembre…». |
| Deshacer un pago | 1 toque (en el aviso) | Igual: **1 toque**, sin saltar arriba | El alumno vuelve a la lista. |
| Confirmar un «Ya pagué» | 1 toque | Igual: **1 toque** | Diego sale de la lista al confirmar. |
| Configurar a un alumno nuevo | Había que ir a Cobros por separado | Paso 4 «Configurar su mensualidad» en la guía que sale al dar de alta: **1 toque** + Guardar | Probado con «Zoé Prueba». |

Mes simulado: 5 por vencer, 3 vencidos y 2 por confirmar. Inicio muestra los 6 más urgentes (vencidos y por confirmar primero) y «Y 4 más». Como alumna: aviso en Hoy, «Ya pagué» → «esperando confirmación», y Perfil › «Mi mensualidad» de solo lectura.

## Errores encontrados

| # | Error | Cómo reproducirlo | Estado y comprobación |
|---|---|---|---|
| 1 | Ficha de un alumno **pausado** que tenía cobro: la fecha salía como «undefined NaN de undefined». | Ponerle cobro a un alumno, pausarlo y abrir su ficha. | ✅ Arreglado: ahora dice «X está pausado: no se le cobra ni se le manda recordatorio…». Revisado en el código; `estadoCobro` devuelve `proximo: null` para pausados. |
| 2 | Monto **0**: salía «Escribe el monto solo con números» aunque era un número. | Hoja de mensualidad → monto «0» → Guardar. | ✅ Arreglado: $0 se guarda como «sin monto». |
| 3 | Tras «Pagado», «Deshacer» o guardar una mensualidad, la pantalla **saltaba arriba**. Con 30 alumnos había que volver a bajar cada vez. | Inicio o Cobros con lista larga → bajar → «Pagado». | ✅ Arreglado (`APP.recargarEnSitio`): posición 600 → 600. |
| 4 | **Nombres cortados** en las filas de cobro de Inicio y Cobros («Daniela Campos…», «Íñigo Peñaloza…»). | Inicio a 375 px con vencidos. | ✅ Arreglado: el nombre pasa a dos líneas. Revisión automática de textos cortados: 0 en Inicio y Cobros. |
| 5 | Perfil del alumno: «Próximo pago: 28 nov · por confirmar» se cortaba. | Alumno que tocó «Ya pagué» → Perfil. | ✅ Arreglado: «Pago avisado · por confirmar» / «Venció el…» / «Próximo pago: …». |
| 6 | Aviso en Hoy decía «vence el sábado…» cuando era mañana. | Alumno con pago al día siguiente. | ✅ Arreglado: «vence mañana, sábado 28 de noviembre». Comprobado en el demo. |
| 7 | «Jalar para actualizar» quitaba la ruedita antes de terminar de recargar: `APP.recargar()` no devolvía la espera. | Jalar hacia abajo en Inicio. | ✅ Arreglado: `APP.recargar` devuelve la promesa. Gesto probado sin errores. |
| 8 | Un profe nuevo no encontraba Cobros desde Inicio (fricción, no falla). | Profe sin ningún alumno con cobro. | ✅ Tarjeta de primera vez en Inicio. |

**Revisado sin errores:**
- **Profe:** 17 rutas (incluida una que no existe): Inicio, Clientes, ficha, Cobros (desde Inicio y desde Clientes), Rutinas, editor, rutina nueva, Biblioteca, Nutrición, Recetario, plan nuevo y existente, Ajustes y `ajustes/cobros`.
- **Alumno:** 10 rutas: Hoy, Entrenar, entreno en curso, Comida, Progreso y sus 3 pestañas, Perfil y una que no existe.
- **Admin:** 5 rutas: Panel, Usuarios, Ajustes, detalle de entrenador y entrar a la cuenta de un alumno.
- **Flujos:** crear alumno (con acentos y sin teléfono), plantilla → rutina guardada → asignada, entrenar → 2 series → terminar y guardar, «Ya pagué», Perfil, configurar cobro desde la ficha y recordatorio sin teléfono (`wa.me/?text=`).
- **Gestos:** deslizar la hoja hacia abajo para cerrarla, deslizar desde el borde para volver (Cobros → Clientes) y jalar para actualizar.
- **Consola:** 0 errores en todas las rutas de los 3 roles.
- **Desbordes:** ninguno horizontal (el único elemento más ancho es el carrusel de plantillas, que es intencional).
- **Contadores contra listas:** Clientes 31 = 31 filas; Cobros 3 + 2 + 5 + 21 = 31; Inicio 6 visibles + «Y 4 más» = 10 pendientes.
- **Sin SQL:** se repitió la prueba. La tarjeta de Inicio, el paso 4 y las secciones de cobro se ocultan, sin errores.

**Pendientes menores (no arreglados, anteriores a Cobros):** textos que ya se recortaban con «…» a propósito y se cortan a 375 px: «Tus clientes hacen lo mismo con su enlace» (Ajustes), «Para abrirla como app, sin navegador» (Perfil), nombres largos de rutinas en Entrenar y la descripción de las plantillas. No ocultan información importante.

## Decisiones que tomé
- **Valores propuestos al configurar:** fecha de inicio = hoy y monto = el último que usó ese profe (guardado en el celular, por cuenta). El profe solo cambia lo que no coincide.
- **«Guardar y seguir con {nombre}»:** solo al configurar alumnos sin fecha desde Cobros. Pasa al siguiente sin fecha sin volver a la lista; «Guardar y terminar» cierra.
- **Paso 4 en la guía de alta** y tarjeta en Inicio solo si el SQL de cobros existe.
- **Inicio sigue mostrando 6 cobros como máximo**, con vencidos y por confirmar primero, para no alargar Inicio; el resto queda a 2 toques.
- **El texto de las filas de cobro pasa a dos líneas** en vez de quitar el avatar o achicar botones (no se cambió el estilo).
- No se tocó ningún archivo `supabase/*.sql`: no apareció ningún error real en ellos.

## Sugerencias (cambian el alcance; no se hicieron)
- **Reactivar a un alumno pausado** después de meses: su próximo pago queda viejo y sale «vencido» de muchos meses. Convendría que, al reactivarlo, se proponga recalcular la fecha.
- **Pago adelantado de varios meses:** hoy se toca «Pagado» una vez por mes.
- **Selector de día del mes** («paga los días 5») como alternativa a la fecha completa: más natural para un profe de judo.

## El prompt no decía…
- Qué contar como «toque» en el selector de fecha → 2 (abrirlo y elegir).
- Cómo entrar como admin en el demo → se le dieron datos inventados al panel (`window.__adminDemo`) solo durante la prueba; no queda en el código.
- Que, si todos usan la fecha propuesta (hoy), los 30 quedan «vence hoy» el primer día → **lo corrigió el arreglo de abajo**.

## Arreglo posterior · «Ya pagó este mes» (versión `20261127c`)
**Error (lo detectó la revisión de la sesión de planificación):** si el profe configuraba a sus alumnos con la fecha propuesta (hoy), todos quedaban «vence hoy». El primer día les llegaba a los 30 el correo de cobro y salían como pendientes, aunque ya hubieran pagado.

**Arreglo:**
- La hoja de mensualidad tiene la casilla **«Ya pagó este mes»**. Aparece solo al poner o cambiar la fecha de inicio, y solo si esa fecha es hoy o anterior; sale **marcada** por defecto.
- **Marcada:** el próximo pago es el siguiente vencimiento **estrictamente después de hoy**, y se anota en `pagos` el pago del último vencimiento (hoy o antes), con su monto y fecha de hoy. Así cuadran el historial y «Cobrado en noviembre». También se limpia un «Ya pagué» pendiente.
- **Desmarcada:** se comporta como antes (primer vencimiento hoy o después; con inicio hoy queda «vence hoy», pendiente).
- Debajo de la casilla, una línea explica qué va a pasar: «Se anota su pago del 27 de noviembre y no se le cobra hasta el 27 de diciembre» o «Queda pendiente su pago del 27 de noviembre».
- **Editar solo el monto** de un alumno ya configurado no muestra la casilla ni anota pagos.
- Funciona igual con «Guardar y seguir».
- La regla vive en `COBROS.primerCobro()` (función pura). Si falla el guardado del alumno, se borra el pago recién anotado.

**Comprobado:**
- `node pruebas/cobros.test.js`: 51 de 51 (10 nuevas). Inicio hoy marcado → vence en un mes y se anota el pago de hoy. Inicio hace 10 días marcado → vence el mes siguiente y se anota ese pago. Desmarcado → vence hoy y queda «por vencer». Inicio en el futuro → la casilla no aplica. También el día 31 en febrero y el cruce de año.
- `node pruebas/correos.test.js`: 60 de 60.
- En `/?demo` (hoy 27 nov) con «Guardar y seguir»:
  - Ana marcada → próximo 27 dic y pago del 27 nov de $600.
  - Carlos desmarcado → próximo 27 nov («Por vencer») y sin pago.
  - Elena con inicio 17 nov marcada → próximo 17 dic y pago del 17 nov.
  - Íker con inicio 2 dic → sin casilla.
  - «Cobrado en noviembre» = $1,200 (los 2 pagos anotados).
  - Editar solo el monto → sin casilla y sin pago nuevo.
  - Consola sin errores. Revisado a 375 px.
- Nota del correo: con la casilla marcada, `cobro_proximo` queda a un mes, así que `recordatorios_del_dia` ya no incluye a esos alumnos (solo toma vencimientos entre hoy y hoy + 5). No hizo falta tocar el SQL.

**Decisión:** con inicio en el pasado y la casilla **desmarcada** se conserva el comportamiento anterior (primer vencimiento desde hoy), como pidió la revisión. Si se prefiere que desmarcar signifique «debe el periodo que ya pasó» (y salga vencido), es un cambio de una línea en `primerCobro`; queda como sugerencia.
