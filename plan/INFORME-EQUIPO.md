# Informe de ejecución · Equipo + interruptor de correos

Fecha: 2026-12-01 · Plan: `plan/PLAN-EQUIPO.md` · Prompt: `plan/PROMPT-EQUIPO.md`

## Criterios de «Terminado cuando»

| Criterio | Estado | Prueba |
|---|---|---|
| `supabase/equipo.sql` existe, es repetible y cumple las reglas; ninguna política existente cambió | ✅ | Corrido **dos veces seguidas** en un Postgres local (PGlite) que imita Supabase, encima de los SQL reales del repo: sin errores. Se comparó `pg_policies` antes/después: ninguna regla que no sea `p_equipo_*` cambió (17 nuevas: 11 tablas + 6 de archivos). `git diff supabase/` solo muestra el archivo nuevo. Si falta `recordatorios.sql` falla con «Falta correr primero supabase/recordatorios.sql». |
| En demo: el dueño invita, el segundo profe acepta y ve los mismos alumnos; crea un alumno y una rutina y el dueño los ve; marca un pago y el dueño lo ve en Cobros | ✅ | Navegador a 375×812, con clics reales: Ajustes › Invitar (enlace `?demo&equipo=…`), «Entrar como segundo profe», «Unirme al equipo», creó «Luis Equipo» con el formulario, creó «Core y abdomen» desde plantilla, «Pagado» a Carlos. Como dueño: 4 alumnos (incluye Luis), 3 rutinas (incluye Core), pago de Carlos registrado y en «Al corriente». |
| En demo: el miembro no ve Invitar, Quitar, Nuevo código, marca, logo, datos de pago ni interruptor; puede salir y vuelve a su cuenta | ✅ | Ajustes del miembro: los 8 elementos ausentes (comprobado en el DOM y en captura); solo ve «Eres parte del equipo de Profe Demo» + «Salir del equipo». Al salir: rol entrenador, su fila propia «Profe Dos», 0 alumnos. En Cobros tampoco ve la tarjeta «Agrega tus datos para pagar». |
| Una cuenta con alumnos propios no se une: mensaje claro (demo y SQL) | ✅ | Demo: el segundo profe con un alumno propio → «Tu cuenta ya tiene alumnos propios y no se puede unir a otro equipo. Usa una cuenta sin alumnos.» SQL: mismo mensaje en PGlite. También se rechazan: cuenta de alumno, el dueño con su propio enlace, código inventado, código viejo, cuenta que ya está en otro equipo. |
| Con `correos_auto = false`, `recordatorios_del_dia()` no incluye a ese equipo en `alumnos` ni en `profes`, y la línea de Cobros no aparece | ✅ | SQL en PGlite: encendido → Ana en `alumnos` y el dueño en `profes`; apagado → ninguno de los dos. Misma forma de salida (mismas llaves). Demo: apagar el interruptor guarda `false` y la línea desaparece de Cobros; encender la vuelve a mostrar. |
| Sin el SQL nuevo, la app funciona igual que hoy y sin errores en consola | ✅ | Bandera `pulso_simular_sin_equipo` (y también con `pulso_simular_sin_pagos`), recargando: Equipo y el interruptor ocultos, todo lo demás igual; consola sin errores. |
| `node pruebas/cobros.test.js` y `node pruebas/correos.test.js` en verde | ✅ | 54 bien / 0 mal y 61 bien / 0 mal. |
| Revisado a 375×812, versión de caché subida, publicado en `main` | ✅ / ⚠️ | 375×812 revisado con capturas (Ajustes del dueño y del miembro, hoja de invitación, entrada con invitación, confirmación, error). Versión `20261201a` en `index.html` (10) y `sw.js`. Publicado: ver commit. ⚠️ La comprobación de que la app en vivo carga la versión nueva se hace tras el push (ver «Publicación» abajo). |
| `plan/PASOS-EQUIPO-MIGUEL.md` completo (a-e) | ✅ | SQL y orden; cómo ver Activadores/Ejecuciones; apagar correos (él o admin); invitar a la novia; 12 pruebas con dos cuentas. |

### Lo que NO se pudo probar aquí
- **Supabase real**: las reglas se probaron en PGlite (Postgres real que corre dentro de Node) con una imitación de `auth.uid()`, roles `anon`/`authenticated` y `storage.objects`. Supabase real puede diferir en detalles de Storage (por ejemplo, cómo su API inserta archivos). Lo cubren las pruebas 2-5 de `PASOS-EQUIPO-MIGUEL.md`.
- **Gmail real / Apps Script**: no se tocó. El filtro está en la función SQL, que se probó.
- **Sesión real con correo y contraseña** (crear cuenta desde el enlace con confirmación por correo): en demo no hay contraseñas.

## Paso 1 · Inventario (tablas, archivos y funciones que comparan con `auth.uid()`)

| Elemento | ¿Necesita cambio? | Qué se hizo |
|---|---|---|
| `entrenadores` (`id = auth.uid()`) | Sí, solo lectura | `p_equipo_ent_ver`: el miembro **lee** la fila del dueño. Sin update/delete (comprobado). |
| `clientes`, `ejercicios`, `rutinas`, `asignaciones`, `sesiones`, `medidas` | Sí | `p_equipo_todo` (todo, con `es_mi_equipo(entrenador_id)`). |
| `planes_alim`, `asig_alim`, `registro_alim` (opcionales) | Sí | Igual, solo si la tabla existe (`to_regclass`). |
| `pagos` | Sí | `p_equipo_todo` + revisa que el alumno sea de ese mismo entrenador (igual que `p_pag_ent`). |
| `ia_uso` | No | El miembro usa su propio cupo diario de IA (su fila de entrenador). |
| `avisos_enviados`, `config_privada`, `admins`, `accesos` | No | No son del profe. |
| Storage `logos/<id>/` (logo, fotos de ejercicios y de platillos) | Sí, subir | `p_equipo_logos_subir`. No puede **cambiar** el logo de la marca porque no puede guardar `logo_url` en la fila del dueño. |
| Storage `fotos/<id>/` | Sí | ver, subir y borrar. |
| Storage `videos/<id>/` | Sí | subir y borrar. |
| `mi_cliente()`, `mi_cliente_id()`, `mi_entrenador_de_cliente()`, `invitacion()`, `reclamar_invitacion()`, `cambiar_mi_foto()`, `avisar_pago()` | No | Son del alumno. |
| `usar_ia()` | No | Cuenta por usuario; el miembro tiene su fila de entrenador. |
| `registrar_acceso()`, `es_admin()`, `admin_resumen()` | No | |
| `recordatorios_del_dia()` | Sí | Filtro `e.correos_auto` en `alumnos` y `profes`; misma firma y salida. |
| `correos_activos()`, `marcar_aviso()` | No | |
| `supabase/functions/ia/index.ts` | No | Exige que quien llama tenga fila en `entrenadores`: la novia la tiene, y `unirme_al_equipo` la crea si faltara. |
| App: `db.js` lista de tablas al insertar con `__suplanta` | Sí | Ahora una sola lista `TABLAS_ENT` con las 10 tablas que llevan `entrenador_id` (antes faltaban sesiones, medidas y registro_alim; la app ya pasaba el id a mano, así que no había fallo). |

## Paso 3 · Valores por defecto la primera vez
- `correos_auto` se crea en `true` para todos: para los profes actuales no cambia nada (comprobado en PGlite).
- `codigo_equipo` queda vacío; se crea solo cuando el dueño abre Ajustes (`mi_equipo()`). Vacío no rompe nada: `equipo_por_codigo`/`unirme_al_equipo` exigen 8+ caracteres, y el índice único ignora los vacíos.

## Decisiones que tomé
- **Demo:** botón «Entrar como segundo profe» (`profe2@demo`, cuenta vacía «Profe Dos»). Es lo más simple: no hay que recordar ninguna dirección.
- **Bandera de prueba:** `localStorage.pulso_simular_sin_equipo = "1"`. Con `pulso_simular_sin_pagos` también se simula sin equipo (porque `equipo.sql` exige `pagos.sql`).
- **Función extra `equipo_por_codigo(p_codigo)`** (no estaba en la lista del prompt): hace falta para mostrar «¿Unirte al equipo de X?» antes de unirse. Solo da nombre, marca, logo y color (como la `invitacion()` de alumnos, también sin sesión). Nunca correos.
- **Función extra `mi_equipo_id()`**: las reglas de archivos necesitan el id del dueño como texto; con `es_mi_equipo()` habría que convertir la carpeta a uuid y una ruta rara rompería la consulta.
- **Sin sesión + enlace:** después de entrar o crear la cuenta también se pide confirmar «¿Unirte…?» (un toque más, pero queda claro qué pasa). El código se guarda en el celular hasta usarlo o tocar «Ahora no».
- **El enlace** es `…/pulso/?equipo=<código>` (en demo `?demo&equipo=`). La app lo quita de la dirección al abrir.
- **El miembro ve su propio nombre** en «Hola, …» (antes salía el del dueño).
- **Mensajes de WhatsApp a alumnos** que manda el miembro siguen incluyendo los datos de pago del dueño: es justo lo que necesita para cobrar, y los alumnos ya los ven. Lo que se oculta es la sección de Ajustes donde se editan.
- **Sin estilos nuevos:** se reutilizó `tarjeta`, `lista`/`item`, `aviso-card`, `UI.hoja`, `UI.confirmar` y el interruptor `.switch` que ya existía.
- **`unirme_al_equipo` también rechaza** cuentas de alumno y cuentas que ya tienen miembros (si no, sus miembros quedarían apuntando a una cuenta vacía).
- **En el demo**, cambiar la fila de otro entrenador da «No tienes permiso…», igual que la base real.
- **Prueba SQL guardada** en `pruebas/equipo-sql.test.mjs` (opcional; necesita PGlite instalado fuera del repo, instrucciones en el archivo). Las pruebas obligatorias siguen sin dependencias.

## Pendiente
- Pasos de Miguel: correr `equipo.sql`, apagar correos del profe, invitar a la novia y las 12 pruebas (`PASOS-EQUIPO-MIGUEL.md`).

## Sugerencias (fuera del plan)
- El dueño no recibe aviso cuando alguien se une; podría salir un aviso en Inicio.
- Si los dos profes editan la misma rutina a la vez, gana el último que guarda. Con dos personas es raro, pero conviene saberlo.
- El correo diario de vencidos solo va al dueño; si algún cliente lo pide, se podría mandar también a los miembros.
- El panel de admin no muestra quién está en qué equipo.

## El prompt no decía…
- Cómo mostrar el nombre del dueño antes de unirse → función `equipo_por_codigo`.
- Qué pasa si una cuenta de **alumno** abre el enlace → se le dice que es para otro profe y no se une.
- Qué saludo ve el miembro en Inicio → su propio nombre.
- Que la carpeta `logos` también guarda fotos de ejercicios y platillos → el miembro necesita poder subir ahí.
