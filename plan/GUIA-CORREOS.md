# Guía: activar los correos automáticos de Pulso

Con esto, cada mañana entre 8 y 9 (hora de México) Pulso:
- le manda un correo a cada alumno cuando faltan 5 días o menos para su mensualidad (uno solo por fecha);
- le manda al profe un correo con sus alumnos vencidos o «por confirmar», cada uno con su botón de WhatsApp.

Es gratis. Lo manda un Gmail de Pulso con un programa de Google (Apps Script). Tardas unos 20 minutos y solo se hace una vez.

**Antes de empezar:** ya debes haber corrido `supabase/pagos.sql` (la fase 1). Si no, córrelo primero.

---

## Paso 1 · Preparar la base de datos y copiar la clave

1. Entra a supabase.com, abre el proyecto de Pulso y en el menú de la izquierda toca **SQL Editor**.
2. Toca **New query**.
3. En tu computadora abre `supabase/recordatorios.sql`, copia **todo** y pégalo en el editor.
4. Toca **Run**.
   - **Debes ver:** «Success. No rows returned».
   - Si sale un error, no se aplicó nada. Copia el texto del error y pásamelo.
5. Borra todo lo del editor y pega solo esta línea:
   ```sql
   select valor from config_privada where clave = 'recordatorios_token';
   ```
6. Toca **Run**.
   - **Debes ver:** una tabla con una columna **valor** y un texto largo de letras y números (48 caracteres).
7. Copia ese texto y guárdalo en una nota por un momento. Es la **clave del programa**. No la publiques ni la mandes por chat: el programa la usa para pedir la lista del día.

> Puedes correr `recordatorios.sql` otra vez sin miedo: la clave no cambia.

## Paso 2 · Crear el Gmail de Pulso

1. Abre una ventana de incógnito y entra a gmail.com › **Crear cuenta** › **Para uso personal**.
2. Nombre sugerido: **pulso.avisos@gmail.com** (o `pulsoapp.avisos`, `avisos.pulso.mx` si ya está ocupado).
3. Termina el registro. Guarda la contraseña en un lugar seguro.

> Los correos salen con el nombre del profe (por ejemplo «Judo Ejemplo · Pulso») y, si el alumno responde, la respuesta le llega al profe, no a este Gmail.

## Paso 3 · Crear el programa y pegar los archivos

1. Con la sesión del Gmail de Pulso abierta, entra a **script.google.com**.
2. Toca **Nuevo proyecto**. Arriba a la izquierda dice «Proyecto sin título»: tócalo y ponle **Pulso correos**.
3. **Mostrar `appsscript.json`** (viene escondido):
   - A la izquierda, toca el engrane **Configuración del proyecto**.
   - Marca la casilla **«Mostrar el archivo de manifiesto "appsscript.json" en el editor»**.
   - Vuelve al editor con el ícono **< >** (Editor).
4. **Archivo `appsscript.json`:** tócalo en la lista de la izquierda, borra todo lo que tiene y pega el contenido de `apps-script/appsscript.json`.
5. **Archivo `Código.gs`:** ya existe con el nombre `Código.gs`. Tócalo, borra todo y pega el contenido de `apps-script/Codigo.gs`.
6. **Archivo `Plantillas`:** toca el **+** junto a «Archivos» › **Secuencia de comandos**, escribe `Plantillas` y Enter. Borra lo que trae y pega el contenido de `apps-script/Plantillas.gs`.
7. Toca el ícono de **disquete** (Guardar proyecto).
   - **Debes ver:** 3 archivos a la izquierda (`appsscript.json`, `Código.gs`, `Plantillas.gs`) y ningún mensaje rojo.

## Paso 4 · Poner las 3 propiedades

1. Toca el engrane **Configuración del proyecto** y baja hasta **Propiedades del script** › **Agregar propiedad del script**.
2. Agrega estas 3 (el nombre exactamente así, en mayúsculas):

   | Propiedad | Valor |
   |---|---|
   | `SUPABASE_URL` | lo que está entre comillas en `SUPABASE_URL` dentro de `docs/js/config.js` (empieza con `https://` y termina en `.supabase.co`) |
   | `SUPABASE_ANON_KEY` | lo que está entre comillas en `SUPABASE_ANON_KEY` del mismo archivo (empieza con `sb_publishable_`) |
   | `TOKEN` | la clave del programa que copiaste en el paso 1 |

3. Toca **Guardar propiedades del script**.
   - **Debes ver:** las 3 propiedades en la lista.
   - La llave `SUPABASE_ANON_KEY` es pública (ya está en la app). La que protege los datos es `TOKEN`.

## Paso 5 · Mandarte un correo de prueba (y dar permisos)

1. Vuelve al editor (**< >**), abre `Código.gs` y arriba, en la lista que está junto a **Depurar**, elige **probarCorreo**.
2. Toca **Ejecutar**.
3. Google pide permisos:
   - Toca **Revisar permisos** y elige la cuenta del Gmail de Pulso.
   - Sale **«Google no verificó esta app»**. Es normal: sale con cualquier programa que hace uno mismo y que Google no revisó. Aquí es seguro porque el programa es tuyo, vive en tu cuenta y solo hace lo que está en estos 3 archivos.
   - Toca **Configuración avanzada** › **Ir a Pulso correos (no seguro)**.
   - Revisa la lista: mandar correos en tu nombre, conectarse a servicios externos (Supabase), ver tu dirección de correo y administrar sus disparadores. Toca **Permitir**.
4. Abajo se abre el **Registro de ejecución**.
   - **Debes ver:** «Listo: te mandé 2 correos de prueba a pulso.avisos@…».
5. Abre el Gmail de Pulso: deben llegar 2 correos que empiezan con **[Prueba]**: uno para un alumno de ejemplo y otro para un profe con 3 alumnos vencidos. Los datos son inventados.
   - Si no están en Recibidos, busca en **Spam** y márcalos como «No es spam».

## Paso 6 · Probar la conexión con Supabase

1. En la lista junto a **Depurar** elige **probarConexion** y toca **Ejecutar**.
2. **Debes ver** en el registro algo como: «Conexión correcta con Supabase. Hoy (2026-11-28) saldrían 2 correos: 1 a alumnos y 1 a profes. Cupo de Gmail disponible hoy: 98.»
   - Puede decir 0 correos si hoy nadie está por vencer ni vencido. También está bien.
   - Esta prueba **no manda nada**.
3. Si sale un error:
   - «Faltan propiedades del script…» → revisa el paso 4 (nombres exactos).
   - «Supabase respondió 401/403…» o «Clave no válida» → la `TOKEN` no coincide: vuelve a copiarla del paso 1, sin espacios.
   - «Supabase respondió 404…» → falta correr `recordatorios.sql` (paso 1) o la `SUPABASE_URL` está mal.

## Paso 7 · Dejarlo programado cada mañana

1. Elige **instalarDisparador** y toca **Ejecutar**.
2. **Debes ver:** «Listo: enviarRecordatorios() correrá todos los días entre 8 y 9 am (hora de México).»
3. Para comprobarlo: a la izquierda, toca el reloj **Activadores**. Debe haber uno solo: `enviarRecordatorios`, «Basado en el tiempo», «Temporizador por días», «8 a. m. a 9 a. m.».

Listo. Desde mañana corre solo. Al día siguiente de que corra por primera vez, en la pantalla **Cobros** de la app aparece la línea «Pulso le manda un correo a cada alumno 5 días antes…» (así sabes que está funcionando).

## Paso 8 · Cómo revisar que funcionó cada mañana

- En script.google.com, a la izquierda, toca **Ejecuciones**. Cada día debe aparecer `enviarRecordatorios` con estado **Completado**. Tócalo para ver el resumen, por ejemplo: «Resumen 2026-11-28: 3 enviados de 3, 0 con error.»
- Si dice **Error**, tócalo y lee el mensaje (los mismos casos del paso 6).
- Si un correo falla, no se marca como enviado y se vuelve a intentar al día siguiente (mientras la fecha no haya pasado).
- **Si los correos llegan a Spam:**
  1. Pídele al profe y a 2 o 3 alumnos que los marquen como «No es spam» y agreguen el Gmail de Pulso a sus contactos.
  2. Las primeras semanas pasa más; mejora sola cuando la gente abre y responde los correos.
  3. Si sigue pasando, avísame: el siguiente paso sería un dominio propio, que tiene costo y por eso quedó fuera del plan.
- **Límite de Gmail:** unos 100 correos al día. Si un día se acaba, los que faltan salen al día siguiente y el registro dice «Se acabó el cupo».

## Si quieres apagarlo

En **Activadores**, toca los 3 puntos del disparador › **Eliminar activador**. Para volver a encenderlo, corre `instalarDisparador` otra vez.
