# Informe · Botón «Pedir ayuda» (apoyo psicológico)

Fecha: 2026-12-02 · Commit `0f3998b` en `main` · Caché `20261202a`

## Terminado cuando

| Criterio | | Prueba |
|---|---|---|
| `supabase/ayuda.sql` repetible y cumple las reglas; no toca otros SQL | ✅ | `pruebas/ayuda-sql.test.mjs` (PGlite, 13/13): corre dos veces seguidas, sin `equipo.sql` falla con «Falta correr primero supabase/equipo.sql» y no deja nada a medias, no cambia ninguna regla de otras tablas, solo existen las 4 reglas `p_ayuda_*` (ninguna de admin, ni después de volver a correr `admin-v7.sql`), `anon` no puede leer. El commit solo agrega `supabase/ayuda.sql`; ningún otro SQL cambió. |
| Demo: interruptor apagado → el alumno no ve nada; encendido → pide ayuda con y sin mensaje y ve «Ya pediste ayuda» | ✅ | Probado en `localhost:5178/?demo` a 375×812. Sin mensaje → «Listo. Tu profe te va a contactar pronto.»; al volver a abrir → «Ya pediste ayuda el 2 de diciembre. Tu profe te va a contactar.». Con mensaje → mismo flujo. Apagado en Ajustes → la tarjeta no aparece; encendido otra vez → vuelve. |
| Demo: el profe ve «Solicitudes de ayuda (1)», WhatsApp con el texto exacto, «Marcar como atendida» hace desaparecer la tarjeta y la 2.ª solicitud muestra «Ya había pedido ayuda el …» | ✅ | La tarjeta sale arriba de todo en Inicio. Enlace: `wa.me/?text=Hola Ana, vi tu solicitud de apoyo. ¿Cuándo te queda bien que platiquemos para agendar tu sesión?` (Ana no tiene teléfono en el demo; con teléfono va a `wa.me/52…`). Después de marcarla, la tarjeta desaparece; con la segunda solicitud sale «Ya había pedido ayuda el 2 de diciembre». |
| El miembro del equipo («Entrar como segundo profe», unido al equipo) ve las solicitudes y no ve el interruptor | ✅ | Se unió con el código del profe demo: `APP.equipo.rol = "miembro"`, ve la misma tarjeta, la marca como atendida y en Ajustes no aparece «Apoyo psicológico». |
| Con `pulso_simular_sin_ayuda` no aparece nada y no hay errores en consola | ✅ | Con una solicitud pendiente en los datos: el alumno no ve la tarjeta, ni el profe ni el miembro ven solicitudes, no hay interruptor. En la consola no hay errores, y el mensaje del alumno no aparece en ningún registro. |
| `plan/PRUEBA-AYUDA.sql` existe y cubre los 5 casos | ✅ | 12 filas (los 5 casos y 7 de más), todas «sí» / «no (bien)» en PGlite. No deja datos (cuentas, alumnos y solicitudes de prueba se borran solos). Si se afloja una regla a propósito, la prueba marca «MAL». |
| Pruebas de Node en verde, versión de caché subida, publicado en `main` | ✅ | `cobros.test.js` 54/54, `correos.test.js` 61/61. `index.html` y `sw.js` en `20261202a`. Push `cd04978..0f3998b`. |

**No se pudo comprobar aquí:** la base real de Supabase. `ayuda.sql` y la prueba de permisos solo corrieron en PGlite, que imita a Supabase. Eso lo cubren los pasos de abajo.

## Cómo funciona por dentro
- **Base de datos:** una casilla nueva por profe («Apoyo psicológico», apagada al principio) y una tabla de solicitudes (alumno, profe, mensaje opcional, fecha, atendida o no).
- **Permisos (la parte importante):** el alumno solo puede crear solicitudes a su nombre, para su profe y si ese profe encendió el apoyo; solo ve las suyas. El profe y su equipo ven las de sus alumnos y solo pueden marcarlas como atendidas: no pueden reescribir el mensaje. El administrador tampoco las ve.
- **App del alumno:** una tarjeta discreta al final de su Inicio abre una hoja con el mensaje opcional y el botón.
- **App del profe:** si hay solicitudes pendientes, sale una tarjeta arriba en Inicio con WhatsApp y «Marcar como atendida». El interruptor está en Ajustes › Alumnos.
- Si el SQL todavía no se corre, la app no muestra nada de esto.

## Decisiones que tomé yo
- **Permisos por columna:** al crear, el alumno solo puede llenar profe, alumno y mensaje. Al editar, solo se puede cambiar «atendida» y su fecha. Así nadie reescribe el mensaje de un alumno, ni el alumno puede marcar la suya como atendida.
- **Mensaje de hasta 1000 caracteres** (límite en la base y en el campo).
- **Si el profe apaga el interruptor**, las solicitudes pendientes le siguen apareciendo hasta que las atienda (que no se pierda ninguna).
- **Tarjeta del alumno al final de su Inicio** (el plan pedía «discreta»). La del profe va **arriba de todo**: es lo más delicado.
- **El interruptor va en Ajustes bajo «Alumnos»**, fuera del grupo de Cobros, para que se vea aunque los cobros no estén configurados.
- **Si el admin entra a la cuenta de un alumno**, la tarjeta no se muestra (el envío fallaría porque el admin no es ese alumno).
- **Fecha como «2 de diciembre»** (`UI.diaMes`), porque `UI.fecha` dice «Hoy» y la frase quedaba «el Hoy».
- **A 375 px**, los dos botones de cada solicitud van uno debajo del otro (lado a lado se salían de la tarjeta).

## Pendiente
- Que Miguel corra `ayuda.sql` y la prueba en Supabase (pasos abajo).

## Sugerencias (fuera del plan, no hechas)
- Avisar al profe por correo o notificación cuando llega una solicitud: hoy solo la ve al abrir la app.
- Línea de emergencia en la hoja del alumno, por si alguien está en crisis (Miguel la descartó por ahora).

## El prompt no decía…
- Dónde va la tarjeta del alumno dentro de Inicio ni en qué grupo de Ajustes va el interruptor: lo decidí (ver arriba).
- Qué pasa con las pendientes si el profe apaga el interruptor: siguen visibles.

## Pasos de Miguel
1. **Pegar el SQL:** Supabase › SQL Editor › New query › pega todo `supabase/ayuda.sql` › Run. Debe decir «Success». (Necesita que antes se haya corrido `equipo.sql`, que ya está.)
2. **Probar los permisos:** New query › pega todo `plan/PRUEBA-AYUDA.sql` › Run. Salen 12 filas: todas deben decir «sí» o «no (bien)». Si alguna dice «MAL» o «error», **no enciendas el apoyo** y avísame con una captura. La prueba no deja datos ni toca a Jorge, a Aimeé ni a ningún alumno.
3. **Encender el apoyo para Jorge:** entra a Pulso con tu cuenta › Ajustes › Panel de administrador › abre a Jorge › «Entrar como entrenador» › Ajustes › Alumnos › enciende «Apoyo psicológico» › sal de su cuenta. (Jorge también lo puede encender él mismo desde su Ajustes.)
4. **Comprobar:** desde la cuenta de un alumno de Jorge, o pidiéndole a uno, debe verse «¿No te sientes bien?» al final de su Inicio. Si mandas una solicitud de prueba, Jorge y Aimeé la ven arriba en su Inicio; márquenla como atendida. Ojo: como admin no verás las solicitudes al entrar a la cuenta de Jorge, porque así se decidió (menos gente con acceso).
