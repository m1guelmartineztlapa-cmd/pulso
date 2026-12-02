# Botón «Pedir ayuda» — Ejecución

## Objetivo
Construir lo que describe `plan/PLAN-AYUDA.md`. Los alumnos de un profe con «Apoyo psicológico» encendido piden ayuda desde la app (primera sesión con psicólogo gratis). El profe y su equipo ven la solicitud en Inicio, contactan al alumno por WhatsApp y la marcan como atendida.

## Contexto
- **Plan aprobado:** `C:\Users\m1gue\claude\proyectos\pulso\plan\PLAN-AYUDA.md`. Si este prompt choca con el plan, manda el plan.
- **Proyecto:** `C:\Users\m1gue\claude\proyectos\pulso`. Lee primero `CLAUDE.md`: arquitectura, cómo probar, cómo publicar, reglas de SQL, Equipo y cómo probar permisos con `set_config`.
- **Patrones que hay que imitar:**
  - Datos que crea el alumno y ve el profe: `pagos.sql` (`avisar_pago`, políticas `p_pag_*`). Funciones del alumno: `mi_cliente_id()` y `mi_entrenador_de_cliente()` en `esquema.sql`.
  - Equipo: `es_mi_equipo(entrenador_id)` en `supabase/equipo.sql`.
  - Ocultar si falta el SQL: `DB.cobrosListos()` y la bandera de prueba `pulso_simular_sin_pagos` en `docs/js/db.js`.
  - Tarjeta del profe en Inicio: la tarjeta «Cobros» de `docs/js/entrenador.js`. Interruptores en Ajustes: el de «Correos automáticos» (solo el dueño, oculto para miembros con `esMiembro()`).
  - Vistas del alumno: `docs/js/cliente.js`.
- **Decisiones cerradas:**
  - `supabase/ayuda.sql`: columna `entrenadores.ayuda_activa boolean not null default false`. Tabla `solicitudes_ayuda (id, entrenador_id, cliente_id, mensaje text null, creado timestamptz default now(), atendida boolean default false, atendida_el timestamptz null)`.
  - Permisos (RLS):
    - El alumno puede **insertar** solo con `cliente_id = mi_cliente_id()` y `entrenador_id = mi_entrenador_de_cliente()`, y solo si `ayuda_activa` está encendido para su profe.
    - El alumno puede **leer** solo las suyas. No puede editar ni borrar.
    - El profe y su equipo pueden **leer** y **editar** (para marcar como atendida) con `es_mi_equipo(entrenador_id)`.
    - **Sin** política `p_admin_todo` en esta tabla.
    - El alumno lee `ayuda_activa` de su profe por la política de lectura que ya existe en `entrenadores`. Si no alcanza, usa una función `security definer` que devuelva solo ese dato.
  - Textos exactos:
    - Tarjeta del alumno: «¿No te sientes bien?» / «Pide ayuda: la primera sesión con psicólogo es gratis».
    - Hoja del alumno: «Primera sesión con psicólogo gratis. Tu profe recibe tu solicitud y te contacta en privado.», campo «Si quieres, cuéntanos brevemente cómo te sientes (opcional)», botón «Pedir ayuda».
    - Al enviar: «Listo. Tu profe te va a contactar pronto.»
    - Si tiene una pendiente: «Ya pediste ayuda el [fecha]. Tu profe te va a contactar.»
    - WhatsApp del profe al alumno: «Hola [nombre], vi tu solicitud de apoyo. ¿Cuándo te queda bien que platiquemos para agendar tu sesión?»
    - Interruptor en Ajustes: «Apoyo psicológico» / «Tus alumnos ven un botón para pedir ayuda. Te llega la solicitud aquí en Inicio.»
  - El demo debe permitir probar todo: interruptor encendido para el profe demo y ninguna solicitud en la semilla.
- Usa la skill `planificar`, camino Ejecutar.

## Restricciones
- No toques SQL ya entregados: todo va en `supabase/ayuda.sql`, repetible (`begin; … commit;`, `if not exists`, `drop policy if exists` antes de cada `create policy`). Si falta correr antes `equipo.sql`, debe fallar con un mensaje claro.
- No cambies la paleta ni el estilo. Imita `tarjeta`, `aviso-card`, `lista`/`item` y `UI.hoja`. Los estilos nuevos van al final de `estilos.css`, en un bloque comentado.
- El mensaje del alumno **nunca** se escribe en la consola ni se manda a otro servicio.
- Nada fuera del plan: ni línea de emergencia, ni correos, ni vista del psicólogo. Las ideas van a «Sugerencias».
- No uses la llave service_role ni pongas datos reales en el repo.

## Pasos
1. Lee `CLAUDE.md`, el plan y los patrones nombrados. — Comprobar: sabes dónde va cada pieza.
2. Escribe `supabase/ayuda.sql`. — Comprobar: revisión línea por línea contra las reglas de `CLAUDE.md`. Ningún camino deja que un profe lea solicitudes de alumnos de otro, ni que un alumno lea las de otro.
3. Escribe `plan/PRUEBA-AYUDA.sql` para que Miguel la pegue en Supabase. Usa el patrón `set_config` y deja todo como estaba al final. Debe probar que: el alumno crea y ve la suya; el alumno no ve las de otro; un profe de otro equipo no ve nada; el miembro del equipo ve y marca como atendida; el alumno no puede crear si `ayuda_activa` está apagado. Sale una fila con «sí» o «no (bien)» por cada caso. — Comprobar: si tienes PGlite (ver `pruebas/equipo-sql.test.mjs`), córrelo ahí; si no, dilo en el informe.
4. Haz las vistas: tarjeta y hoja del alumno, tarjeta del profe en Inicio, interruptor en Ajustes, ocultar sin SQL (bandera `pulso_simular_sin_ayuda`) y datos del demo. — Comprobar: en demo a 375×812, el recorrido completo de «Terminado cuando» y la consola sin errores.
5. Corre `node pruebas/cobros.test.js` y `node pruebas/correos.test.js`, sube la versión de caché, haz commit y `git push origin main`. — Comprobar: pruebas en verde y la app en vivo sirve la versión nueva.

## Terminado cuando
- [ ] `supabase/ayuda.sql` es repetible y cumple las reglas, y `git diff` no toca otros SQL.
- [ ] En demo: con el interruptor apagado, el alumno no ve nada. Encendido: pide ayuda con mensaje y sin mensaje, y ve «Ya pediste ayuda».
- [ ] En demo: el profe ve «Solicitudes de ayuda (1)», el WhatsApp abre con el texto exacto, «Marcar como atendida» hace desaparecer la tarjeta y la segunda solicitud del mismo alumno muestra «Ya había pedido ayuda el …».
- [ ] El miembro del equipo (botón «Entrar como segundo profe», unido al equipo) ve las solicitudes y no ve el interruptor.
- [ ] Con `pulso_simular_sin_ayuda` no aparece nada y no hay errores en consola.
- [ ] `plan/PRUEBA-AYUDA.sql` existe y cubre los 5 casos.
- [ ] Pruebas de Node en verde, versión de caché subida, publicado en `main`.

## Si algo bloquea
Si es una decisión pequeña y reversible, decide y anótalo. Si cambia el alcance o los permisos sobre datos sensibles, pregunta a Miguel.

## Entrega
`supabase/ayuda.sql`, `plan/PRUEBA-AYUDA.sql`, los cambios en `docs/` y `plan/INFORME-AYUDA.md` (cada criterio con ✅, ⚠️ o ❌ y su prueba; decisiones; pendiente; sugerencias; «el prompt no decía…»). Agrega en `plan/INFORME-AYUDA.md` una sección «Pasos de Miguel»: qué SQL pegar, cómo encender el interruptor para Jorge (admin › cuenta de Jorge › Ajustes) y cómo correr la prueba de permisos.
