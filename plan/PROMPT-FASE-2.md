# Cobro de mensualidades — Ejecución fase 2 (correos automáticos)

## Objetivo
Que Pulso mande solo, cada mañana:
- al alumno, un correo de recordatorio cuando faltan 5 días o menos para su mensualidad;
- al profe, un correo con sus alumnos vencidos o por confirmar, cada uno con su botón de WhatsApp.

Todo es gratis: lo envía un Gmail de Pulso con Google Apps Script. Tú dejas todo programado y probado; Miguel solo instala siguiendo una guía.

## Contexto
- **Plan aprobado:** `C:\Users\m1gue\claude\proyectos\pulso\plan\PLAN.md`. Si algo choca, manda el plan.
- **Fase 1 ya hecha:** léela en `plan/INFORME-EJECUCION.md`, `supabase/pagos.sql` y `docs/js/cobros.js`.
  - Columnas en `clientes`: `cobro_inicio`, `cobro_monto`, `cobro_proximo`, `pago_avisado`.
  - Columna en `entrenadores`: `datos_pago`.
  - Tabla `pagos`.
  - Textos de WhatsApp en `textoWhatsApp`.
  - Si los nombres reales son distintos, usa los reales.
- **Proyecto:**
  - Carpeta `C:\Users\m1gue\claude\proyectos\pulso`.
  - La app web vive en `docs/` y se publica con GitHub Pages (repo público `m1guelmartineztlapa-cmd/pulso`). Los push a main ya están aprobados.
  - Supabase: tú no tienes acceso. Miguel corre el SQL en SQL Editor. Patrones de SQL: `supabase/esquema.sql` y `supabase/admin-v7.sql`.
  - La URL de Supabase y la llave pública (anon) están en `docs/js/config.js`. La llave anon es pública y se puede usar.
- **Zona horaria:** México, `America/Mexico_City`.
- Usa la skill `planificar`, camino Ejecutar.

## Decisiones cerradas
- **Correo al alumno:** uno solo por cada fecha de vencimiento.
  - Se manda el primer día en que faltan 5 días o menos y la fecha todavía no pasa. Así, si un día el programa no corre, el correo sale al día siguiente.
  - No se manda si el alumno ya avisó que pagó (`pago_avisado`), si está inactivo, si no tiene fecha de cobro o si no tiene correo.
- **Correo del alumno:** el de su cuenta (`auth.users.email` mediante `clientes.user_id`). Si no tiene cuenta, `clientes.email`.
- **Correo al profe:** como máximo uno al día, y solo si tiene alumnos vencidos o por confirmar.
  - Cada alumno lleva un botón «Mandar WhatsApp», un enlace `https://wa.me/<tel>?text=...` con el texto de vencido de la fase 1. Si el alumno no tiene teléfono, usa `https://wa.me/?text=...`.
  - El correo trae un botón «Abrir Cobros» a `https://m1guelmartineztlapa-cmd.github.io/pulso/#/cobros`.
- **Remitente:** el nombre visible es «<marca del profe> · Pulso». `replyTo` es el correo del profe (`auth.users.email` de su `entrenador_id`).
- **Seguridad:**
  - Apps Script entra con la llave anon y además con una clave propia larga, guardada en una tabla que la API no puede leer.
  - Las funciones son `security definer`, revisan esa clave y rechazan si no coincide.
  - Nunca se usa la llave secreta de Supabase.
- **Para no repetir:** una tabla registra cada aviso enviado (tipo, referencia, clave) con restricción `unique`.
- **Textos:** español neutro, amables, sin jerga. En el correo del alumno van monto (si hay), fecha y «Datos para pagar» del profe (si hay).

## Restricciones
- No toques la app web (`docs/`), salvo una sola línea en la pantalla Cobros: «Pulso le manda un correo a cada alumno 5 días antes. Si se vence, te avisamos por correo.» Muéstrala solo si existe la configuración, o siempre si no hay manera de saberlo; tú decides y lo anotas.
- No crees cuentas, no inicies sesión en Google, no corras SQL en Supabase y no pidas llaves a Miguel.
- No pongas la clave del programa ni ningún correo real en el repo.
- No agregues WhatsApp automático, notificaciones push ni dominio.

## Pasos
1. **`supabase/recordatorios.sql`**, que se pueda correr varias veces sin error.
   - Tabla `config_privada(clave text primary key, valor text)` con RLS activado y **sin** políticas. Inserta `recordatorios_token` con `encode(gen_random_bytes(24),'hex')` solo si no existe.
   - Tabla `avisos_enviados(id, tipo text, ref uuid, clave text, creado timestamptz default now(), unique(tipo, ref, clave))` con RLS y solo la política de admin.
   - Función `recordatorios_del_dia(p_token text) returns json`:
     - Calcula hoy con la hora de México.
     - Devuelve `{ alumnos: [...], profes: [...] }`, con solo lo necesario para escribir los correos.
     - Excluye lo que ya está en `avisos_enviados`: para alumnos, `tipo='alumno'`, `ref=cliente_id`, `clave=cobro_proximo`; para profes, `tipo='profe'`, `ref=entrenador_id`, `clave=hoy`.
   - Función `marcar_aviso(p_token, p_tipo, p_ref, p_clave)`.
   - `grant execute` a `anon` de esas dos funciones. Las dos rechazan si la clave no coincide.
   - Al final, una consulta comentada para que Miguel copie su clave: `select valor from config_privada where clave='recordatorios_token';`.
   - Comprobar: revisa línea por línea que se puede repetir y que sin la clave correcta no sale ningún dato. En el informe explica por qué la API no puede leer `config_privada`.
2. **`apps-script/`**, con `Codigo.gs`, `Plantillas.gs` y `appsscript.json`.
   - En `appsscript.json`: `timeZone` `America/Mexico_City` y los permisos mínimos (enviar correo y fetch externo).
   - Configuración en Propiedades del script: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `TOKEN`.
   - Funciones:
     - **`enviarRecordatorios()`:**
       - Llama al RPC.
       - Revisa `MailApp.getRemainingDailyQuota()` y para (con un registro en el log) si se acaba el cupo.
       - Manda cada correo con `MailApp.sendEmail({to, subject, htmlBody, body, name, replyTo})`.
       - Llama a `marcar_aviso` **después** de cada envío exitoso.
       - Atrapa los errores de cada correo sin detener los demás.
       - Al final escribe un resumen en el log.
     - **`probarCorreo()`:** manda a la cuenta dueña del script un ejemplo de cada correo, con datos falsos y sin tocar Supabase.
     - **`probarConexion()`:** llama al RPC y muestra en el log cuántos correos saldrían hoy, sin enviar nada.
     - **`instalarDisparador()`:** borra los disparadores anteriores y crea uno diario entre 8 y 9 am.
   - **Plantillas HTML** con estilos en línea, legibles en el celular y con colores de Pulso (fondo claro para que se lean bien en Gmail; azul `#3B7BFF`).
     - Asunto del alumno: «Tu mensualidad vence el {día} {fecha}».
     - Asunto del profe: «{N} alumnos con pago pendiente · Pulso».
   - Comprobar: el código no usa nada que Apps Script no tenga.
3. **Pruebas en Node: `pruebas/correos.test.js`.**
   - Carga los `.gs` con `vm` y simula `MailApp`, `UrlFetchApp`, `PropertiesService`, `Session` y `Logger`.
   - Casos:
     - Un alumno con monto y datos de pago.
     - Un alumno sin monto.
     - Un profe con 3 vencidos (enlaces wa.me bien codificados).
     - Un fallo de envío en el segundo correo: no se marca y los demás sí salen.
     - Cupo agotado.
     - Respuesta vacía.
   - Comprobar: `node pruebas/correos.test.js` sale todo en verde.
4. **Guía para Miguel: `plan/GUIA-CORREOS.md`.** Lenguaje sencillo, pasos numerados y qué debe ver en cada paso:
   1. Correr `supabase/recordatorios.sql` y copiar la clave.
   2. Crear un Gmail para Pulso (sugiere un nombre) y entrar a script.google.com.
   3. Crear el proyecto y pegar los archivos (incluido cómo mostrar `appsscript.json`).
   4. Poner las 3 propiedades. La URL y la llave anon se copian de `docs/js/config.js`.
   5. Correr `probarCorreo` y aceptar los permisos. Explica la pantalla de «Google no verificó esta app» y por qué es segura aquí.
   6. Correr `probarConexion`.
   7. Correr `instalarDisparador`.
   8. Cómo ver si funcionó cada mañana (Ejecuciones) y qué hacer si llega a spam.
   - Comprobar: alguien que no programa puede seguirla sin preguntar.
5. **La línea en Cobros.** Sube la versión de caché (fecha de hoy + letra) en `docs/index.html` y `docs/sw.js`. Haz commit y push a main con la línea de atribución que te indique el sistema.
   - Comprobar: el push terminó sin error y en `/?demo` la línea se ve sin errores en la consola.

## Terminado cuando
- [ ] `node pruebas/correos.test.js` y `node pruebas/cobros.test.js` en verde.
- [ ] `supabase/recordatorios.sql` se puede repetir, no deja leer la clave por la API y sin clave no entrega datos (argumentado en el informe).
- [ ] Los correos de ejemplo de `probarCorreo` están guardados como HTML en `pruebas/salida/` para que Miguel los vea en el navegador.
- [ ] `plan/GUIA-CORREOS.md` completa.
- [ ] Commit en main.

## Si algo bloquea
Si es una decisión pequeña y reversible, decide y anótalo. Si cambia el alcance o el costo, o no se puede deshacer, pregunta. Si hay un hueco del plan que cambie el resultado, para y pregunta.

## Entrega
- Archivos de arriba.
- Añade la fase 2 a `plan/INFORME-EJECUCION.md`: criterios con ✅/⚠️/❌ y su prueba, decisiones, pendientes, sugerencias y «el prompt no decía…».
- Mensaje final para Miguel: qué le toca (resumen de la guía) y qué no se pudo comprobar sin su Gmail y su Supabase.
