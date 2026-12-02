# Plan · Botón «Pedir ayuda» (apoyo psicológico)

Fecha: 2026-12-01

## Objetivo
Que los alumnos de un profe puedan pedir ayuda cuando no se sienten bien. La primera sesión con un psicólogo (el papá del profe) es gratis. La solicitud le llega al profe dentro de la app y él contacta al alumno.

## Incluye
- **Interruptor por profe** «Apoyo psicológico» en Ajustes (solo el dueño), **apagado por defecto**. Hoy solo se enciende para Jorge.
- **Alumno:** tarjeta discreta «¿No te sientes bien? Pide ayuda» en su Inicio. Al tocarla se abre una hoja que dice: «Primera sesión con psicólogo gratis. Tu profe recibe tu solicitud y te contacta en privado». Tiene un mensaje opcional y el botón **Pedir ayuda**. Después del envío: «Listo. Tu profe te va a contactar pronto». Si tiene una solicitud sin atender, ve «Ya pediste ayuda el [fecha]. Tu profe te va a contactar» en lugar del botón.
- **Profe (y miembros del equipo):** tarjeta «Solicitudes de ayuda (N)» arriba en Inicio, solo si hay solicitudes pendientes. Cada solicitud muestra: alumno, fecha, mensaje, botón de WhatsApp al alumno con un mensaje amable ya escrito, «Marcar como atendida» y la nota «Ya había pedido ayuda el [fecha]» si no es la primera.
- Si el SQL nuevo no se ha corrido, todo esto queda oculto sin errores.

## Fuera
- Cuenta o vista para el psicólogo, agenda o citas.
- Avisos por correo o notificaciones (el profe lo ve al abrir la app).
- Llevar la cuenta de qué sesión es gratis y cuál se cobra (se avisa con «Ya había pedido ayuda»).
- Línea de emergencia (Miguel decidió no ponerla).

## Decisiones
- Canal: solicitud dentro de la app que ve el profe (Miguel).
- Sin línea de emergencia (Miguel). Todos los alumnos son adultos (Miguel).
- El texto deja claro que el profe recibe la solicitud: nada se presenta como anónimo. (decidido por Claude)
- Tabla `solicitudes_ayuda`. El alumno solo crea y ve **las suyas**. El profe y su equipo ven y atienden las de sus alumnos. **Sin política de admin** en esta tabla, para que haya menos gente con acceso a datos sensibles. (decidido por Claude)
- Columna `entrenadores.ayuda_activa boolean default false`. (decidido por Claude)

## Riesgos
- **Urgencias:** un alumno en crisis espera hasta que el profe abra la app. Es aceptado por Miguel; se puede agregar la línea de emergencia después.
- **Privacidad:** son datos de salud mental. Si los permisos quedan mal, un profe podría ver solicitudes de alumnos de otro. Se prueba con SQL como cada tipo de usuario.
- **Solicitud sin ver:** si el profe no abre la app, la solicitud espera.

## Terminado cuando
- [ ] `supabase/ayuda.sql` es repetible y cumple las reglas de `CLAUDE.md`.
- [ ] En demo: con el interruptor apagado, el alumno no ve la tarjeta. Encendido, la ve, pide ayuda con y sin mensaje, y ve «Ya pediste ayuda».
- [ ] En demo: el profe ve la solicitud en Inicio, abre WhatsApp con el mensaje escrito y la marca como atendida. La tarjeta desaparece y la nota «Ya había pedido ayuda» sale en la segunda solicitud.
- [ ] Sin el SQL nuevo no hay errores en consola y todo queda oculto.
- [ ] `plan/PRUEBA-AYUDA.sql`: prueba de permisos como alumno, como profe de otro equipo y como miembro del equipo (patrón `set_config` de `CLAUDE.md`), sin dejar datos.
- [ ] Pruebas de Node en verde, revisado a 375×812, versión de caché subida y publicado.

## Modelo de ejecución
**opus**: son permisos sobre datos sensibles.
