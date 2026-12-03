# Plan · Revisión general de Pulso

Fecha: 2026-12-03

## Objetivo
Comprobar que **toda** la app funciona bien y está bien hecha después de varias semanas agregando cosas (cobros, correos, equipo, vista de admin, apoyo psicológico, globito en Inicio). Corregir los errores encontrados y entregarle a Miguel una lista corta de mejoras para que elija.

## Incluye
- Recorrido completo, pantalla por pantalla, en el demo a 375×812, con los 4 tipos de usuario: profe dueño, profe miembro del equipo, alumno y admin dentro de otras cuentas.
- Buscar: errores en consola, botones que no hacen nada, datos que no se guardan o no se ven, textos con errores o en otro idioma, cosas que se salen de la pantalla, pantallas vacías sin explicación, pasos de más.
- Revisar el código de las partes delicadas: permisos (qué ve cada rol), fechas de cobro, lo que pasa si falta un SQL y el modo sin conexión (service worker).
- **Corregir** los errores claros, pequeños y reversibles, y publicar.
- **Proponer, sin construir,** las mejoras: máximo 10, ordenadas por valor para Jorge y sus alumnos, cada una con su costo estimado.

## Fuera
- Funciones nuevas: solo se proponen.
- Cambios de paleta, de estilo o de cómo está organizada la app.
- Cambiar SQL ya entregados. Si hay un error de base de datos, va en un SQL nuevo y repetible, con los pasos para Miguel.

## Decisiones
- Miguel pidió que Claude planee y ejecute; no hay parada de aprobación. (Miguel)
- Para no perder avance si se acaba el límite de uso, se hace commit y push al terminar cada área. (decidido por Claude)
- Solo se corrige directamente lo que es claramente un error. Lo que sea cuestión de gusto o cambie cómo se usa la app va a «Mejoras propuestas». (decidido por Claude)

## Riesgos
- Corregir algo y romper otra cosa: se corren las pruebas y se repite el recorrido del área después de cada corrección.
- El límite de uso: por eso se hace commit por área.
- No se puede probar Supabase real ni Gmail: se dice así y se deja con pasos para Miguel.

## Terminado cuando
- [ ] Cada pantalla de cada rol está en la tabla del informe con ✅ o el error encontrado.
- [ ] Cada error encontrado está corregido y comprobado, o explicado por qué no.
- [ ] Las 4 pruebas en verde: cobros, correos, equipo-sql y ayuda-sql.
- [ ] Sin errores en consola en el recorrido completo.
- [ ] Publicado con la versión de caché subida.
- [ ] `plan/INFORME-REVISION.md` con los errores, las correcciones y hasta 10 mejoras propuestas, cada una con su valor y su costo.

## Modelo de ejecución
**opus**: revisión amplia con criterio sobre código y permisos.
