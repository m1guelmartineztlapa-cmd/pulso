# Pasos para Miguel · Equipo + interruptor de correos

La app nueva ya está publicada. Mientras no hagas el paso A, todo sigue igual que antes: no aparece «Equipo» ni el interruptor de correos, y nada se rompe.

---

## A. Pegar el SQL en Supabase (una sola vez)

1. Entra a **supabase.com** › tu proyecto de Pulso › menú de la izquierda **SQL Editor** › **New query**.
2. Abre en tu computadora el archivo `supabase/equipo.sql`, copia **todo** y pégalo.
3. Toca **Run**. Debe decir *Success. No rows returned*.

Orden: este archivo va **después** de los que ya corriste (`esquema.sql`, `pagos.sql`, `recordatorios.sql`). Si te sale un error que dice «Falta correr primero supabase/…sql», corre ese archivo primero y luego vuelve a correr `equipo.sql`. Se puede correr las veces que quieras.

> Recuerda: si algún día vuelves a correr `esquema.sql` completo, después hay que volver a correr los SQL añadidos, **incluido `equipo.sql`**.

---

## B. ¿El programa de correos de Google está instalado y corriendo?

1. Entra a **script.google.com** con la cuenta de Gmail de Pulso y abre el proyecto de Pulso.
2. A la izquierda, toca el reloj **Activadores**. Debe haber **uno**: `enviarRecordatorios`, «Basado en el tiempo», «Temporizador por días», «8 a. m. a 9 a. m.».
   - Si no hay ninguno, el programa **no** está corriendo (nadie recibe correos). Para instalarlo, sigue `plan/GUIA-CORREOS.md`.
3. A la izquierda, toca **Ejecuciones**. Cada día debe aparecer `enviarRecordatorios` con estado **Completado**.

No hace falta volver a pegar el código de Google: el filtro del interruptor está en la base de datos.

---

## C. Apagar los correos automáticos del profe de judo

Después del paso A, cualquiera de estas dos formas:

- **Él mismo:** en su app › **Ajustes** › sección **Cobros** › interruptor **Correos automáticos** › apagarlo. Sale el aviso «Correos automáticos apagados».
- **Tú como admin:** entra a Pulso con tu cuenta › **Usuarios** › toca al profe para entrar a su cuenta › **Ajustes** › **Cobros** › apaga **Correos automáticos** › arriba toca **Salir**.

Con el interruptor apagado: sus alumnos no reciben el correo de «tu mensualidad vence pronto», él no recibe el correo diario de vencidos, y en su pantalla **Cobros** desaparece la línea «Pulso le manda un correo…». Todo lo demás de Cobros (estados, botón de WhatsApp, «Pagado») sigue igual.

---

## D. Invitar a la novia del profe al equipo

1. El profe entra a su app › **Ajustes** › sección **Equipo** › **Invitar a otro profe** › **Mandar por WhatsApp** (o **Copiar enlace**).
2. Ella abre el enlace en su celular:
   - Si no tiene la sesión abierta, entra con **su** cuenta de entrenador (la que ya tiene, sin alumnos).
   - Le aparece «¿Unirte al equipo de …?» › toca **Unirme al equipo**.
3. Listo: su app abre los alumnos, rutinas, dietas y cobros del profe. En **Ajustes** ella ve «Eres parte del equipo de …».

Si su cuenta tuviera alumnos propios, le sale «Tu cuenta ya tiene alumnos propios y no se puede unir a otro equipo». En ese caso, que use otra cuenta o avísame.

---

## E. Pruebas con las dos cuentas reales (10 minutos)

Hazlas después de A y D. Anota cuál falla y qué mensaje salió.

| # | Quién | Dónde tocar | Qué debe pasar |
|---|---|---|---|
| 1 | Ella | **Clientes** | Ve la misma lista de alumnos que él. |
| 2 | Ella | **Clientes** › **+** › nombre «Prueba equipo» › **Crear cliente** | Se crea. |
| 3 | Él | **Clientes** (si ya la tenía abierta, ciérrala y vuelve a abrirla) | Ve a «Prueba equipo». |
| 4 | Ella | **Entreno** › una plantilla › **Usar esta plantilla** | Se crea la rutina; él la ve en su **Entreno**. |
| 5 | Ella | **Inicio** › **Cobros** › **Pagado** en un alumno de prueba | Él ve el pago en su pantalla **Cobros**. (Después él puede tocar al alumno › historial › **Deshacer** si era de prueba.) |
| 6 | Ella | **Ajustes** | **No** ve «Tu marca», logo, «Datos para pagar», el interruptor de correos, «Invitar» ni «Quitar». Solo ve «Eres parte del equipo de …» y **Salir del equipo**. |
| 7 | Ella | Abre el enlace de invitación otra vez | Dice «Ya eres parte del equipo de …». |
| 8 | Él | **Ajustes** › **Equipo** | Ve el nombre y correo de ella con el botón **Quitar**. |
| 9 | Él | **Ajustes** › **Equipo** › **Cambiar enlace de invitación** › **Cambiar enlace**. Luego ella (o tú en otro celular) abre el enlace **viejo** | Sale «Enlace no válido». Ella sigue en el equipo. |
| 10 | Ella | **Ajustes** › **Salir del equipo** › confirmar | Vuelve a su cuenta vacía. Para volver, él le manda el enlace **nuevo** y ella se une otra vez. |
| 11 | Él | **Ajustes** › **Equipo** › **Quitar** junto a ella › confirmar | Ella, al abrir la app, vuelve a su cuenta vacía. |
| 12 | Un alumno | Abre su app normal | Todo igual que antes (su marca, sus rutinas, su aviso de pago). |

Al terminar, borra a «Prueba equipo» y la rutina de prueba si no los quieren.

Si algo falla, mándame: el número de la prueba, quién la hizo y una captura del mensaje.
