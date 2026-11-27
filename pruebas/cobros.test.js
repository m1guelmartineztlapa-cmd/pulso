/* Pruebas de fechas y estados de cobro. Correr con:  node pruebas/cobros.test.js */
"use strict";
var C = require("../docs/js/cobros.js");
var ok = 0, mal = 0;
function igual(real, esperado, nombre) {
  var a = JSON.stringify(real), b = JSON.stringify(esperado);
  if (a === b) { ok++; console.log("  ✓ " + nombre); }
  else { mal++; console.log("  ✗ " + nombre + "\n      esperaba: " + b + "\n      salió:    " + a); }
}

console.log("Sumar un mes (anclado al día de inicio)");
igual(C.sumarMes("2026-01-31", 31), "2026-02-28", "31 ene → 28 feb");
igual(C.sumarMes("2026-02-28", 31), "2026-03-31", "28 feb → 31 mar (vuelve al día 31)");
igual(C.sumarMes("2026-03-31", 31), "2026-04-30", "31 mar → 30 abr");
igual(C.sumarMes("2026-04-30", 31), "2026-05-31", "30 abr → 31 may");
igual(C.sumarMes("2028-01-31", 31), "2028-02-29", "31 ene → 29 feb en año bisiesto");
igual(C.sumarMes("2028-02-29", 29), "2028-03-29", "29 feb (bisiesto) → 29 mar");
igual(C.sumarMes("2028-02-29", 29) && C.sumarMes("2029-01-29", 29), "2029-02-28", "29 ene → 28 feb en año no bisiesto");
igual(C.sumarMes("2026-12-15", 15), "2027-01-15", "15 dic → 15 ene del año siguiente");
igual(C.sumarMes("2026-12-31"), "2027-01-31", "sin ancla usa el día de la fecha");

console.log("Siguiente vencimiento desde la fecha de inicio");
igual(C.siguienteVencimiento("2026-01-31", "2026-02-10"), "2026-02-28", "inicio 31 ene, hoy 10 feb → 28 feb");
igual(C.siguienteVencimiento("2026-01-31", "2026-03-01"), "2026-03-31", "inicio 31 ene, hoy 1 mar → 31 mar");
igual(C.siguienteVencimiento("2028-02-29", "2028-03-01"), "2028-03-29", "inicio 29 feb 2028, hoy 1 mar → 29 mar");
igual(C.siguienteVencimiento("2026-12-15", "2026-12-20"), "2027-01-15", "inicio 15 dic, hoy 20 dic → 15 ene");
igual(C.siguienteVencimiento("2026-10-10", "2026-11-10"), "2026-11-10", "el día del vencimiento cuenta (hoy = vencimiento)");
igual(C.siguienteVencimiento("2026-11-26", "2026-11-26"), "2026-11-26", "inicio hoy → primer pago hoy");
igual(C.siguienteVencimiento("2026-12-05", "2026-11-26"), "2026-12-05", "inicio en el futuro → primer pago en el inicio");
igual(C.siguienteVencimiento("2024-05-31", "2026-11-26"), "2026-11-30", "inicio hace años con día 31 → 30 nov");
igual(C.siguienteVencimiento(null, "2026-11-26"), null, "sin fecha de inicio → sin vencimiento");

console.log("«Ya pagó este mes» al configurar (hoy = 27 nov 2026)");
var H = "2026-11-27";
igual(C.primerCobro("2026-11-27", H, true), { proximo: "2026-12-27", periodoPagado: "2026-11-27" }, "inicio hoy + ya pagó → vence en un mes y se registra el pago de hoy");
igual(C.primerCobro("2026-11-17", H, true), { proximo: "2026-12-17", periodoPagado: "2026-11-17" }, "inicio hace 10 días + ya pagó → vence el mes siguiente y se registra el 17 nov");
igual(C.primerCobro("2026-11-27", H, false), { proximo: "2026-11-27", periodoPagado: null }, "inicio hoy sin marcar → vence hoy (pendiente)");
igual(C.estadoCobro({ activo: true, cobro_inicio: "2026-11-27", cobro_proximo: C.primerCobro("2026-11-27", H, false).proximo }, H).estado, "por_vencer", "sin marcar queda por vencer (hoy)");
igual(C.estadoCobro({ activo: true, cobro_inicio: "2026-11-27", cobro_proximo: C.primerCobro("2026-11-27", H, true).proximo }, H).estado, "al_corriente", "marcado queda al corriente");
igual(C.primerCobro("2026-11-17", H, false), { proximo: "2026-11-17", periodoPagado: null }, "inicio pasado sin marcar → queda pendiente el pago del 17 nov");
igual(C.estadoCobro({ activo: true, cobro_inicio: "2026-11-17", cobro_proximo: C.primerCobro("2026-11-17", H, false).proximo }, H).estado, "vencido", "inicio pasado sin marcar → sale vencido");
igual(C.primerCobro("2024-05-31", H, false), { proximo: "2026-10-31", periodoPagado: null }, "inicio de hace años sin marcar → solo el último mes queda pendiente (31 oct)");
igual(C.primerCobro("2026-12-05", H, false), { proximo: "2026-12-05", periodoPagado: null }, "inicio futuro sin marcar → el propio inicio");
igual(C.primerCobro("2026-12-05", H, true), { proximo: "2026-12-05", periodoPagado: null }, "inicio en el futuro → la casilla no aplica");
igual(C.primerCobro("2026-01-31", "2026-02-28", true), { proximo: "2026-03-31", periodoPagado: "2026-02-28" }, "día 31 en febrero: paga el 28 feb y sigue el 31 mar");
igual(C.primerCobro("2026-12-15", "2027-01-20", true), { proximo: "2027-02-15", periodoPagado: "2027-01-15" }, "cruce de año: paga el 15 ene y sigue el 15 feb");
igual(C.ultimoVencimiento("2026-11-28", H), null, "último vencimiento antes del inicio → ninguno");

console.log("Estados (hoy = 26 nov 2026)");
var HOY = "2026-11-26";
function cli(prox, extra) { return Object.assign({ nombre: "Ana López", activo: true, cobro_inicio: "2026-01-" + prox.slice(8), cobro_proximo: prox }, extra || {}); }
igual(C.estadoCobro(cli("2026-12-02"), HOY).estado, "al_corriente", "faltan 6 días → al corriente");
igual(C.estadoCobro(cli("2026-12-01"), HOY).estado, "por_vencer", "faltan 5 días → por vencer");
igual(C.estadoCobro(cli("2026-12-01"), HOY).dias, 5, "cuenta 5 días");
igual(C.estadoCobro(cli("2026-11-26"), HOY).estado, "por_vencer", "faltan 0 días (hoy) → por vencer");
igual(C.estadoCobro(cli("2026-11-25"), HOY).estado, "vencido", "ayer → vencido");
igual(C.estadoCobro(cli("2026-11-22"), HOY).dias, -4, "vencido hace 4 días");
igual(C.estadoCobro(cli("2026-11-22", { pago_avisado: "2026-11-26T10:00:00Z" }), HOY).estado, "por_confirmar", "avisó que pagó → por confirmar");
igual(C.estadoCobro({ nombre: "Sofía", activo: true }, HOY).estado, "sin", "sin fecha de inicio → sin cobro");
igual(C.estadoCobro(cli("2026-11-22", { activo: false }), HOY).estado, "inactivo", "pausado → fuera del cobro");
igual(C.estadoCobro({ nombre: "X", activo: true, cobro_inicio: "2026-10-28" }, HOY).proximo, "2026-11-28", "sin próximo guardado se calcula desde el inicio");
igual(C.estadoCobro({ nombre: "X", activo: true, cobro_proximo: "2026-11-28" }, HOY).estado, "por_vencer", "el alumno solo ve el próximo (sin inicio) y funciona");

console.log("Textos");
igual(C.textoMonto(600), "$600", "monto $600");
igual(C.textoMonto(1500), "$1,500", "monto con miles");
igual(C.textoMonto("650.5"), "$650.50", "monto con centavos");
igual(C.textoWhatsApp(cli("2026-11-29", { cobro_monto: 600 }), "Transferencia a la cuenta 1234.", HOY),
  "Hola Ana, te recuerdo que tu mensualidad de $600 vence el domingo 29 de noviembre. Transferencia a la cuenta 1234. ¡Gracias!", "WhatsApp por vencer con monto y datos");
igual(C.textoWhatsApp(cli("2026-11-22"), "", HOY),
  "Hola Ana, tu mensualidad venció el 22 de noviembre. Cuando puedas, me confirmas tu pago. ¡Gracias!", "WhatsApp vencido sin monto ni datos");
igual(C.textoWhatsApp(cli("2027-01-15", { cobro_monto: 600 }), "", "2026-12-12"),
  "Hola Ana, te recuerdo que tu mensualidad de $600 vence el viernes 15 de enero de 2027. ¡Gracias!", "WhatsApp con fecha del año siguiente");
igual(C.etiqueta(C.estadoCobro(cli("2026-11-29"), HOY)), "Vence en 3 d", "etiqueta vence en 3 d");
igual(C.etiqueta(C.estadoCobro(cli("2026-11-22"), HOY)), "Pago vencido", "etiqueta pago vencido");
igual(C.etiqueta(C.estadoCobro(cli("2026-12-20"), HOY)), "", "al corriente no lleva etiqueta");
igual(C.telWhatsApp("81 1234 5678"), "528112345678", "teléfono de 10 dígitos lleva 52");
igual(C.sinCorreo({ user_id: null, email: "" }), true, "sin cuenta ni correo → sin correo");
igual(C.sinCorreo({ user_id: "u1", email: "" }), false, "con cuenta → tiene correo");

console.log("\n" + ok + " pruebas bien, " + mal + " mal");
process.exit(mal ? 1 : 0);
