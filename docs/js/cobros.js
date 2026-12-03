/* Pulso · mensualidades: cálculo de fechas, estados y textos (funciones puras).
   Se usa en el navegador (window.COBROS) y en Node para las pruebas (module.exports).
   Todas las fechas son texto "AAAA-MM-DD", sin horas, para no depender de la zona horaria. */
(function (raiz) {
  "use strict";
  var MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  var MESES_C = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  var DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  var AVISO_DIAS = 5; // días antes del vencimiento en que empieza el aviso

  function dos(n) { return (n < 10 ? "0" : "") + n; }
  function partes(iso) { var p = String(iso).slice(0, 10).split("-"); return { a: +p[0], m: +p[1], d: +p[2] }; }
  function armar(a, m, d) { return a + "-" + dos(m) + "-" + dos(d); }
  function diasDelMes(a, m) { return new Date(Date.UTC(a, m, 0)).getUTCDate(); } // m: 1-12
  function ms(iso) { var p = partes(iso); return Date.UTC(p.a, p.m - 1, p.d); }
  function valida(iso) { return typeof iso === "string" && /^\d{4}-\d{2}-\d{2}/.test(iso); }

  /* Un mes después de fechaISO, en el día ancla (o el último día si el mes es más corto).
     31 ene → 28 feb → 31 mar: el ancla (31) se conserva aunque febrero sea corto. */
  function sumarMes(fechaISO, diaAncla) {
    var p = partes(fechaISO), ancla = diaAncla || p.d;
    var a = p.a, m = p.m + 1;
    if (m > 12) { m = 1; a++; }
    return armar(a, m, Math.min(ancla, diasDelMes(a, m)));
  }
  /* El mes número k contado desde el inicio (k = 0 es el propio inicio) */
  function mesN(inicioISO, k) {
    var p = partes(inicioISO), t = (p.m - 1) + k, a = p.a + Math.floor(t / 12), m = (t % 12 + 12) % 12 + 1;
    return armar(a, m, Math.min(p.d, diasDelMes(a, m)));
  }
  /* Primer vencimiento que cae en desdeISO o después, contando cada mes desde la fecha de inicio.
     Si el inicio es hoy o en el futuro, el primer pago es el propio inicio. */
  function siguienteVencimiento(inicioISO, desdeISO) {
    if (!valida(inicioISO)) return null;
    if (!desdeISO || inicioISO.slice(0, 10) >= desdeISO.slice(0, 10)) return inicioISO.slice(0, 10);
    var a = partes(inicioISO), b = partes(desdeISO);
    var k = Math.max(0, (b.a - a.a) * 12 + (b.m - a.m) - 1);
    var f = mesN(inicioISO, k);
    while (f < desdeISO.slice(0, 10)) { k++; f = mesN(inicioISO, k); }
    return f;
  }
  function sumarDias(iso, n) { var p = partes(iso), d = new Date(Date.UTC(p.a, p.m - 1, p.d + n)); return armar(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }
  /* Último vencimiento que cae en hastaISO o antes (null si el inicio es posterior) */
  function ultimoVencimiento(inicioISO, hastaISO) {
    if (!valida(inicioISO) || inicioISO.slice(0, 10) > hastaISO.slice(0, 10)) return null;
    var sig = siguienteVencimiento(inicioISO, sumarDias(hastaISO, 1)), p = partes(inicioISO), k = 0;
    // el anterior a "sig" en la serie mensual del inicio
    var a = partes(sig); k = (a.a - p.a) * 12 + (a.m - p.m) - 1;
    return mesN(inicioISO, Math.max(0, k));
  }
  /* Al poner (o cambiar) la fecha de inicio:
     - yaPago = false y el inicio es hoy o antes → el pago de este periodo queda pendiente:
       el próximo es el último vencimiento (hoy o antes), así que sale vencido si ya pasó.
     - yaPago = false y el inicio es futuro → el propio inicio.
     - yaPago = true y el inicio es hoy o antes → el pago de este periodo ya está hecho:
       se registra el último vencimiento (hoy o antes) como pagado y el próximo es el
       siguiente vencimiento ESTRICTAMENTE después de hoy. */
  function primerCobro(inicioISO, hoyISO, yaPago) {
    if (!valida(inicioISO)) return { proximo: null, periodoPagado: null };
    if (inicioISO.slice(0, 10) <= hoyISO) {
      if (yaPago) return { proximo: siguienteVencimiento(inicioISO, sumarDias(hoyISO, 1)), periodoPagado: ultimoVencimiento(inicioISO, hoyISO) };
      return { proximo: ultimoVencimiento(inicioISO, hoyISO), periodoPagado: null };
    }
    return { proximo: siguienteVencimiento(inicioISO, hoyISO), periodoPagado: null };
  }
  function diasEntre(desdeISO, hastaISO) { return Math.round((ms(hastaISO) - ms(desdeISO)) / 864e5); }
  function diaAncla(c) { return c && valida(c.cobro_inicio) ? partes(c.cobro_inicio).d : null; }
  /* Fecha del siguiente pago del alumno (lo guardado; si falta, se calcula desde el inicio) */
  function proximo(c, hoyISO) {
    if (!c) return null;
    if (valida(c.cobro_proximo)) return c.cobro_proximo.slice(0, 10);
    if (valida(c.cobro_inicio)) return siguienteVencimiento(c.cobro_inicio, hoyISO);
    return null;
  }

  /* Estado del cobro de un alumno:
     - "inactivo": pausado (sin cobro ni recordatorios)
     - "sin": sin fecha de inicio (no se le cobra)
     - "por_confirmar": el alumno avisó que ya pagó
     - "vencido": la fecha ya pasó
     - "por_vencer": faltan de 0 a 5 días
     - "al_corriente": faltan más de 5 días */
  function estadoCobro(c, hoyISO) {
    var r = { estado: "sin", dias: null, proximo: null, monto: montoDe(c) };
    if (!c) return r;
    if (c.activo === false) { r.estado = "inactivo"; return r; }
    var f = proximo(c, hoyISO);
    if (!f) return r;
    r.proximo = f; r.dias = diasEntre(hoyISO, f);
    if (c.pago_avisado) r.estado = "por_confirmar";
    else if (r.dias < 0) {
      r.estado = "vencido";
      // Cuántas mensualidades ya vencieron sin pagar (hoy cuenta como por vencer, no como vencida)
      var g = f, an = diaAncla(c) || partes(f).d; r.pendientes = 0;
      while (g < hoyISO && r.pendientes < 120) { r.pendientes++; g = sumarMes(g, an); }
    }
    else if (r.dias <= AVISO_DIAS) r.estado = "por_vencer";
    else r.estado = "al_corriente";
    return r;
  }
  /* Mensualidades sin pagar desde el próximo pago hasta hastaISO (incluida), en orden.
     Cada «Pagado» cubre una sola; si debe varios meses, hay que registrar cada una. */
  function pendientes(c, hastaISO) {
    var e = estadoCobro(c, hastaISO), r = [];
    if (!e.proximo || e.estado === "inactivo") return r;
    var f = e.proximo, ancla = diaAncla(c) || partes(f).d;
    while (f <= hastaISO && r.length < 120) { r.push(f); f = sumarMes(f, ancla); }
    return r;
  }
  /* Lo que falta cobrarle hasta hastaISO (fin de mes): monto × mensualidades pendientes. Sin monto → 0 */
  function porCobrarHasta(c, hastaISO) { var m = montoDe(c); return m ? m * pendientes(c, hastaISO).length : 0; }
  /* «Deshacer» un pago solo tiene sentido si es el que dejó el próximo pago donde está ahora.
     Si después se cambió la fecha de inicio o se reactivó al alumno, ya no se ofrece. */
  function deshacible(pago, c) {
    if (!pago || !c || !valida(pago.periodo) || !valida(c.cobro_proximo)) return false;
    var per = pago.periodo.slice(0, 10), p = partes(per), ancla = diaAncla(c) || p.d;
    if (valida(c.cobro_inicio) && per < c.cobro_inicio.slice(0, 10)) return false; // de antes de la fecha de inicio actual
    if (p.d !== Math.min(ancla, diasDelMes(p.a, p.m))) return false;                // de otro día de cobro
    return sumarMes(per, ancla) === c.cobro_proximo.slice(0, 10);
  }
  /* Monto escrito por el profe: «1200», «$1,200», «1 200», «650.50» y también «1.200» (punto de miles) */
  function leerMonto(txt) {
    var t = String(txt == null ? "" : txt).replace(/[$\s]/g, "");
    if (t === "") return null;
    if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
    else t = t.replace(/,/g, "");
    var n = Number(t);
    return isFinite(n) && n >= 0 && /^\d+(\.\d+)?$/.test(t) ? n : NaN;
  }
  var ORDEN = { vencido: 0, por_confirmar: 1, por_vencer: 2, al_corriente: 3, sin: 4, inactivo: 5 };
  var NOMBRE = { vencido: "Vencido", por_confirmar: "Por confirmar", por_vencer: "Por vencer", al_corriente: "Al corriente", sin: "Sin fecha", inactivo: "Pausado" };

  function montoDe(c) { var n = c && c.cobro_monto; if (n === null || n === undefined || n === "") return null; n = Number(n); return isFinite(n) && n > 0 ? n : null; }
  /* $1,500 · $600 · $650.50 */
  function textoMonto(n) {
    n = Number(n); if (!isFinite(n)) return "";
    var ent = Math.floor(Math.abs(n)), dec = Math.round((Math.abs(n) - ent) * 100);
    if (dec === 100) { ent++; dec = 0; }
    return "$" + String(ent).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (dec ? "." + dos(dec) : "");
  }
  function anioSiDistinto(iso, hoyISO) { return hoyISO && partes(iso).a !== partes(hoyISO).a ? " de " + partes(iso).a : ""; }
  /* "lunes 30 de noviembre" */
  function fechaLarga(iso, hoyISO) { var p = partes(iso); return DIAS[new Date(ms(iso)).getUTCDay()] + " " + p.d + " de " + MESES[p.m - 1] + anioSiDistinto(iso, hoyISO); }
  /* "30 de noviembre" */
  function fechaMedia(iso, hoyISO) { var p = partes(iso); return p.d + " de " + MESES[p.m - 1] + anioSiDistinto(iso, hoyISO); }
  /* "30 nov" */
  function fechaCorta(iso, hoyISO) { var p = partes(iso); return p.d + " " + MESES_C[p.m - 1] + (hoyISO && p.a !== partes(hoyISO).a ? " " + p.a : ""); }

  /* Mensaje de WhatsApp del profe al alumno. Versión "vencido" si la fecha ya pasó; si no, "por vencer". */
  function textoWhatsApp(c, datosPago, hoyISO) {
    var e = estadoCobro(c, hoyISO), f = e.proximo;
    var nombre = String((c && c.nombre) || "").trim().split(/\s+/)[0] || "";
    var monto = e.monto ? " de " + textoMonto(e.monto) : "";
    var datos = String(datosPago || "").trim();
    datos = datos ? " " + datos : "";
    if (!f) return "Hola " + nombre + "," + datos + " ¡Gracias!";
    if (e.dias < 0) return "Hola " + nombre + ", tu mensualidad" + monto + " venció el " + fechaMedia(f, hoyISO) + ". Cuando puedas, me confirmas tu pago." + datos + " ¡Gracias!";
    return "Hola " + nombre + ", te recuerdo que tu mensualidad" + monto + " vence el " + fechaLarga(f, hoyISO) + "." + datos + " ¡Gracias!";
  }
  /* Teléfono para wa.me: solo dígitos; si son 10 (México), se antepone 52 */
  function telWhatsApp(tel) { var t = String(tel || "").replace(/\D/g, ""); return t.length === 10 ? "52" + t : t; }
  function enlaceWhatsApp(c, datosPago, hoyISO) { return "https://wa.me/" + telWhatsApp(c && c.telefono) + "?text=" + encodeURIComponent(textoWhatsApp(c, datosPago, hoyISO)); }

  /* Etiqueta corta para la lista de Clientes ("" si no hace falta) */
  function etiqueta(e) {
    if (e.estado === "vencido") return "Pago vencido";
    if (e.estado === "por_confirmar") return "Por confirmar";
    if (e.estado === "por_vencer") return e.dias === 0 ? "Vence hoy" : e.dias === 1 ? "Vence mañana" : "Vence en " + e.dias + " días";
    return "";
  }
  /* Línea descriptiva: "Vence el 30 nov · $600" */
  function detalle(e, hoyISO) {
    var m = e.monto ? " · " + textoMonto(e.monto) : "";
    if (e.estado === "sin") return "Sin fecha de cobro";
    if (e.estado === "inactivo") return "Pausado";
    if (e.estado === "por_confirmar") return "Avisó que ya pagó" + m;
    if (e.estado === "vencido") {
      // Debe más de un mes: se dice cuántas y el total, para que cuadre con «Por cobrar»
      var n = e.pendientes || 1;
      if (n > 1) return "Debe " + n + " mensualidades desde el " + fechaCorta(e.proximo, hoyISO) + (e.monto ? " · " + textoMonto(e.monto * n) : "");
      return "Venció el " + fechaCorta(e.proximo, hoyISO) + (e.dias === -1 ? " (ayer)" : " (hace " + -e.dias + " días)") + m;
    }
    if (e.dias === 0) return "Vence hoy" + m;
    if (e.dias === 1) return "Vence mañana" + m;
    return "Vence el " + fechaCorta(e.proximo, hoyISO) + m;
  }
  /* El alumno no tiene a dónde recibir el correo de la fase 2: sin cuenta y sin correo anotado */
  function sinCorreo(c) { return !(c && c.user_id) && !String((c && c.email) || "").trim(); }

  var COBROS = {
    AVISO_DIAS: AVISO_DIAS, ORDEN: ORDEN, NOMBRE: NOMBRE,
    sumarMes: sumarMes, siguienteVencimiento: siguienteVencimiento, ultimoVencimiento: ultimoVencimiento, primerCobro: primerCobro, sumarDias: sumarDias, estadoCobro: estadoCobro, textoWhatsApp: textoWhatsApp,
    diasEntre: diasEntre, diaAncla: diaAncla, proximo: proximo, montoDe: montoDe, textoMonto: textoMonto,
    fechaLarga: fechaLarga, fechaMedia: fechaMedia, fechaCorta: fechaCorta, telWhatsApp: telWhatsApp, enlaceWhatsApp: enlaceWhatsApp,
    etiqueta: etiqueta, detalle: detalle, sinCorreo: sinCorreo,
    pendientes: pendientes, porCobrarHasta: porCobrarHasta, deshacible: deshacible, leerMonto: leerMonto
  };
  if (typeof module !== "undefined" && module.exports) module.exports = COBROS;
  if (raiz) raiz.COBROS = COBROS;
})(typeof window !== "undefined" ? window : null);
