# Plan · App más simple + exportar a Excel

Fecha: 2026-12-03 · Origen: `plan/IDEAS-COMPETENCIA.md` (ideas 3 y 6, elegidas por Miguel)

## Objetivo
Que Pulso se sienta hecho para un dojo: se dice «Alumnos» en lugar de «Clientes», y cada profe oculta lo que no usa. Además, que el profe pueda bajar sus datos a Excel cuando quiera.

## Incluye
1. **«Alumnos» en todo el texto visible** (pestaña, títulos, botones, mensajes, correos de la app y manual), en todos los roles. Internamente el rol sigue llamándose `cliente`: solo cambia lo que se ve.
2. **Secciones visibles, en Ajustes del dueño:** interruptores «Rutinas y entrenos» y «Nutrición», encendidos por defecto. Al apagar uno, desaparece su pestaña y su contenido para el profe, los miembros del equipo y los alumnos (Inicio, ficha del alumno, perfil). Los datos no se borran: al volver a encenderlo, todo sigue ahí.
3. **«Descargar mis datos»** en Ajustes: tres archivos que abren en Excel:
   - **Alumnos:** nombre, teléfono, correo, objetivo, activo, fecha de inicio de cobro, monto, próximo pago y estado.
   - **Pagos:** alumno, mes que paga, fecha de pago y monto.
   - **Entrenos:** alumno, fecha, rutina, calificación y comentario.
   
   Disponible para el dueño y los miembros del equipo.

4. **El miembro del equipo puede lo mismo que el dueño en Ajustes:** marca, logo, color, datos de pago, correos automáticos, apoyo psicológico y secciones. Lo único que sigue siendo solo del dueño es invitar o quitar profes y cambiar el enlace de invitación. (Miguel, 2026-12-03: «son equipo»)

## Fuera
- Asistencia, cintas y las demás ideas de la lista.
- Cambiar nombres internos del código o de la base de datos.
- Ocultar Cobros: ya solo aparece si el profe lo configura.

## Decisiones
- «Alumnos» para todos los profes, sin opción de cambiarlo: Pulso se venderá a dojos y academias. (decidido por Claude)
- Archivos CSV con UTF-8 y BOM, separados por comas. Abren en Excel con acentos correctos y no necesitan librerías (regla del proyecto: sin dependencias). (decidido por Claude)
- Los interruptores se guardan en `entrenadores.secciones` (jsonb, por defecto `{}` = todo encendido). El SQL es nuevo y repetible. Sin el SQL, la app muestra todo como hoy. (decidido por Claude)
- El dueño y el miembro cambian las secciones y todo Ajustes, salvo la gestión del equipo (Miguel).
- Un solo SQL nuevo, `supabase/ajustes-equipo.sql`, con la columna `secciones` y el permiso para que el miembro edite la fila del dueño. Un candado en la base impide que el miembro cambie `codigo_equipo` o `id`. (decidido por Claude)

## Riesgos
- Cambiar textos en muchos archivos: algún «cliente» visible puede quedar sin cambiar, o se rompe un texto armado con código. Se busca con grep y se recorre la app completa.
- Ocultar una sección y dejar un enlace roto en otra pantalla. Se recorren Inicio, la ficha del alumno y el perfil con cada interruptor apagado.

## Terminado cuando
- [ ] Ningún texto visible dice «cliente» o «clientes»: grep sobre las cadenas visibles y recorrido de los 4 roles.
- [ ] Con «Nutrición» apagado: el profe, el miembro y el alumno no ven nada de nutrición y no hay enlaces rotos. Lo mismo con «Rutinas y entrenos». Al volver a encender, los datos siguen.
- [ ] El miembro ve y guarda en Ajustes la marca, los datos de pago y todos los interruptores. No ve «Invitar», «Quitar» ni «Cambiar enlace». En la base no puede cambiar `codigo_equipo` (probado con PGlite).
- [ ] Sin el SQL nuevo, todo se ve como hoy y sin errores.
- [ ] Los 3 archivos se descargan desde el celular y abren en Excel con acentos y montos bien.
- [ ] Las pruebas en verde, versión de caché subida y publicado. Informe en `plan/INFORME-SIMPLE-EXPORTAR.md` con los pasos de Miguel.

## Modelo de ejecución
**opus**: además de los textos, cambia permisos de la base de datos (el miembro edita la fila del dueño, con un candado).
