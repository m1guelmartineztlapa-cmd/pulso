# App más simple + exportar a Excel — Ejecución

## Objetivo
Construir lo que describe `plan/PLAN-SIMPLE-EXPORTAR.md`:
1. «Alumnos» en lugar de «Clientes» en todo el texto visible.
2. Interruptores por profe para ocultar «Rutinas y entrenos» y «Nutrición».
3. «Descargar mis datos» en Ajustes: alumnos, pagos y entrenos, en archivos que abren en Excel.

## Contexto
- **Plan aprobado:** `C:\Users\m1gue\claude\proyectos\pulso\plan\PLAN-SIMPLE-EXPORTAR.md`. Si este prompt choca con el plan, manda el plan.
- **Proyecto:** `C:\Users\m1gue\claude\proyectos\pulso`. Lee primero `CLAUDE.md`. Revisa también `plan/INFORME-REVISION.md`: es lo último que se corrigió y no hay que deshacerlo.
- **Patrones que hay que imitar:**
  - Interruptor por profe que solo cambia el dueño: «Correos automáticos» y «Apoyo psicológico» en `V.ajustes` de `docs/js/entrenador.js`. El miembro se detecta con `esMiembro()`.
  - Ocultar si falta el SQL: la columna no existe en `A().ent`, igual que `"ayuda_activa" in e`.
  - Exportar CSV: el admin ya exporta usuarios en `docs/js/entrenador.js` (busca `filas = [["Nombre", "Correo"`). Reutiliza o generaliza esa forma de descargar.
  - Pestañas: `TABS` en `entrenador.js`, las del alumno en `cliente.js`, y `UI.tabbar`.
  - Datos de cobro: `docs/js/cobros.js` (`estadoCobro`, `NOMBRE`, `textoMonto`).
- **Decisiones cerradas:**
  - «Alumnos» para todos los profes. Solo cambia el texto visible; los nombres internos (`cliente`, rutas como `#/clientes`, tablas) se quedan igual.
  - **Permisos del equipo (Miguel):** el miembro puede lo mismo que el dueño en Ajustes: marca, logo, color, nombre de marca, datos de pago, «Correos automáticos», «Apoyo psicológico» y secciones. Solo el dueño invita, quita y cambia el enlace (eso ya está así en las RPC de `equipo.sql`).
    - Hoy el miembro solo puede **leer** la fila del dueño (`p_equipo_ent_ver`). En el SQL nuevo agrega una política aditiva `p_equipo_ent_editar` (`for update using (id = mi_equipo_id()) with check (id = mi_equipo_id())`).
    - Agrega también un trigger `before update` en `entrenadores` que rechace el cambio de `codigo_equipo` o de `id` cuando quien edita no es el dueño (`auth.uid() <> old.id` y no `es_admin()`).
    - En la app, quita los `esMiembro()` que hoy ocultan esas partes de Ajustes y la tarjeta «Agrega tus datos para pagar» de Cobros. La sección Equipo del miembro se queda igual.
    - El miembro sube el logo en la carpeta del dueño (`eid()`). Revisa que las políticas de storage lo permitan; si hace falta un `update` en `logos`, agrégalo de forma aditiva.
    - Actualiza `pruebas/equipo-sql.test.mjs`, porque hoy espera que el miembro NO pueda editar la fila del dueño. Agrega casos: el miembro sí edita la marca y no puede cambiar `codigo_equipo`; un profe de otro equipo no puede editar nada.
  - Columna `entrenadores.secciones jsonb not null default '{}'`. Va en el **mismo** SQL nuevo, `supabase/ajustes-equipo.sql` (no en `secciones.sql`), repetible y que falle con un mensaje claro si falta `equipo.sql`. Valores: `{"rutinas": false}` y/o `{"nutricion": false}`. Si falta la llave, la sección está encendida.
  - El alumno lee las secciones de su profe en `A().ent`, por la política de lectura que ya existe.
  - CSV con BOM UTF-8, separado por comas, con comillas donde haga falta. Nombres de archivo: `alumnos-AAAA-MM-DD.csv`, `pagos-…csv` y `entrenos-…csv`. Fechas como AAAA-MM-DD y montos como número sin signo.
  - «Descargar mis datos» lo ven el dueño y el miembro del equipo (datos del dueño). En la vista de admin dentro de una cuenta también funciona.
- Usa la skill `planificar`, camino Ejecutar.

## Restricciones
- No cambies la paleta ni el estilo. Imita los componentes existentes. Los estilos nuevos van al final de `estilos.css`, en un bloque comentado.
- No toques SQL ya entregados.
- No borres datos al ocultar una sección.
- Nada fuera del plan. Las ideas van a «Sugerencias».
- No pongas datos reales en el repo.

## Pasos
1. Busca con grep todas las cadenas visibles con «cliente» o «clientes» (con mayúscula o minúscula) en `docs/` y `manual/`, y haz la lista. — Comprobar: la lista va en el informe.
2. Cambia los textos a «alumno» o «alumnos» con la concordancia correcta (el cliente → el alumno, «Nuevo cliente» → «Nuevo alumno», etc.). Revisa también los textos de WhatsApp y de los correos que arma la app. No toques `apps-script/`, salvo que el texto diga «cliente»; si lo cambias, avísalo en los pasos de Miguel porque tendría que volver a pegar el programa. — Comprobar: grep sin resultados visibles y recorrido de los 4 roles.
3. Escribe `supabase/ajustes-equipo.sql` y agrega los interruptores en Ajustes del dueño. — Comprobar: en demo, apagar y encender guarda el valor; el miembro no ve los interruptores.
4. Oculta cada sección donde aparezca: pestañas, Inicio del profe y del alumno, ficha del alumno, perfil, hojas de «Crear» y enlaces. Agrega la bandera `pulso_simular_sin_secciones`. — Comprobar: en demo, con cada interruptor apagado, recorre profe, miembro y alumno sin enlaces rotos ni errores en consola.
5. «Descargar mis datos» con los 3 archivos. — Comprobar: abre cada CSV generado en el demo y revisa columnas, acentos, comas dentro de textos y montos.
6. Corre las pruebas (`cobros`, `correos` y, si tocaste SQL de permisos, las de PGlite), sube la versión de caché, haz commit y `git push origin main`. — Comprobar: pruebas en verde y la app en vivo sirve la versión nueva.

## Terminado cuando
- [ ] Ningún texto visible dice «cliente» o «clientes».
- [ ] Con cada interruptor apagado no queda nada visible de esa sección para ningún rol, no hay enlaces rotos y, al volver a encender, los datos siguen.
- [ ] Sin `ajustes-equipo.sql` todo se ve como hoy y sin errores (bandera `pulso_simular_sin_secciones`).
- [ ] Los 3 CSV se generan y abren con acentos y comas correctos.
- [ ] Pruebas en verde, versión de caché subida y publicado en `main`.
- [ ] `plan/INFORME-SIMPLE-EXPORTAR.md` con los criterios, las decisiones y los pasos de Miguel (qué SQL pegar).

## Si algo bloquea
Si es una decisión pequeña y reversible, decide y anótalo. Si cambia el alcance, pregunta a Miguel.

## Entrega
Los cambios publicados, `supabase/ajustes-equipo.sql` y `plan/INFORME-SIMPLE-EXPORTAR.md`.
