# PLAN · Cobro de mensualidades con recordatorios (Pulso)

## Objetivo
Que el profe no tenga que perseguir pagos. Pulso le recuerda al alumno por correo antes de que venza su mensualidad. Si el pago se vence, le avisa al profe para que le mande un WhatsApp con un toque. Debe ser cómodo para los dos: el profe solo marca «Pagado» y el alumno siempre sabe cuánto, cuándo y cómo pagar.

## Cómo se usa
**Profe**
- Una vez:
  - En Ajustes escribe sus «Datos para pagar» (cuenta, CLABE o «efectivo en el gimnasio»).
  - En la pantalla **Cobros** (todos sus alumnos en una lista) pone a cada uno su fecha de inicio y monto.
- Cada mes: cuando un alumno le paga, toca **Pagado** desde Cobros, Inicio o la ficha.
- Si alguien se atrasa: cada mañana le llega un correo con la lista de vencidos, cada uno con su botón de WhatsApp y el mensaje ya escrito. La misma lista aparece en su Inicio.

**Alumno**
- 5 días antes recibe un correo con monto, fecha y datos para pagar. Lo mismo aparece en su pantalla Hoy.
- Opcional: un botón discreto «Ya pagué, avisar a mi profe». Deja el pago «por confirmar» y solo cuenta cuando el profe confirma.
- En Perfil ve «Mi mensualidad» (próxima fecha, monto, datos para pagar e historial). Solo puede leer.

## Incluye
- **Fase 1 · En la app** (se prueba completa en modo demo):
  - Datos y SQL.
  - Pantalla Cobros.
  - Sección Mensualidad en la ficha.
  - «Pagado», deshacer el último pago e historial.
  - Tarjeta en Inicio con vencidos y pagos por confirmar.
  - Etiqueta en Clientes.
  - Datos para pagar en Ajustes.
  - Aviso en Hoy, «Ya pagué» y fila en Perfil del alumno.
  - WhatsApp en un toque.
- **Fase 2 · Correos automáticos:**
  - Función segura en Supabase que entrega los recordatorios del día y registra cuáles se mandaron, para no repetirlos.
  - Programa de Google Apps Script en un Gmail de Pulso, que corre cada mañana.
  - Guía paso a paso para que Miguel lo instale.

- **Fase 3 · Pruebas de adopción y errores** (pedida por Miguel el 26 nov):
  - Recorrer como profe nuevo su primera semana con cobros: configurar 30 alumnos, cobrar y perseguir vencidos.
  - Medir toques y fricciones, y mejorar lo que estorbe dentro del alcance.
  - Buscar errores en toda la app y corregirlos.

## Fuera
- WhatsApp automático (cuesta, o tiene riesgo de bloqueo). El WhatsApp es solo en un toque.
- Notificaciones push.
- Periodos distintos de mensual, pagos parciales, recibos y cobro en línea.
- Dominio propio.

## Decisiones
- El profe es quien marca los pagos. «Ya pagué» del alumno es secundario y siempre requiere su confirmación.
- Mensual, el mismo día del mes que la fecha de inicio. Si el mes es corto se usa su último día, anclado al día original (31 → 30 abr → 31 may). (decidido por Claude)
- **Sin fecha de inicio no hay recordatorios.** Así se manejan los alumnos becados o que no pagan. Los alumnos inactivos tampoco reciben recordatorios. (decidido por Claude)
- Correo al alumno: uno solo, 5 días antes. Después de la fecha ya no recibe más correos; le toca al profe por WhatsApp. (decidido por Claude)
- Correo diario al profe: solo los días en que tenga vencidos o pagos por confirmar. (decidido por Claude)
- Correo del alumno: el de su cuenta en Pulso; si no tiene cuenta, el que anotó el profe. Cobros marca a quién le falta. (decidido por Claude)
- Los correos salen a nombre de «<marca del profe> · Pulso» y las respuestas llegan al correo del profe. (decidido por Claude)
- El programa de Google entra con una clave propia que solo sirve para pedir la lista del día. No se usa la llave secreta de Supabase. (decidido por Claude)

## Riesgos
- **SQL nuevo:** Miguel tiene que correrlo en Supabase. Hasta que lo corra, la app no debe mostrar errores: las secciones se ocultan.
- **Función `mi_cliente()`:** con ella el alumno lee su ficha. Agregarle campos obliga a borrarla y volverla a crear; si se hace mal, el alumno no entra.
- **Fechas:** pueden fallar por fin de mes o por zona horaria (México).
- **Correos sin ver:** el alumno puede no revisar su correo. Para eso existen el aviso en su app y el WhatsApp del profe.
- **Límite de Gmail:** unos 100 correos al día. Alcanza para varios profes, pero hay que revisarlo cuando crezca.
- **Lo que no se puede probar en Supabase:** la sesión de ejecución no corre SQL ahí ni puede usar el Gmail. Esas partes se comprueban con Miguel.

## Terminado cuando
**Fase 1**
1. En Cobros el profe pone inicio y monto, y el próximo pago sale bien calculado. Los alumnos sin correo quedan marcados.
2. «Pagado» recorre la fecha un mes, guarda el pago en el historial y se puede deshacer.
3. «Ya pagué» del alumno deja el pago «por confirmar», el profe lo ve en Inicio y lo confirma con un toque.
4. En Inicio el profe ve solo vencidos y pagos por confirmar, y el botón abre WhatsApp con el mensaje correcto.
5. El alumno ve el aviso en Hoy los 5 días previos y mientras siga vencido, junto con los datos para pagar. No puede editar nada.
6. Pruebas de fechas en verde: 31 de enero, 29 de febrero, diciembre → enero.
7. Sin el SQL corrido, la app real no muestra errores. Publicado con nueva versión de caché y `supabase/pagos.sql` listo para Miguel.

**Fase 2**
8. La función de Supabase solo entrega datos con la clave correcta y no repite recordatorios ya enviados.
9. Con la guía, Miguel instala el programa y llega un correo de prueba a su bandeja de entrada, no a spam.

## Modelo de ejecución
**opus** en las dos fases: hay base de datos, permisos y varias pantallas. Se lanza una fase a la vez.
