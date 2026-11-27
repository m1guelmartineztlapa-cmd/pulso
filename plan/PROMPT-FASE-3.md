# Cobro de mensualidades — Ejecución fase 3 (pruebas de adopción y errores)

## Objetivo
Comprobar que un profe que nunca ha usado Cobros lo adopta sin ayuda y que le ahorra trabajo cada mes. Corregir lo que estorbe, buscar errores en toda la app y arreglarlos.

## Contexto
- **Plan:** `C:\Users\m1gue\claude\proyectos\pulso\plan\PLAN.md`.
- **Lo que ya se hizo:** fases 1 y 2, descritas en `plan/INFORME-EJECUCION.md`.
- **Proyecto:** `C:\Users\m1gue\claude\proyectos\pulso`. La app web está en `docs/`, escrita en JavaScript simple.
  - `docs/js/entrenador.js`: vistas del profe y del admin.
  - `docs/js/cliente.js`: vistas del alumno.
  - `docs/js/alimentacion.js`: dietas.
  - `docs/js/cobros.js`: lógica de cobros.
  - `docs/js/pulido.js`: gestos y acabados tipo iPhone.
  - `docs/js/ui.js` y `docs/js/db.js`: interfaz, y datos más motor demo.
  - `docs/css/estilos.css`: estilos.
- **Publicación:** GitHub Pages desde `docs/`. Los push a main ya están aprobados. La versión de caché se sube en `docs/index.html` y `docs/sw.js`, y todo archivo nuevo va en la lista BASE de `sw.js`.
- **Pruebas:**
  - Arranca con `preview_start` usando el nombre `pulso` y abre `/?demo`. Para cambiar de rol, ejecuta `await APP.salir()` y usa los botones «Entrar como entrenador» o «Entrar como cliente».
  - Antes de recargar después de un cambio, borra el service worker y la caché.
  - Prueba a 375×812. «Reducir movimiento» está activo, así que las animaciones no se ven.
- **Quién usa la app:**
  - Un profe de judo, no técnico, con unos 30 alumnos, que usa sobre todo el celular. Quiere **automatizar** y no perseguir pagos.
  - Alumnos jóvenes y adultos.
  - Miguel es el admin y no programa.
- Usa la skill `planificar`, camino Ejecutar.

## Restricciones
- No agregues funciones nuevas ni pantallas nuevas. Solo se vale corregir, aclarar textos, ordenar, reducir pasos y agregar ayudas de primera vez dentro de lo que ya existe.
- No cambies la paleta ni el estilo visual.
- No toques `supabase/*.sql` ya entregados, salvo para corregir un error real. Si lo haces, explícalo en el informe y deja el archivo repetible.
- No uses llaves secretas ni pongas datos personales reales.

## Pasos
1. **Recorrido «primera vez» del profe en Cobros.** Con una cuenta demo de profe con 30 alumnos (créalos por consola en el motor demo, con nombres inventados), hazlo como lo haría él:
   - Descubrir Cobros desde Inicio o Clientes.
   - Configurar los 30 alumnos con fecha y monto.
   - Escribir los datos para pagar.
   - Comprobar: anota en el informe cuántos toques y pantallas toma configurar 1 alumno y los 30. Cualquier paso que no se entienda sin explicación es una fricción.
2. **Un mes simulado.** Mueve las fechas en los datos demo:
   - 5 alumnos por vencer, 3 vencidos y 2 por confirmar.
   - Recorre Inicio → WhatsApp → Pagado → Deshacer → Confirmar.
   - Como alumno: aviso en Hoy, «Ya pagué» y Perfil.
   - Comprobar: anota los toques de cada tarea mensual del profe. Cobrar un pago debe tomar como mucho 2 toques desde Inicio.
3. **Corregir las fricciones** de los pasos 1 y 2, dentro de las restricciones: textos, orden, estados vacíos, ayuda de primera vez, accesos y valores por defecto (por ejemplo, proponer hoy como fecha de inicio y repetir el último monto usado).
   - Comprobar: repite el recorrido y anota los toques de antes y de después.
4. **Buscar errores en toda la app**, en los tres roles demo (profe, alumno y admin si se puede entrar):
   - Abre todas las rutas.
   - Recorre los flujos principales: crear alumno, crear y asignar rutina, entrenar y guardar, comidas, progreso, perfil, cobros.
   - Revisa la consola, los textos cortados a 375 px, los botones que no hacen nada, los datos que no cuadran (contadores contra listas) y los gestos (deslizar para cerrar hojas, deslizar para volver, jalar para actualizar).
   - Lee el código de lo que cambió en las fases 1 y 2 buscando casos límite: alumno sin teléfono, sin correo, monto 0, nombre con acentos y fechas límite.
   - Comprobar: cada error queda en una lista con pasos para reproducirlo.
5. **Arreglar cada error encontrado**, empezando por los que afectan datos o bloquean una tarea.
   - Comprobar: repite los pasos de cada error y confirma que ya no ocurre. `node pruebas/cobros.test.js` y `node pruebas/correos.test.js` siguen en verde.
6. **Publicar.** Sube la versión de caché, haz commit y push a main con la línea de atribución que te indique el sistema.

## Terminado cuando
- [ ] El informe tiene la tabla de toques antes y después de cada tarea del profe (configurar 1 alumno, configurar 30, cobrar un pago, mandar un recordatorio de vencido, confirmar un «Ya pagué»).
- [ ] Cobrar un pago desde Inicio toma 2 toques o menos.
- [ ] La lista de errores encontrados tiene, para cada uno, si quedó arreglado y cómo se comprobó.
- [ ] Ninguna ruta de los tres roles muestra errores en la consola en `/?demo`.
- [ ] Las pruebas de Node siguen en verde y hay commit en main.

## Si algo bloquea
Si es una decisión pequeña y reversible, decide y anótalo. Si cambia el alcance o el costo, o no se puede deshacer, apúntalo como sugerencia para Miguel y no lo hagas.

## Entrega
- Añade la fase 3 a `plan/INFORME-EJECUCION.md`: tabla de toques, errores (arreglados y pendientes), decisiones, sugerencias fuera de alcance y «el prompt no decía…».
- Mensaje final corto para Miguel.
