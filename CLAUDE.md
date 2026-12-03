# Pulso · instrucciones del proyecto

## Qué es
PWA para entrenadores (hoy, un profe de judo con ~30 alumnos) y sus alumnos: rutinas por bloques, dietas, progreso, **cobro de mensualidades** y correos de recordatorio. Miguel (dueño, no programa) la quiere vender a más profes. Todo gratis: GitHub Pages + Supabase (plan free) + Gmail con Apps Script.

- **App en vivo:** https://m1guelmartineztlapa-cmd.github.io/pulso/ (repo público `m1guelmartineztlapa-cmd/pulso`, rama `main`, carpeta `docs/`).
- **Hacer push a `main` = publicar en vivo** en 1-2 minutos. Miguel ya aprobó los push a main para este proyecto.

## Cómo está armada
- `docs/` — la app: HTML + CSS + JavaScript simple, **sin compilar ni dependencias**. Scripts clásicos con `defer`, router por hash: `VISTAS[rol][ruta](params)`.
  - `js/config.js` URL y llave pública (publishable) de Supabase; es pública por diseño.
  - `js/db.js` capa de datos con dos motores de la misma forma: Supabase y **demo** (localStorage, datos semilla de Ana, Carlos y Sofía). `DB.sel/uno/ins/upd/del/rpc`, `DB.hoyISO`, `DB.cobrosListos()`.
  - `js/ui.js` componentes (`UI.hoja`, `UI.aviso`, `UI.fecha`, `UI.tabbar`, `UI.avatarCli`…). `js/app.js` sesión, roles, rutas, `APP.recargar()` / `APP.recargarEnSitio()`.
  - `js/entrenador.js` vistas del profe y del admin (incluye Cobros). `js/cliente.js` vistas del alumno. `js/alimentacion.js` dietas. `js/cobros.js` lógica pura de mensualidades (también corre en Node). `js/pulido.js` gestos tipo iPhone.
  - `css/estilos.css` tema oscuro grafito. Los estilos nuevos van **al final**, en un bloque comentado.
  - `sw.js` service worker con lista `BASE` de archivos en caché.
- `supabase/` — SQL que **Miguel pega a mano** en Supabase › SQL Editor (Claude no tiene acceso). `esquema.sql` base; los demás son añadidos (admin, alimentación, fotos, `pagos.sql`, `recordatorios.sql`, `equipo.sql`, `equipo-admin.sql`).
- **Equipo:** varios profes con los mismos alumnos (`equipo_miembros`, `es_mi_equipo()`, políticas `p_equipo_*`). El miembro trabaja con el `entrenador_id` del dueño vía `window.__suplanta`. `entrenadores.correos_auto` apaga los correos de un profe. En uso: el profe de judo (dueño) y su pareja (miembro). Correos encendidos (decisión 2026-12-01: correo al alumno 5 días antes y el profe manda WhatsApp el día del pago). Por ahora la app es casi a medida para este profe; lo de vender a más profes se revisa después. Para probar permisos como otro usuario sin su contraseña: en el SQL Editor, `set_config('request.jwt.claims', …)` + `set_config('role','authenticated', true)`.
- `apps-script/` — programa de Google que manda los correos diarios desde el Gmail de Pulso. Miguel lo pega en script.google.com (guía en `plan/GUIA-CORREOS.md`).
- `pruebas/` — pruebas en Node sin dependencias: `cobros.test.js` (fechas y estados) y `correos.test.js` (Apps Script simulado; también guarda ejemplos HTML en `pruebas/salida/`).
- `plan/` — planes, prompts e informes de trabajo (`INFORME-EJECUCION.md` tiene el historial de decisiones de cobros).
- `replica/` — material de referencia, ignorado por git.

Roles: `entrenador`, `cliente` (alumno) y `admin` (Miguel; puede entrar a cualquier cuenta para mantenimiento).

## Probar
- **Servidor local:** `python -m http.server 5178 --directory docs` (en segundo plano) y abrir `http://localhost:5178/?demo`. `preview_start pulso` no funciona porque `launch.json` está en `docs/.claude/`, no en la raíz.
- **Modo demo:** `?demo` en la dirección; botones «Entrar como entrenador / alumno / segundo profe / administrador» (el panel de admin del demo arma sus números con los datos del demo; las visitas son de ejemplo). Para cambiar de rol: `await APP.salir()`. «Reiniciar» en la banda amarilla vuelve a los datos semilla.
- **Simular que falta el SQL de cobros:** `localStorage.setItem("pulso_simular_sin_pagos","1")` y recargar (la app debe ocultar lo de cobros sin errores).
- **Antes de recargar tras un cambio:** borrar el service worker y las cachés, o pedir los archivos con `fetch(url, {cache:"reload"})`.
- **Revisar a 375×812** (celular). El navegador de pruebas tiene «reducir movimiento» activo, así que no se ven animaciones.
- **Pruebas de Node:** `node pruebas/cobros.test.js` y `node pruebas/correos.test.js`. Deben quedar en verde antes de publicar.
- Lo que no se puede probar aquí (base real de Supabase, Gmail real) se dice tal cual y se le deja a Miguel con pasos.

## Publicar (cada cambio en `docs/`)
1. Subir la **versión de caché** en `docs/index.html` (todos los `?v=`) **y** en `docs/sw.js` (`VERSION` y la lista `BASE`). Formato: fecha + letra, por ejemplo `20261127c`. Si no se sube, los celulares siguen con la versión vieja.
2. Todo archivo nuevo de `docs/` va en `index.html` y en la lista `BASE` de `sw.js`.
3. Commit con la línea de atribución que indique el sistema y `git push origin main`.

## Reglas
- **SQL siempre repetible:** `if not exists`, `drop policy if exists` antes de `create policy`, `on conflict do nothing`, todo entre `begin; … commit;`. Para cambiar las columnas que devuelve una función (por ejemplo `mi_cliente()`): `drop function` + `create function`, **conservando todos los campos y el `grant`**; si sale mal, los alumnos no pueden entrar.
- **La app no debe romperse si Miguel aún no corrió un SQL nuevo:** atrapar el error y ocultar la sección (patrón `DB.cobrosListos()`).
- **Ojo:** `equipo.sql` reemplaza `recordatorios_del_dia()` (filtro `correos_auto`). Si se vuelve a correr `recordatorios.sql`, hay que correr `equipo.sql` después.
- **Ojo:** volver a correr `esquema.sql` completo borra **todas** las políticas `p_*` (incluidas las de admin, `pagos` y `avisos_enviados`). Después hay que volver a correr los SQL añadidos.
- **Nunca** usar ni pedir la llave secreta (service_role) de Supabase, ni poner en el repo correos reales, claves (`TOKEN` de los correos) o datos personales: el repo es público.
- No cambiar la paleta ni el estilo. Imitar los componentes existentes: `tarjeta`, `lista` / `item`, `UI.hoja`, chips, `titulo-sec`, `aviso-card`.
- Todo el texto visible en **español neutro**, sin jerga.
- Para cambios grandes (varias partes o decisiones abiertas) usar la skill `planificar`: se planifica en `plan/` y se ejecuta en otra sesión.

## Cobros (resumen)
- El profe marca los pagos (`Pagado` / `Confirmar`). El alumno solo avisa «Ya pagué» (`pago_avisado`), que no cuenta hasta que el profe confirma.
- Mensual, el mismo día que `cobro_inicio`, anclado al día original (31 → 30 abr → 31 may). Sin `cobro_inicio` no hay cobro. Los alumnos pausados quedan fuera.
- Estados: al corriente (> 5 días), por vencer (0-5), vencido (fecha pasada), por confirmar (avisó que pagó).
- Datos: `clientes.cobro_inicio / cobro_monto / cobro_proximo / pago_avisado`, `entrenadores.datos_pago`, tabla `pagos`. Correos: `config_privada` (clave, sin acceso por la API), `avisos_enviados`, `recordatorios_del_dia()`, `marcar_aviso()`, `correos_activos()`.
- Reglas de fechas y textos en `docs/js/cobros.js` (`siguienteVencimiento`, `primerCobro`, `estadoCobro`, `textoWhatsApp`). Si se cambian, cambiar también `apps-script/Plantillas.gs` y las pruebas.
