# Plan · Equipo (dos o más profes con los mismos alumnos) + interruptor de correos

Fecha: 2026-12-01

## Objetivo
Que el profe de judo y su novia, que llevan el lugar juntos, manejen **los mismos alumnos** desde sus propias cuentas. Y que el profe pueda **apagar los correos automáticos**: él manda los recordatorios por WhatsApp. Las dos cosas quedan listas para vender Pulso a academias con varios profes.

## Incluye
- **Equipo:** el dueño de la cuenta (el profe) invita a otro profe con un enlace por WhatsApp desde Ajustes. El invitado entra con su propia cuenta y ve y maneja todo lo del dueño: alumnos, rutinas, ejercicios, dietas, progreso, sesiones, fotos y cobros.
- Solo el dueño puede invitar, quitar miembros, cambiar el código de invitación, la marca y los datos de pago y el interruptor de correos. El invitado ve «Eres parte del equipo de X» y puede salir del equipo.
- La novia ya tiene una cuenta de entrenador sin alumnos: al aceptar la invitación, la app abre el equipo en lugar de su cuenta vacía. Si una cuenta que se une **sí tiene alumnos**, se rechaza con un mensaje claro.
- **Interruptor «Correos automáticos»** en Ajustes › Cobros (solo el dueño). Encendido por defecto. Apagado = ni el correo al alumno ni el correo diario al profe. El filtro va en `recordatorios_del_dia()` (SQL), así que **no hay que volver a pegar el Apps Script**.
- La línea «Pulso le manda un correo…» de Cobros solo aparece si los correos están encendidos para ese equipo.

## Fuera
- Juntar los alumnos de dos cuentas que ya tienen alumnos.
- Registro de «quién hizo qué» y permisos más finos (por ejemplo, un profe sin cobros).
- Un profe en varios equipos a la vez (uno como máximo).
- Quitar el sistema de correos (se queda para futuros clientes).

## Decisiones
- Modelo: tabla `equipo_miembros (entrenador_id, user_id)` y columna `entrenadores.codigo_equipo`. Los datos siguen guardados bajo el `entrenador_id` del dueño, así que no se mueve ningún dato. (decidido por Claude)
- Permisos: se **agregan** políticas `p_equipo_*` con una función `es_mi_equipo(entrenador_id)` en cada tabla con `entrenador_id` y en storage (logos, fotos y videos), con el mismo patrón que `p_admin_todo` de `admin-v7.sql`. No se cambia ninguna política existente, para no romper lo que ya funciona. (decidido por Claude)
- En la app, el miembro trabaja con el `entrenador_id` del dueño, reutilizando el mecanismo del admin (`window.__suplanta`), que pone el `entrenador_id` correcto al guardar. (decidido por Claude)
- Un solo interruptor para los dos correos, porque el profe pidió «nada de correos». (decidido por Claude)
- Los alumnos siguen viendo la misma marca: no cambia nada para ellos.
- Si el SQL nuevo no se ha corrido, la app oculta Equipo y el interruptor sin errores (patrón `DB.cobrosListos()`).

## Riesgos
- **Permisos mal puestos (riesgo alto):** el invitado podría no ver algo, o ver datos de otro profe. Para reducirlo: políticas solo aditivas, función `security definer` revisada, y prueba con dos cuentas reales que hace Miguel siguiendo una lista de pasos.
- Volver a correr `esquema.sql` borra las políticas `p_*`, también las `p_equipo_*`. Hay que volver a correr `equipo.sql`, igual que los demás SQL añadidos.
- Desde aquí no se puede probar Supabase real. En el modo demo sí se prueba el flujo completo.
- Hay que revisar la función de IA (`supabase/functions/ia`) y cualquier `rpc` que compare con `auth.uid()`, para que el invitado no reciba «sin permiso».

## Fases
Una sola sesión de ejecución, en dos partes que se entregan juntas:
1. Interruptor de correos (SQL + Ajustes › Cobros + línea de Cobros).
2. Equipo (SQL + detección de rol + Ajustes › Equipo + invitación + salir y quitar + demo).

## Terminado cuando
- [ ] `supabase/equipo.sql` es repetible (begin/commit, if not exists, drop policy if exists), incluye el interruptor y conserva campos y grants de toda función que cambie.
- [ ] En demo: el dueño invita, el segundo profe acepta y ve los mismos alumnos; crea un alumno y una rutina y los dos los ven; marca un pago y el dueño lo ve.
- [ ] En demo: el invitado no ve Invitar, Quitar, la marca, los datos de pago ni el interruptor; puede salir del equipo y vuelve a su cuenta vacía.
- [ ] Una cuenta con alumnos no se puede unir: sale un mensaje claro.
- [ ] Con el interruptor apagado, `recordatorios_del_dia()` no devuelve alumnos ni al profe de ese equipo (revisado en el SQL y con `pruebas/correos.test.js` si aplica), y la línea de correos de Cobros no aparece.
- [ ] Simulando que falta el SQL nuevo, la app no muestra errores y oculta Equipo y el interruptor.
- [ ] `node pruebas/cobros.test.js` y `node pruebas/correos.test.js` en verde. Revisado a 375×812. Versión de caché subida y publicado.
- [ ] `plan/PASOS-EQUIPO-MIGUEL.md`: qué SQL pegar, cómo apagar los correos del profe, cómo invitar a la novia y la lista de pruebas con dos cuentas reales.

## Modelo de ejecución
**opus**: toca permisos de la base de datos, donde un error deja fuera a los usuarios o expone datos.
