# Informe · App más simple + exportar a Excel

Fecha: 2026-12-03 · Plan: `plan/PLAN-SIMPLE-EXPORTAR.md` · Prompt: `plan/PROMPT-SIMPLE-EXPORTAR.md`

## Pasos de Miguel (en este orden)
1. **Supabase › SQL Editor › New query:** pega entero `supabase/ajustes-equipo.sql` y pulsa **Run**. Debe decir «Success». Se puede repetir sin problema.
   - Si dice «Falta correr primero supabase/equipo.sql», corre antes `equipo.sql` y vuelve a correr este.
   - Si algún día vuelves a correr `esquema.sql` completo, después corre otra vez `equipo.sql` y luego este archivo.
2. **No hay que tocar el programa de correos** (`apps-script/`): ahí «cliente» solo aparece en nombres internos, no en textos que vea nadie.
3. Abre la app en el celular (o recarga dos veces) para que tome la versión `20261203j`.
4. Prueba rápida real (lo que no pude probar aquí):
   - Con la cuenta de Aimeé: Ajustes debe mostrar «Marca del equipo», «Cobros», «Alumnos» (apoyo y secciones) y **no** debe mostrar «Invitar a otro profe», «Quitar» ni «Cambiar enlace». Cambia algo pequeño (por ejemplo, el color) y vuelve a ponerlo.
   - Con la cuenta de Jorge: Ajustes › Mis datos › Descargar mis datos → baja los 3 archivos y ábrelos en Excel.

## Criterios de «Terminado cuando»
| Criterio | Estado | Prueba |
|---|---|---|
| Ningún texto visible dice «cliente» o «clientes» | ✅ | grep en `docs/` y `manual/`: lo que queda es interno (nombres de tablas, rutas `#/clientes`, rol `cliente`, comentarios, nombres de imágenes). Recorrido en demo de entrenador, miembro y alumno. El admin se revisó por grep (no tiene textos con «cliente»), no a mano. |
| Con cada interruptor apagado no queda nada visible para ningún rol, sin enlaces rotos | ✅ | Demo 375×812: con «Nutrición» apagada, con «Rutinas y entrenos» apagada y con las dos apagadas, se buscaron palabras de cada sección en Inicio, Alumnos, la ficha (cada panel), Cobros, Ajustes del profe y en Hoy, Progreso (cada panel) y Perfil del alumno. Solo aparecieron los nombres de los propios interruptores en Ajustes, el objetivo «Ganar fuerza» y «Mi entrenador». Las rutas `#/rutinas`, `#/biblioteca`, `#/rutina/nueva`, `#/dietas`, `#/dieta/nueva`, `#/entrenos`, `#/entrenar/…` y `#/comida` mandan a Inicio. Sin errores en consola. |
| Al volver a encender, los datos siguen | ✅ | Demo: tras apagar y encender, la ficha de Ana sigue con sus 6 entrenos y su plan de comida («Plan prueba»). |
| El miembro ve y guarda marca, datos de pago y todos los interruptores; no ve Invitar/Quitar/Cambiar enlace | ✅ | Demo como «segundo profe» unido al equipo: guardó marca, datos de pago y apagó Nutrición en la fila del dueño; su nombre se guardó en su propia fila. Sección Equipo: solo «Salir del equipo». |
| En la base el miembro no puede cambiar `codigo_equipo` | ✅ | PGlite (`pruebas/equipo-sql.test.mjs`, 74/74): el miembro edita marca, logo, color, datos de pago, correos y secciones; no puede cambiar ni borrar `codigo_equipo` ni el `id`; un profe de otro equipo y un alumno no cambian nada. |
| Sin `ajustes-equipo.sql` todo se ve como hoy y sin errores | ✅ | Demo con `pulso_simular_sin_secciones`: sin interruptores, todas las pestañas, el miembro sin Marca/Cobros/Alumnos (como antes) y la base demo le niega cambiar la fila del dueño. Sin errores. |
| Los 3 CSV se generan y abren con acentos y comas correctos | ✅ / ⚠️ | Demo: `alumnos-2026-12-03.csv`, `pagos-…`, `entrenos-…`, los 3 con BOM UTF-8 (bytes EF BB BF). Probé comas, comillas y saltos de línea dentro de textos: el lector CSV de Python da el mismo número de columnas en todas las filas. **No pude abrirlos en Excel ni descargar desde un celular real**: eso queda en el paso 4. |
| Pruebas en verde, versión de caché subida y publicado | ✅ | `cobros` 90/90, `correos` 61/61, `equipo-sql` 74/74, `ayuda-sql` 13/13. Versión `20261203j` en `index.html` y `sw.js`. Push a `main`. |

## Qué cambió
- **«Alumnos»** en pestaña, títulos, botones, avisos, mensajes de WhatsApp, pantalla de entrada («Soy alumno», «Entrar como alumno») y manual.
- **Ajustes › Alumnos:** «Rutinas y entrenos» y «Nutrición», encendidos por defecto. Al apagar uno se van su pestaña, sus tarjetas de Inicio, los paneles de la ficha, los botones «Rutina»/«Dieta», los pasos de alta, los mensajes de WhatsApp de esa sección y el Recetario; al alumno, su pestaña, sus tarjetas de Hoy, los paneles de Progreso y las filas del Perfil.
- **Ajustes › Mis datos › Descargar mis datos:** Alumnos, Pagos (solo si ya está lo de cobros) y Entrenos.
- **Miembro del equipo:** ve y cambia todo Ajustes menos la gestión del equipo. La tarjeta «Agrega tus datos para pagar» de Cobros también le sale.
- **Base:** `supabase/ajustes-equipo.sql` (columna `secciones`, regla `p_equipo_ent_editar`, candado `entrenadores_candado`).

## Decisiones que tomé yo
- **«Tu nombre» del miembro** se guarda en su propia fila, no en la del dueño. Si no, Aimeé cambiaría el nombre de Jorge.
- **Sin «Rutinas y entrenos»**, la lista de alumnos ya no marca «Atención» por días sin entrenar (no hay cómo medirlo); muestra el objetivo. La ficha dice «Activo» en vez de «Al día». El alumno ve en Hoy una tarjeta «Tu progreso» (medidas y fotos) en lugar del entreno.
- **«¿Cómo te sientes?»** se registra en Comida, así que se oculta junto con Nutrición (también la tarjeta «Cómo se sienten hoy» del profe).
- **Panel «Cuerpo» (medidas y fotos)** no pertenece a ninguna de las dos secciones: siempre se ve.
- **«Entrenos» en la descarga** sale aunque la sección esté apagada: son datos del profe y ocultar no los borra.
- **CSV:** filas separadas con salto de línea de Windows; un texto que empieza con `=`, `@`, o `+`/`-` seguido de letras lleva un `'` delante para que Excel no lo tome como fórmula (los teléfonos como `+52 81…` se quedan igual). Las descargas se leen de 1000 en 1000 (Supabase entrega como máximo 1000 filas por consulta).
- La descarga del admin (Usuarios) ahora usa la misma función de CSV.
- El logo del miembro se sube a la carpeta del dueño con la regla que ya existía (`p_equipo_logos_subir`); la app sube siempre archivos nuevos, así que no hizo falta una regla de cambio en `logos`.
- El mensaje de invitación al alumno dice «tu programa» en vez de «tus rutinas» si Rutinas está apagada, y el aviso de «Invitar a otro profe» ya no dice que no podrá cambiar la marca.

## Lo que no pude comprobar
- La base real de Supabase (lo probé en PGlite, que imita Supabase).
- Abrir los CSV en Excel y descargarlos desde un celular.

## El prompt no decía…
- Qué pasa con «Tu nombre» cuando edita el miembro (ver decisiones).
- Dónde va «¿Cómo te sientes?» y el panel «Cuerpo» (ver decisiones).

## Extra (pedido de Miguel): «¿Cómo te sientes?» más claro y opcional
Versión de caché `20261203k`. Sin SQL. No cambia cómo se guardan los valores (5 sigue siendo «bien») ni lo que ve Jorge (tarjeta «Cómo se sienten hoy» y la alerta «↓»).
- **Escala clara (mejora #6 de `plan/INFORME-REVISION.md`):** debajo de las 5 caritas de cada pregunta salen sus dos extremos, por ejemplo «Mucho estrés … Nada de estrés», «Muchos antojos … Sin antojos», «Muy hinchado … Nada hinchado». Al elegir, debajo del nombre se lee el extremo («Nada de estrés») o «Mal / Regular / Bien». Una pregunta que invente el profe usa «Muy mal … Muy bien». La ayuda de arriba dice que 😣 es mal día y 😄 es buen día en todas.
- **Opcional, sin presión:** ya no suma al globito de la pestaña Comida ni es un aro de «Tu día» (el día se completa sin él). Sigue como invitación en la lista: «¿Cómo te sientes? · Opcional · toma 1 minuto», con el título en gris en vez de estilo de pendiente. La tarjeta en Comida dice «Opcional · toca para calificar…».
- **Responder solo algunas:** ya se podía. Comprobado: con solo «Energía» respondida se guarda `{"Energía": 5}`.
- **Prueba en demo a 375×812:** se revisaron las 10 preguntas que trae la app (6 de base y 4 extra) más una inventada. Las etiquetas caben bajo las caritas (226 px). Los niveles 1, 3 y 5 de «Estrés» se leen «Mucho estrés», «Regular» y «Nada de estrés». El globito de Comida ya no sale y no hay errores en consola.
- Archivos: `docs/js/alimentacion.js`, `docs/js/cliente.js` y estilos al final de `docs/css/estilos.css`.

## Sugerencias (fuera del plan)
- Que la prueba `ayuda-sql.test.mjs` también corra `ajustes-equipo.sql` para revisar «Apoyo psicológico» cambiado por el miembro.
- Actualizar las capturas del manual (`manual/img/`), que todavía muestran «Clientes».
