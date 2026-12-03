# Revisión general de Pulso — Ejecución

## Objetivo
Recorrer toda la app, encontrar y corregir errores, y proponer mejoras, según `plan/PLAN-REVISION.md`. La app se usa hoy con un profe real (Jorge, dueño), su pareja (Aimeé, miembro del equipo) y unos 21 alumnos.

## Contexto
- **Plan:** `C:\Users\m1gue\claude\proyectos\pulso\plan\PLAN-REVISION.md`. Si este prompt choca con el plan, manda el plan.
- **Proyecto:** `C:\Users\m1gue\claude\proyectos\pulso`. Lee primero `CLAUDE.md`: arquitectura, cómo probar, cómo publicar, reglas.
- **Lo agregado en las últimas semanas** (lo más propenso a errores): cobros (`plan/INFORME-EJECUCION.md`), equipo (`plan/INFORME-EQUIPO.md`, `supabase/equipo.sql`, `equipo-admin.sql`), apoyo psicológico (`plan/INFORME-AYUDA.md`, `supabase/ayuda.sql`), vista de admin igual a la del usuario (commits `5016edf`, `7be5463`, `84633d7`) y el globito en Inicio del profe (`5317690`).
- **Roles en el demo** (`?demo`):
  - profe dueño: «Entrar como entrenador».
  - alumno: «Entrar como cliente».
  - miembro del equipo: «Entrar como segundo profe» y unirse con el enlace de Ajustes › Equipo del dueño.
  - admin: `window.__adminDemo = true` y `APP.entrarComo("ent"|"cli", id, nombre, "")`.
- **Pruebas:**
  - `node pruebas/cobros.test.js`
  - `node pruebas/correos.test.js`
  - `PGLITE=<carpeta> node pruebas/equipo-sql.test.mjs`
  - `PGLITE=<carpeta> node pruebas/ayuda-sql.test.mjs`
  - PGlite ya está instalado en `C:\Users\m1gue\AppData\Local\Temp\claude\5e613a88d26ce1c1\20352992-3434-4673-9618-1a48223d8275\scratchpad\pgtest`. Si ya no existe, instálalo fuera del repo, como dice el archivo de la prueba.
- Usa la skill `planificar`, camino Ejecutar.

## Restricciones
- No agregues funciones ni pantallas nuevas: solo se proponen.
- No cambies la paleta, el estilo ni la organización de la app.
- No toques SQL ya entregados. Un error de base de datos va en un SQL nuevo y repetible (reglas de `CLAUDE.md`), con los pasos para Miguel en el informe.
- No pongas datos reales en el repo: es público.
- Texto visible en español neutro, sin jerga.
- Corrige directamente solo lo que es claramente un error. Lo que sea cuestión de gusto va a «Mejoras propuestas».

## Pasos
Haz los pasos 2 a 5 **por área**, en este orden: profe, miembro, alumno, admin, partes compartidas. Al terminar cada área, corre las pruebas de Node, sube la versión de caché, haz commit y `git push origin main`. Así no se pierde avance si se acaba el límite de uso.

1. Lee `CLAUDE.md`, el plan y la lista de rutas de `VISTAS` de cada rol (`docs/js/entrenador.js`, `cliente.js`, `alimentacion.js`). Arma la lista completa de pantallas. — Comprobar: la lista va en el informe.
2. **Recorrido** a 375×812: entra a cada pantalla, usa cada botón principal, crea, edita y borra datos, y revisa la consola. Incluye los casos límite:
   - alumno sin teléfono, sin cobro, pausado o sin cuenta;
   - profe sin alumnos;
   - textos largos;
   - simular que faltan los SQL nuevos con las banderas `pulso_simular_sin_pagos`, `pulso_simular_sin_equipo` y `pulso_simular_sin_ayuda`.
   
   — Comprobar: cada pantalla queda en la tabla del informe con ✅ o el error.
3. **Revisión de código** de lo delicado:
   - qué datos ve cada rol;
   - fechas de cobro: fin de mes, año nuevo y zona horaria (`DB.hoyISO`);
   - errores que no se atrapan;
   - service worker: que todos los archivos estén en `BASE` y que la versión sea la misma en `index.html` y `sw.js`.
   
   — Comprobar: cada hallazgo en el informe con el archivo y la línea.
4. **Corregir** los errores claros. Después de cada corrección, repite el recorrido del área. — Comprobar: el error ya no ocurre.
5. Pruebas, versión de caché, commit y push del área. — Comprobar: pruebas en verde y la app en vivo sirve la versión nueva.
6. Escribe `plan/INFORME-REVISION.md`:
   - tabla de pantallas por rol;
   - errores encontrados, cada uno con cómo se corrigió y cómo se comprobó;
   - lo que no se pudo probar;
   - **hasta 10 mejoras propuestas**, ordenadas por valor, cada una con: qué es, a quién le sirve (Jorge, Aimeé o los alumnos), por qué, costo estimado (pequeño, mediano o grande) y si necesita SQL o tocar el programa de Google.

## Terminado cuando
- [ ] Cada pantalla de cada rol está en la tabla con ✅ o el error.
- [ ] Cada error está corregido y comprobado, o explicado por qué no.
- [ ] Las 4 pruebas en verde.
- [ ] Sin errores en consola en el recorrido completo.
- [ ] Publicado en `main` con la versión de caché subida.
- [ ] `plan/INFORME-REVISION.md` completo, con hasta 10 mejoras ordenadas.

## Si algo bloquea
Si es una decisión pequeña y reversible, decide y anótalo. Si cambia cómo se usa la app, los permisos o necesita SQL, anótalo en el informe y no lo hagas sin preguntar a Miguel.

## Entrega
Las correcciones publicadas y `plan/INFORME-REVISION.md`.
