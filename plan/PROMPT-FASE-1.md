# Cobro de mensualidades — Ejecución fase 1 (en la app)

## Objetivo
Construir dentro de Pulso todo el control de mensualidades: el profe registra el inicio y el monto de cada alumno, marca pagos y ve quién está vencido para mandarle WhatsApp con un toque. El alumno ve cuánto, cuándo y cómo pagar, y puede avisar que ya pagó. Los correos automáticos son la fase 2 y **no** van aquí.

## Contexto
- **Plan aprobado:** `C:\Users\m1gue\claude\proyectos\pulso\plan\PLAN.md`. Léelo entero; si algo choca con este prompt, manda el plan.
- **Proyecto:** `C:\Users\m1gue\claude\proyectos\pulso`.
  - Es una PWA estática en `docs/`, hecha con JavaScript simple: scripts clásicos con `defer` y un router por hash `VISTAS[rol][ruta](params)`.
  - Se publica con GitHub Pages: repo `m1guelmartineztlapa-cmd/pulso`, rama main, carpeta `docs/`. Los push a main ya están aprobados.
  - El backend es Supabase.
- **Archivos clave:**
  - `docs/js/entrenador.js`: vistas del profe.
    - `V[""]`: Inicio, con la tarjeta «Esta semana», «Necesitan atención» y el resto.
    - `V.clientes`: lista con filtros, filas `a.item.cli-fila` con `data-tel`.
    - `V.cliente`: ficha con pestañas Resumen / Semana / Entreno / Comida / Cuerpo.
    - `hojaCliente`: formulario para crear o editar alumno.
    - `hojaMensaje`: plantillas de WhatsApp. El teléfono se normaliza: si tiene 10 dígitos se le antepone 52.
    - Ajustes del profe.
  - `docs/js/cliente.js`: vistas del alumno. Hoy es `V[""]` y usa `cabPag` y `tarea`. Perfil es `V.perfil`, agrupado como los Ajustes de iPhone.
  - `docs/js/db.js`:
    - Capa de datos: `DB.sel/uno/ins/upd/del/rpc`, `DB.hoyISO`.
    - Motor demo en localStorage: lista `TABLAS` y datos semilla de Ana, Carlos y Sofía.
    - Cómo lee el alumno su ficha, con el RPC `mi_cliente()`.
  - `docs/js/ui.js`: `UI.hoja`, `UI.aviso`, `UI.badge`, `UI.fecha`, `UI.tabbar`, `UI.avatarCli` y otros.
  - `docs/js/app.js`: `APP.ent`, `APP.cli`, `APP.correo()` y la detección de rol.
  - `docs/css/estilos.css`: tema oscuro grafito, azul de marca `--brand` y color por sección `--sec` / `--sec-2`. Los estilos nuevos van al final, en un bloque comentado.
  - `docs/index.html` y `docs/sw.js`: la versión de caché actual es `20261121f`.
- **SQL:**
  - Los archivos van en `supabase/` y se escriben para poder correrse varias veces sin error (`if not exists`, `drop policy if exists`).
  - Miguel los pega en Supabase › SQL Editor. Tú no tienes acceso a Supabase.
  - Patrones a copiar: `supabase/esquema.sql`, con las políticas `p_*` que comparan `entrenador_id = auth.uid()`; `supabase/admin-v7.sql`, con la política `p_admin_todo` que usa `es_admin()`; y `supabase/arreglo-notas-privadas.sql`, donde está la función `mi_cliente()`.
- **Probar localmente:**
  - Arranca el servidor con `preview_start` usando el nombre `pulso` (definido en `docs/.claude/launch.json`).
  - Abre `/?demo` y entra con «Entrar como entrenador» o «Entrar como cliente». Si quedó otra sesión abierta, primero ejecuta `await APP.salir()`.
  - Después de cada cambio, borra el service worker y la caché del navegador de pruebas antes de recargar.
  - Ese navegador tiene «reducir movimiento» activado, así que las animaciones no se ven. Es normal.
- Usa la skill `planificar`, camino Ejecutar.

## Decisiones cerradas (no las cambies)
- **Quién marca:** el profe es quien marca los pagos. «Ya pagué» del alumno es un botón discreto que deja el pago «por confirmar» y no cuenta hasta que el profe confirma.
- **Periodo:** mensual, el mismo día del mes que la fecha de inicio. En meses cortos se usa su último día, siempre anclado al día original (31 → 30 abr → 31 may).
- **Estados:**
  - **Al corriente:** faltan más de 5 días.
  - **Por vencer:** faltan de 0 a 5 días.
  - **Vencido:** la fecha ya pasó.
  - **Por confirmar:** el alumno avisó que pagó.
- **Sin fecha de inicio no hay cobro ni recordatorios.** Los alumnos inactivos quedan fuera.
- **Monto:** en pesos y opcional. Si falta, ningún texto lo menciona.
- **Correo del alumno para la fase 2:** el de su cuenta y, si no tiene, `clientes.email`. Cobros marca «Sin correo» a quién le falta.
- **Datos para pagar:** el profe los escribe una vez en Ajustes. Es texto libre y aparece en el aviso del alumno y en su Perfil.
- **Mensajes de WhatsApp**, en español neutro y en dos versiones:
  - **Por vencer:** «Hola {nombre}, te recuerdo que tu mensualidad{ de $monto} vence el {día fecha}. {Datos para pagar} ¡Gracias!»
  - **Vencido:** «Hola {nombre}, tu mensualidad{ de $monto} venció el {fecha}. Cuando puedas, me confirmas tu pago. {Datos para pagar} ¡Gracias!»

## Restricciones
- No hagas nada de la fase 2: ni correos, ni Apps Script, ni funciones o tareas programadas para enviar.
- No uses ni pidas ninguna llave secreta de Supabase. No escribas el correo de Miguel en ningún archivo ni petición.
- No cambies pantallas que no estén en este prompt, la paleta ni el estilo. Imita los componentes que ya existen: `tarjeta`, `lista`/`item`, `UI.hoja`, chips y `titulo-sec`.
- No borres ni renombres columnas, tablas ni funciones existentes, salvo la recreación de `mi_cliente()` que se explica abajo.
- Todo el texto visible va en español neutro y sin jerga.

## Pasos
1. **Revisar antes de escribir.**
   - Cómo lee el alumno su ficha y la de su entrenador: el RPC `mi_cliente()` y la lectura de `entrenadores`.
   - Qué políticas tiene `entrenadores`.
   - Cómo se crean, editan y listan alumnos.
   - Comprobar: anota en el informe qué columnas y funciones vas a usar.
2. **Escribir `supabase/pagos.sql`.**
   - Columnas nuevas en `clientes`: `cobro_inicio date`, `cobro_monto numeric`, `cobro_proximo date`, `pago_avisado timestamptz`.
   - Columna nueva en `entrenadores`: `datos_pago text`.
   - Tabla `pagos` con id, entrenador_id (por defecto `auth.uid()`), cliente_id, periodo (la fecha de vencimiento que cubre), monto, pagado_el (fecha) y creado.
   - Índices y RLS de `pagos`: el profe es dueño; el alumno solo lee los suyos (con `clientes.user_id = auth.uid()`); y `p_admin_todo`.
   - Recrear `mi_cliente()` con `drop function` + `create`, agregando `cobro_proximo`, `cobro_monto` y `pago_avisado`. Debe conservar todos los campos que ya devolvía y su `grant`.
   - RPC `avisar_pago()` con `security definer`: pone `pago_avisado = now()` solo en la fila del alumno que la llama.
   - Comprobar: el archivo se puede correr dos veces sin error. Revisa cada `drop`/`create`/`if not exists` y explica en el informe por qué es seguro.
3. **Lógica de fechas en un archivo nuevo, `docs/js/cobros.js`.**
   - Funciones puras: `siguienteVencimiento(inicioISO, desdeISO)`, `sumarMes(fechaISO, diaAncla)`, `estadoCobro(cliente, hoyISO)` y `textoWhatsApp(...)`.
   - Debe poder cargarse en el navegador y en Node: exporta con `if (typeof module !== "undefined")`.
   - Agrégalo a `index.html` y a la lista BASE de `sw.js`.
   - Escribe `pruebas/cobros.test.js` y córrelo con `node`. Debe cubrir:
     - 31 ene → 28 feb → 31 mar
     - 29 feb de año bisiesto → 29 mar
     - 15 dic → 15 ene del año siguiente
     - Los 4 estados, con hoy a 6, 5 y 0 días y con fecha vencida
   - Comprobar: todas las pruebas en verde.
4. **Datos en `db.js`.**
   - Agrega `pagos` a `TABLAS` del motor demo.
   - Añade semilla: Ana por vencer en 3 días con $600, Carlos vencido hace 4 días sin monto y Sofía sin fecha.
   - Agrega el RPC demo `avisar_pago`.
   - La app real no debe romperse si las columnas o tablas todavía no existen: atrapa el error y oculta las secciones de cobro.
   - Comprobar: con `/?demo` no hay errores en la consola. Simula que la tabla `pagos` no existe y confirma que la app abre sin errores visibles.
5. **Profe · pantalla Cobros.**
   - Es una ruta nueva `#/cobros`. Se entra desde Inicio («Ver todos») y desde un acceso en Clientes. No agregues una pestaña nueva a la barra de abajo.
   - Lista a todos los alumnos activos ordenados así: vencidos, por confirmar, por vencer, al corriente y sin fecha.
   - Cada fila muestra estado, próximo pago, monto, «Sin correo» si aplica y el botón «Pagado» (o «Confirmar» si está por confirmar).
   - Al tocar la fila se abre una hoja para editar inicio y monto.
   - Arriba van los totales del mes: cobrado y por cobrar, solo si hay montos.
   - Comprobar: en demo puedes poner fecha y monto a Sofía, y aparece en el lugar correcto de la lista.
6. **Profe · «Pagado», deshacer e historial.**
   - «Pagado» crea un registro en `pagos` con `periodo = cobro_proximo`, recorre `cobro_proximo` un mes y limpia `pago_avisado`.
   - El aviso de confirmación ofrece «Deshacer». Además, en el historial se puede deshacer el último pago: borra ese registro y regresa `cobro_proximo`.
   - Comprobar: marcar y deshacer deja los datos exactamente como estaban.
7. **Profe · ficha del alumno.**
   - Sección «Mensualidad» en la pestaña Resumen.
   - Muestra estado, próximo pago, monto, botones «Pagado» y «Mandar recordatorio» (WhatsApp con el texto según el estado) y los últimos 6 pagos del historial.
   - Si no tiene fecha, muestra el botón «Configurar cobro».
   - Comprobar: el texto de WhatsApp sale bien en los 3 casos de la semilla.
8. **Profe · Inicio, Clientes y Ajustes.**
   - **Inicio:** tarjeta «Cobros» debajo de la tarjeta «Esta semana». Solo aparece si hay vencidos, pagos por confirmar o alumnos por vencer. Cada fila lleva WhatsApp en un toque y Pagado/Confirmar, y la tarjeta tiene «Ver todos».
   - **Clientes:** en las filas, una etiqueta pequeña «Vence en N d», «Pago vencido» o «Por confirmar».
   - **Ajustes:** campo «Datos para pagar» con un ejemplo de lo que puede escribir.
   - Comprobar: en demo, Inicio muestra a Carlos (vencido) y a Ana (por vencer) con sus botones funcionando.
9. **Alumno · Hoy y Perfil.**
   - **Hoy:** desde 5 días antes y mientras siga vencido, una tarjeta discreta con «Tu mensualidad{ de $monto} vence el …», los datos para pagar y un botón secundario «Ya pagué, avisar a mi profe».
   - Después de tocar el botón, la tarjeta dice «Avisaste a tu profe · esperando confirmación».
   - **Perfil:** fila «Mi mensualidad» que abre una hoja con próxima fecha, monto, datos para pagar e historial. El alumno no puede editar nada.
   - Comprobar: como Ana en demo se ve la tarjeta. Al tocar «Ya pagué», el profe la ve «Por confirmar» y la confirma.
10. **Revisar a tamaño celular (375×812)** todas las pantallas que tocaste.
    - Comprobar: ningún texto se corta mal, no hay desbordes y no hay errores en la consola.
11. **Publicar.**
    - Sube la versión de caché a `20261126a` en `index.html` y `sw.js`.
    - Haz commit y push a main. El mensaje de commit lleva la línea de atribución que te indique el sistema.
    - Comprobar: `git log -1` muestra el commit y el push terminó sin error.

## Terminado cuando
- [ ] `node pruebas/cobros.test.js` termina con todas las pruebas en verde.
- [ ] En demo como profe: Cobros calcula bien; Pagado y Deshacer regresan los datos al estado anterior; Inicio muestra solo vencidos, por confirmar y por vencer; el WhatsApp abre con el texto correcto.
- [ ] En demo como alumno: la tarjeta de Hoy y la fila de Perfil se ven, solo para leer. «Ya pagué» → el profe confirma.
- [ ] Simulando que el SQL no existe, la app no muestra errores.
- [ ] `supabase/pagos.sql` se puede repetir sin error y conserva todo lo que `mi_cliente()` ya devolvía.
- [ ] Está publicado (commit en main) con la versión `20261126a`.

## Si algo bloquea
Si es una decisión pequeña y reversible, decide y anótalo. Si cambia el alcance o el costo, o no se puede deshacer, pregúntale a Miguel. Si encuentras un hueco en el plan que cambia el resultado, para y pregunta.

## Entrega
- Código publicado y `supabase/pagos.sql` listo.
- `plan/INFORME-EJECUCION.md` con cada criterio (✅/⚠️/❌ y su prueba), las decisiones que tomaste, lo pendiente, sugerencias y la sección «el prompt no decía…».
- Al final, un mensaje para Miguel en lenguaje sencillo con:
  1. Los pasos exactos para correr el SQL en Supabase (dónde hacer clic).
  2. Qué tiene que probar con el profe.
  3. Lo que no pudiste comprobar (la base real).
