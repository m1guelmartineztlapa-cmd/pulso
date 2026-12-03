# Informe · Revisión general de Pulso

Fecha: 2026-12-03 · Plan: `plan/PLAN-REVISION.md` · Prompt: `plan/PROMPT-REVISION.md`

## Resumen
- **37 pantallas** recorridas en el demo a 375×812 con los 4 tipos de usuario, más los casos límite. **0 errores en consola** y ninguna pantalla se sale a lo ancho.
- **4 errores claros** encontrados, corregidos, comprobados y publicados (4 commits, uno por área).
- **Cobros a fondo:** 8 correcciones más (ver «Cobros»), entre ellas que nunca se registre dos veces el mismo mes y que «Por cobrar» cuadre con lo que se debe. Versión de caché final: `20261203i`.
- El área del **miembro del equipo** no tuvo errores.
- Las 4 pruebas en verde: cobros 90/90 (antes 54), correos 61/61, equipo-sql 60/60, ayuda-sql 13/13.
- No hizo falta ningún SQL nuevo: Miguel no tiene que hacer nada en Supabase ni en Google.

## Criterios de «Terminado»
| Criterio | Estado | Prueba |
|---|---|---|
| Cada pantalla de cada rol en la tabla con ✅ o el error | ✅ | Tabla de abajo (recorrido con el navegador a 375×812) |
| Cada error corregido y comprobado, o explicado | ✅ | Sección «Errores» (cada uno con antes y después) |
| Las 4 pruebas en verde | ✅ | 90/90, 61/61, 60/60, 13/13 tras el último cambio |
| Sin errores en consola en el recorrido completo | ✅ | Errores y promesas sin atrapar registrados en cada pantalla: 0 |
| Publicado en `main` con la versión de caché subida | ✅ | `sw.js` en vivo dice `pulso-20261203i` (ver abajo) |
| Informe con hasta 10 mejoras ordenadas | ✅ | Sección «Mejoras propuestas» |

## Pantallas revisadas (demo, 375×812)

Rutas sacadas de `VISTAS` en `docs/js/entrenador.js`, `cliente.js` y `alimentacion.js`.

### Profe dueño (Jorge)
| Pantalla | Ruta | Resultado |
|---|---|---|
| Inicio (semana, cobros, solicitudes de ayuda, hoy entrenan, cómo se sienten, actividad) | `#/` | ✅ |
| Globito de Inicio (ayuda + pagos por confirmar) | pestaña Inicio | ✅ aparece con 2 y desaparece al atender y confirmar |
| Clientes (filtros, búsqueda, acceso a Cobros) | `#/clientes` | ❌→✅ «Entrenó hoy» a quien entrenó ayer (error 1) |
| Ficha del alumno (resumen, semana, entreno, comida, cuerpo, mensualidad) | `#/cliente/:id` | ✅ |
| Alta, edición, pausa, reactivación y borrado de alumno | hoja «Nuevo / Editar cliente» | ✅ |
| Pasos después del alta y hoja «Mensualidad» | hojas | ✅ |
| Cobros (totales, grupos, Pagado, Confirmar, Deshacer) | `#/cobros`, `#/cobros/clientes` | ✅ |
| Rutinas y plantillas (crear, duplicar, eliminar) | `#/rutinas`, `#/rutina/:id`, `#/rutina/nueva` | ✅ |
| Biblioteca de ejercicios | `#/biblioteca` | ✅ |
| Nutrición: recetario, mis planes, plantillas | `#/dietas`, `#/dietas/planes`, `#/dietas/plantillas` | ✅ |
| Editor de plan y «Asignar» a un alumno | `#/dieta/:id`, `#/dieta/nueva` | ✅ |
| Ajustes (marca, datos para pagar, correos, apoyo psicológico, equipo) | `#/ajustes`, `#/ajustes/cobros` | ✅ |

### Profe miembro del equipo (Aimeé)
| Pantalla | Ruta | Resultado |
|---|---|---|
| Invitación al equipo y «Unirme» | `?equipo=<código>` | ✅ |
| Inicio con su propio nombre y los datos del dueño | `#/` | ✅ |
| Clientes, ficha, Cobros, Rutinas, Biblioteca, Nutrición | varias | ✅ |
| Ajustes (sin marca, pagos ni interruptores del dueño; «Salir del equipo») | `#/ajustes` | ✅ |

### Alumno
| Pantalla | Ruta | Resultado |
|---|---|---|
| Hoy (entreno, mensualidad, «Ya pagué», tu día, tu semana, «Pedir ayuda») | `#/` | ✅ |
| Entrenar: plan de la semana | `#/entrenos` | ✅ |
| Entrenamiento en curso y «Terminar» | `#/entrenar/:id` | ❌→✅ un entreno de hace días se retomaba con el cronómetro corriendo (error 2) |
| Comida («La comí», «¿Cómo te sientes?») | `#/comida` | ✅ |
| Progreso (resumen, fuerza, cuerpo, comida) | `#/progreso`, `#/progreso/cuerpo` | ✅ |
| Perfil (mi entrenador, objetivo, mensualidad, instalar) | `#/perfil` | ✅ |

### Admin (Miguel)
| Pantalla | Ruta | Resultado |
|---|---|---|
| Panel de Pulso | `#/` | ✅ sin errores (en el demo salen ceros: ver «No se pudo probar») |
| Ajustes de admin | `#/ajustes` | ✅ |
| Usuarios | `#/usuarios` | ✅ |
| Dentro de la cuenta del profe dueño | `APP.entrarComo("ent", …)` | ✅ |
| Dentro de la cuenta del miembro (abre los datos del dueño) | `APP.entrarComo("ent", …)` | ✅ |
| Dentro de la cuenta de un alumno | `APP.entrarComo("cli", …)` | ❌→✅ «Ya pagué» y «Cambiar foto» fingían guardar (error 3) |
| Botón «Salir» de la banda de admin | banda | ✅ vuelve al panel |

### Casos límite
| Caso | Resultado |
|---|---|
| Falta `pagos.sql` (`pulso_simular_sin_pagos`) | ✅ Cobros dice «Todavía no está activado»; Inicio, Clientes y la mensualidad del alumno se esconden |
| Falta `equipo.sql` (`pulso_simular_sin_equipo`) | ✅ el segundo profe queda en su propia cuenta; sin sección Equipo ni interruptor de correos |
| Falta `ayuda.sql` (`pulso_simular_sin_ayuda`) | ✅ sin botón de ayuda ni interruptor |
| Profe sin alumnos ni rutinas | ✅ textos de «aún no tienes…» en cada pantalla |
| Alumno sin teléfono | ✅ WhatsApp abre sin número; el mensaje lo avisa |
| Alumno sin cobro | ✅ «Sin fecha de cobro» y «Configurar cobro» |
| Alumno pausado (y reactivarlo eligiendo fecha) | ✅ |
| Alumno sin cuenta | ✅ «Sin entrar», «Invitar», etiqueta «Sin correo» |
| Nombre y objetivo muy largos, monto de $12,500.50 | ✅ se acomodan en varias líneas, nada se sale |

## Errores encontrados y corregidos

| # | Área | Qué pasaba | Dónde | Cómo se corrigió | Cómo se comprobó | Commit |
|---|---|---|---|---|---|---|
| 1 | Profe | En Clientes, antes del mediodía, a quien entrenó **ayer** le salía «Entrenó hoy» (y a quien entrenó hace 2 días, «ayer»). Contaba horas desde el mediodía del día del entreno, no días de calendario. | `docs/js/ui.js:379` (`UI.hace`) | Cuenta días de calendario con `DB.hoyISO`. | Fórmula vieja a las 10 a. m.: ayer → 0 días («hoy»). Nueva: hoy → «Entrenó hoy», ayer → «Entrenó ayer», hace 2 días → «Hace 2 días». | `6caeefa` |
| 2 | Alumno | Si el alumno dejaba un entreno a medias y volvía días después, «Hoy» ya no lo ofrecía, pero al abrir la rutina se cargaban las series viejas y el cronómetro marcaba **4320:01** (3 días). Al guardar, la sesión quedaba con 300 min. | `docs/js/cliente.js:314` | Un entreno empezado hace más de 36 h se empieza de cero (la misma regla que ya usaba «Hoy»). | Con avance de hace 3 días: antes 4320:01 y 1 serie hecha; después 0:01 y 0 series. Con avance de hace 2 h se sigue retomando (120:01, 1 serie, tarjeta «Seguir» en Hoy). | `18588af` |
| 3 | Admin | Dentro de la cuenta de un alumno, «Ya pagué» decía «Le avisamos a tu profe ✓» y «Cambiar foto» decía «Foto actualizada ✓», pero no se guardaba nada: las dos funciones de la base trabajan con la cuenta que entra (la del admin). | `docs/js/cliente.js:215` y `:655` | Como admin, muestran un aviso que explica que eso lo hace el alumno (igual que ya hacía «Pedir ayuda»). | Antes: aviso de éxito y `pago_avisado` seguía vacío. Después: aviso claro al admin; el alumno real sigue avisando bien (`pago_avisado` guardado). | `912fbca` |
| 4 | Compartido | El service worker guardaba una copia nueva de `index.html?_=…` cada vez que la app revisa si hay versión nueva (al abrirla y cada 5 min): la caché del celular crecía sin límite dentro de cada versión. También guardaba respuestas con error (404). Faltaba `icono-180.png` (el de iPhone) en la lista `BASE`. | `docs/sw.js:16-20` | Esas revisiones van directo a la red y solo se guardan respuestas correctas. Se agregó el icono a `BASE`. | Simulación en Node del service worker (el navegador de pruebas no deja instalarlo): antes 5 revisiones = 5 copias + la del 404; después 0 copias de revisiones y ninguna del 404. | `a0b6181` |

## Cobros (revisión a fondo)

Pedido extra de Miguel: dejar Cobros lo más profesional posible **sin funciones nuevas**. Todo va en el commit `5017815` (versión `20261203i`). No hace falta SQL.

### Lo que encontré y corregí
| # | Qué pasaba | Cómo quedó | Cómo se comprobó |
|---|---|---|---|
| C1 | **Dos profes podían registrar el mismo mes dos veces.** Si Aimeé tenía Cobros abierto y Jorge ya había marcado el pago, el «Pagado» de Aimeé guardaba otro pago del mismo mes. Y si los dos tocaban a la vez, quedaban dos. «Cobrado» sumaba los dos. | Antes de guardar, la app vuelve a leer al alumno y su historial. Si el mes ya está pagado, no lo repite y avisa «Este pago ya lo registró alguien más». Si dos guardan al mismo tiempo, se queda el primero y el otro se borra solo. | Demo: pantalla vieja → aviso y 1 solo pago. Guardado simultáneo simulado → 1 solo pago. Triple toque en «Pagado» → 1 pago. |
| C2 | **«Por cobrar este mes» se quedaba corto** con alumnos que deben varios meses: contaba una sola mensualidad. Con Sofía debiendo oct, nov y dic a $1,200 marcaba $1,800 en vez de $4,200. | Suma cada mensualidad pendiente hasta fin de mes. Si alguien no tiene monto, abajo dice «Sin contar 1 alumno sin monto». | Pruebas nuevas (3 × $1,200 = $3,600). Demo: el total de la pantalla coincide con el cálculo a partir del historial (Cobrado $2,400 = suma de pagos del mes; Por cobrar $1,800). |
| C3 | Quien debía varios meses aparecía igual que quien debía uno («Venció el 30 oct»). No se veía que cada «Pagado» cubre un solo mes. | Lista: «Debe 2 mensualidades desde el 30 oct · $2,400». Ficha: «Debe 2 mensualidades: 30 oct, 30 nov ($2,400). Cada «Pagado» registra una, empezando por la más antigua.» | Pruebas y demo. |
| C4 | **«Deshacer» de la ficha podía dejar mal la fecha** si después se cambió la fecha de inicio o se reactivó al alumno: regresaba el próximo pago a un día de cobro viejo. | Solo se ofrece en el pago que dejó el próximo pago donde está. Al tocarlo, se revisa con los datos del momento (por si otro profe cambió algo). El «Deshacer» del aviso hace la misma revisión. | 8 pruebas nuevas. Demo: deshacer 2 pagos seguidos (dic → nov → oct), el botón desaparece cuando ya no aplica y no se ofrece tras cambiar la fecha de inicio. |
| C5 | **«Pagado» en un alumno al corriente adelantaba un mes con un toque**, sin preguntar. | Pide confirmar: «¿Registrar un pago adelantado? … su próximo pago pasa al 6 de febrero de 2027». Si se cancela, el botón sigue funcionando. | Demo: cancelar no guarda nada; el botón queda activo. |
| C6 | Monto escrito «1.200» se guardaba como **$1.20**. | Se lee como $1,200 (punto de miles). También acepta «$1,200», «1 200» y «650.50». | 7 pruebas nuevas. Demo: «1.500» → $1,500. |
| C7 | Textos: la etiqueta de Clientes decía «Vence en 3 d». El historial del profe decía «Pagó el 3 dic · Mensualidad del 30 nov» y el del alumno lo decía al revés. | «Vence mañana» / «Vence en 3 días». Los dos historiales dicen «Mensualidad del 30 nov» y abajo «Pagada el 3 dic». | Pruebas y demo. |
| C8 | Botones de 36 px en las filas de cobro («Pagado» y WhatsApp) y «Deshacer» del aviso con poca área para tocar. | 40 px y más área para «Deshacer». Mismos componentes y colores. | Medido en el demo a 375×812. Nada se sale a lo ancho. |

### Lo que revisé y está bien
- **Fechas:** días 29, 30 y 31, febrero y año bisiesto, cambio de año, pagar el mismo día que vence, pausar y reactivar, cambiar la fecha de inicio. Hay 22 pruebas nuevas de fechas y reglas; en total, cobros pasa de 54 a 90 pruebas.
- **Zona horaria de México:** a las 11:30 p. m. del 30 nov la app usa el 30 nov, no el 1 dic (comprobado en el navegador con horario de México). El programa de correos y `recordatorios_del_dia()` usan `America/Mexico_City`.
- **«Ya pagué»:** el alumno queda «por confirmar» y no cuenta hasta que el profe confirma. El globito de Inicio lo suma y desaparece al confirmar.
- **Textos de WhatsApp y correos:** usan las mismas fórmulas en la app y en el programa de Google (montos «$1,200», fechas «domingo 6 de diciembre»). No los cambié, así que el programa de Google no necesita actualizarse.

### Lo que no pude probar en Cobros
- Dos celulares reales guardando en el mismo segundo contra Supabase. La protección es de la app: guarda, revisa el historial y borra el repetido. Se simuló en el demo. La única protección total sería una regla en la base (un pago por alumno y mes). La dejo como propuesta porque requiere SQL.
- El correo diario al profe dice «Venció el 30 de octubre» aunque el alumno deba 2 meses. Para decir cuántos meses debe, el programa de Google necesita la fecha de inicio, que hoy no recibe (requiere SQL). Queda como propuesta.

### Propuestas de Cobros (sin construir)
- **Regla en la base: un solo pago por alumno y mes** (SQL nuevo, pequeño). Cierra del todo el caso de dos celulares guardando en el mismo segundo.
- **Correo al profe con el número de meses que debe cada alumno** (SQL + programa de Google, pequeño-mediano).

## Revisión de código (lo delicado)

| Tema | Resultado | Archivo |
|---|---|---|
| Qué datos ve cada rol | ✅ Las reglas de la base las cubren las pruebas `equipo-sql` (60) y `ayuda-sql` (13). En la app: el miembro no ve marca, datos de pago ni interruptores del dueño; el alumno lee su ficha con `mi_cliente()` (sin notas privadas); el admin no puede enviar solicitudes de ayuda a nombre del alumno. | `entrenador.js:1317-1341`, `db.js:66-68`, `cliente.js:184` |
| Fechas de cobro: fin de mes, año nuevo, bisiesto | ✅ Cálculo en UTC sobre fechas sin hora; las pruebas cubren 31→28/29 feb, 15 dic→15 ene, cruce de año. | `cobros.js:14-15, 42, 66`; `pruebas/cobros.test.js:12-46` |
| Zona horaria | ✅ `DB.hoyISO` usa la fecha local del celular; el programa de correos y `recordatorios_del_dia()` usan `America/Mexico_City`. Observación sin efecto: `pagos.pagado_el` tiene como valor por defecto la fecha UTC, pero la app siempre manda la fecha local. | `db.js:16`, `apps-script/Codigo.gs:16`, `supabase/equipo.sql:245`, `supabase/pagos.sql:27` |
| Errores que no se atrapan | ✅ Cada pantalla corre dentro de un `try` que muestra «Algo salió mal» (`app.js:164`); las consultas opcionales llevan `.catch`. En el recorrido no hubo ni un error sin atrapar. | `app.js:164` |
| Falta un SQL nuevo | ✅ `DB.cobrosListos()`, `DB.ayudaLista()` y `APP.equipoListo` esconden cada sección sin errores (probado con las 3 banderas). | `db.js:399-410`, `app.js:114-123` |
| Service worker | ✅ tras el arreglo 4: los 10 archivos de `index.html` están en `BASE` con la misma versión (`20261203h`) que `VERSION`. | `index.html`, `sw.js:2-4` |
| Código sin efecto (no es error) | Rama `e.estado === "inactivo"` que nunca se cumple dentro de la tarjeta de mensualidad. Se deja. | `entrenador.js:743` |

## Lo que no se pudo probar
- **Supabase real:** reglas de permisos en vivo, el panel de admin con datos reales (en el demo sale todo en cero porque sus funciones solo existen en Supabase) y la subida de fotos. Las reglas sí se probaron con PGlite (equipo 60/60, ayuda 13/13).
- **Gmail y el programa de Google:** solo con la prueba simulada (`correos.test.js`, 61/61). Los cambios de hoy no tocan los correos.
- **Service worker dentro del navegador:** el navegador de pruebas rechaza instalarlo; se comprobó con una simulación en Node.
- **Celular real:** instalar la app, abrirla sin conexión, abrir WhatsApp y la cámara.
- **Animaciones:** el navegador de pruebas tiene «reducir movimiento».

Pasos para Miguel (opcional, 2 minutos): abre la app en tu celular, ciérrala y vuelve a abrirla; debe quedar en la versión nueva sola. Si quieres confirmar el error 1, mañana antes del mediodía revisa Clientes: quien entrenó hoy debe decir «Entrenó ayer».

## Mejoras propuestas (sin construir), de más a menos valor

| # | Qué es | A quién le sirve | Por qué | Costo | SQL / Google |
|---|---|---|---|---|---|
| 1 | **Aviso inmediato cuando un alumno pide ayuda** (correo al profe en ese momento, no solo el globito en Inicio). | Jorge | Es lo más delicado de la app y hoy Jorge solo se entera si abre Inicio. Un día sin abrirla es un día sin responder a alguien que la está pasando mal. | Mediano | Sí: SQL (marcar solicitudes avisadas) y el programa de Google |
| 2 | **Mensaje claro sin conexión** («No hay internet. Tu avance está guardado en tu celular») en vez de «Algo salió mal». | Alumnos | En el gimnasio la señal suele ser mala. Hoy, si la base no responde, sale un mensaje genérico (supuesto por el código, no probado en celular). | Pequeño | No |
| 3 | **Regla en la base: un solo pago por alumno y mes.** (La confirmación del pago adelantado que estaba aquí ya se hizo: C5.) | Jorge y Aimeé | La app ya evita los pagos repetidos (C1), pero solo la base lo garantiza al 100 % si dos celulares guardan en el mismo segundo. | Pequeño | Sí: SQL nuevo |
| 4 | **Quién registró cada pago** (Jorge o Aimeé) en el historial del alumno. | Jorge y Aimeé | Con dos profes marcando pagos, no se sabe quién recibió el dinero si algo no cuadra. | Mediano | Sí: columna nueva en `pagos` |
| 5 | **Correo diario al profe con cuántos meses debe cada alumno.** (El aviso de «sin monto» que estaba aquí ya se hizo: C2.) | Jorge | La app ya dice «Debe 2 mensualidades» (C3), pero el correo todavía dice solo la primera fecha. | Pequeño-mediano | Sí: SQL y el programa de Google |
| 6 | **Aclarar la escala en «¿Cómo te sientes?»** para hinchazón, antojos y estrés: decir «carita feliz = estás bien» en vez de solo «Califica del 1 al 5». | Alumnos y Jorge | La app trata 1-2 como malo (Jorge ve «↓ Estrés»), pero «5 en Estrés» puede leerse como «mucho estrés». Si un alumno lo entiende al revés, la alerta de Jorge sale al revés. | Pequeño | No |
| 7 | **Dentro de la cuenta de un alumno, «Cerrar sesión» del perfil debería ser «Salir de la cuenta».** Hoy cierra la sesión del admin por completo. | Miguel | Un toque te saca de Pulso en vez de regresarte al panel. | Pequeño | No |
| 8 | **Aimeé ve su propia foto o iniciales arriba**, no las del dueño (el saludo ya usa su nombre). | Aimeé | Pequeña señal de que está en su cuenta y no en la de Jorge. | Pequeño | No |
| 9 | **Una rutina sin ejercicios no dice «~10 min».** | Jorge | Dato que no es cierto al empezar una rutina nueva. | Pequeño | No |
| 10 | **Datos de ejemplo para el panel de admin en el demo.** | Miguel | Hoy el panel sale en cero en el demo y no se puede revisar sin tocar la base real. | Pequeño | No |

## Decisiones que tomé
- Contar el «Entrenó ayer» por días de calendario y no por horas: es lo que entiende cualquiera.
- Usar 36 h como límite para retomar un entreno: ya era la regla de «Hoy»; solo faltaba en la pantalla del entreno.
- Para el admin, avisar en vez de guardar con otro camino: así no se tocan permisos ni SQL, y es el mismo patrón que ya usa «Pedir ayuda».
- Tratar «~10 min en rutina vacía», el «Pagado» adelantado y el «Cerrar sesión» del admin como mejoras y no como errores: no rompen nada y cambiarlos es cuestión de criterio.

## El prompt no decía…
- Cómo probar el service worker si el navegador de pruebas no deja instalarlo: lo simulé en Node (script fuera del repo).
- La nota de la carpeta compartida (`AYUDA-estado.md`) estaba vieja: lo de «Pedir ayuda» ya estaba hecho y publicado, así que no la usé.
