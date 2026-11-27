/**
 * Pulso · textos y diseño de los correos.
 * Las fechas y los textos de WhatsApp siguen las mismas reglas que la app (docs/js/cobros.js).
 */

var URL_APP = "https://m1guelmartineztlapa-cmd.github.io/pulso/";
var URL_COBROS = URL_APP + "#/cobros";
var AZUL = "#3B7BFF";
var MESES_ = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
var DIAS_ = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/* ───── Utilidades ───── */
function esc_(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]; });
}
function partes_(iso) { var p = String(iso).slice(0, 10).split("-"); return { a: +p[0], m: +p[1], d: +p[2] }; }
function diasEntre_(desde, hasta) { var a = partes_(desde), b = partes_(hasta); return Math.round((Date.UTC(b.a, b.m - 1, b.d) - Date.UTC(a.a, a.m - 1, a.d)) / 864e5); }
function anio_(iso, hoy) { return hoy && partes_(iso).a !== partes_(hoy).a ? " de " + partes_(iso).a : ""; }
/** "lunes 30 de noviembre" */
function fechaLarga_(iso, hoy) { var p = partes_(iso); return DIAS_[new Date(Date.UTC(p.a, p.m - 1, p.d)).getUTCDay()] + " " + p.d + " de " + MESES_[p.m - 1] + anio_(iso, hoy); }
/** "30 de noviembre" */
function fechaMedia_(iso, hoy) { var p = partes_(iso); return p.d + " de " + MESES_[p.m - 1] + anio_(iso, hoy); }
function monto_(n) { if (n === null || n === undefined || n === "") return null; n = Number(n); return isFinite(n) && n > 0 ? n : null; }
/** $1,500 · $600 · $650.50 */
function textoMonto_(n) {
  n = Number(n); var ent = Math.floor(Math.abs(n)), dec = Math.round((Math.abs(n) - ent) * 100);
  if (dec === 100) { ent++; dec = 0; }
  return "$" + String(ent).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (dec ? "." + (dec < 10 ? "0" : "") + dec : "");
}
function primerNombre_(n) { return String(n || "").trim().split(/\s+/)[0] || ""; }
function remitente_(marca) { marca = String(marca || "").trim(); return !marca || /^pulso$/i.test(marca) ? "Pulso" : marca + " · Pulso"; }
function telWa_(t) { t = String(t || "").replace(/\D/g, ""); return t.length === 10 ? "52" + t : t; }

/** Mismo texto que la app: versión «vencido» si la fecha ya pasó; si no, «por vencer». */
function textoWhatsApp_(al, datosPago, hoy) {
  var nombre = primerNombre_(al.nombre), m = monto_(al.cobro_monto), f = String(al.cobro_proximo).slice(0, 10);
  var de = m ? " de " + textoMonto_(m) : "", datos = String(datosPago || "").trim();
  datos = datos ? " " + datos : "";
  if (diasEntre_(hoy, f) < 0) return "Hola " + nombre + ", tu mensualidad" + de + " venció el " + fechaMedia_(f, hoy) + ". Cuando puedas, me confirmas tu pago." + datos + " ¡Gracias!";
  return "Hola " + nombre + ", te recuerdo que tu mensualidad" + de + " vence el " + fechaLarga_(f, hoy) + "." + datos + " ¡Gracias!";
}
function enlaceWhatsApp_(al, datosPago, hoy) { return "https://wa.me/" + telWa_(al.telefono) + "?text=" + encodeURIComponent(textoWhatsApp_(al, datosPago, hoy)); }

/* ───── Diseño común (estilos en línea para Gmail; fondo claro) ───── */
function boton_(texto, url, color) {
  return '<a href="' + esc_(url) + '" style="display:inline-block;background:' + (color || AZUL) + ';color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 22px;border-radius:999px">' + esc_(texto) + "</a>";
}
function marco_(marca, contenido, pie) {
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="margin:0;padding:0;background:#F2F4F8;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1B2233">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2F4F8"><tr><td align="center" style="padding:24px 12px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">' +
    '<tr><td style="padding:0 6px 14px;font-size:15px;font-weight:800;color:' + AZUL + '">' + esc_(marca || "Pulso") + "</td></tr>" +
    '<tr><td style="background:#ffffff;border-radius:18px;padding:26px 22px;border:1px solid #E3E7EF">' + contenido + "</td></tr>" +
    '<tr><td style="padding:16px 8px 0;font-size:12.5px;line-height:1.5;color:#6B7385">' + pie + "</td></tr>" +
    "</table></td></tr></table></body></html>";
}

/* ───── Correo al alumno ───── */
function correoAlumno_(a, hoy) {
  var f = String(a.cobro_proximo).slice(0, 10), dias = diasEntre_(hoy, f), m = monto_(a.cobro_monto);
  var cuando = dias === 0 ? "vence hoy, " + fechaLarga_(f, hoy) : dias === 1 ? "vence mañana, " + fechaLarga_(f, hoy) : "vence el " + fechaLarga_(f, hoy);
  var frase = "Te recordamos que tu mensualidad" + (m ? " de " + textoMonto_(m) : "") + " " + cuando + ".";
  var datos = String(a.datos_pago || "").trim(), profe = primerNombre_(a.profe) || "tu profe", marca = String(a.marca || "").trim() || "Pulso";

  var html = '<p style="margin:0 0 6px;font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#6B7385">Mensualidad</p>' +
    '<h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;color:#1B2233">Hola ' + esc_(primerNombre_(a.nombre)) + "</h1>" +
    '<p style="margin:0 0 18px;font-size:16px;line-height:1.5">' + esc_(frase) + "</p>" +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px"><tr>' +
    '<td style="background:#EEF3FF;border-radius:14px;padding:14px 16px"><div style="font-size:12.5px;color:#4A5570">Fecha de pago</div><div style="font-size:18px;font-weight:800;margin-top:2px">' + esc_(fechaMedia_(f, hoy)) + "</div></td>" +
    (m ? '<td width="12"></td><td style="background:#EEF3FF;border-radius:14px;padding:14px 16px"><div style="font-size:12.5px;color:#4A5570">Monto</div><div style="font-size:18px;font-weight:800;margin-top:2px">' + esc_(textoMonto_(m)) + "</div></td>" : "") +
    "</tr></table>" +
    (datos ? '<p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#4A5570">Datos para pagar</p><p style="margin:0 0 18px;font-size:15px;line-height:1.5;white-space:pre-wrap;background:#F7F8FB;border-radius:12px;padding:12px 14px">' + esc_(datos) + "</p>" : "") +
    '<p style="margin:0 0 18px;font-size:15px;line-height:1.5;color:#4A5570">¿Ya pagaste? Avísale a ' + esc_(profe) + " desde la app con el botón «Ya pagué».</p>" +
    boton_("Abrir mi app", URL_APP);
  var pie = "Este recordatorio te lo manda " + esc_(marca) + " a través de Pulso. Si tienes dudas, responde a este correo y le llega a " + esc_(profe) + ".";
  var texto = "Hola " + primerNombre_(a.nombre) + ",\n\n" + frase + "\n\n" + (datos ? "Datos para pagar:\n" + datos + "\n\n" : "") +
    "¿Ya pagaste? Avísale a " + profe + " desde la app con el botón «Ya pagué»: " + URL_APP + "\n\n— " + marca + " · Pulso";

  var correo = { to: a.email, subject: "Tu mensualidad vence el " + fechaLarga_(f, hoy), htmlBody: marco_(marca, html, pie), body: texto, name: remitente_(a.marca) };
  if (a.profe_email) correo.replyTo = a.profe_email;
  return correo;
}

/* ───── Correo al profe ───── */
function correoProfe_(p, hoy) {
  var lista = p.alumnos || [], n = lista.length, marca = String(p.marca || "").trim() || "Pulso";
  var filas = lista.map(function (al) {
    var f = String(al.cobro_proximo).slice(0, 10), m = monto_(al.cobro_monto), dias = diasEntre_(hoy, f);
    var det = al.estado === "por_confirmar" ? "Avisó que ya pagó · confírmalo en Cobros" :
      "Venció el " + fechaMedia_(f, hoy) + (dias === -1 ? " (ayer)" : " (hace " + -dias + " días)");
    if (m) det += " · " + textoMonto_(m);
    return { al: al, det: det, wa: enlaceWhatsApp_(al, p.datos_pago, hoy) };
  });
  var html = '<h1 style="margin:0 0 8px;font-size:22px;line-height:1.3">Hola ' + esc_(primerNombre_(p.nombre) || "") + "</h1>" +
    '<p style="margin:0 0 16px;font-size:16px;line-height:1.5">' + (n === 1 ? "Este alumno tiene" : "Estos " + n + " alumnos tienen") + " su pago pendiente. Mándales un recordatorio con un toque:</p>" +
    filas.map(function (x) {
      return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #E9ECF2"><tr>' +
        '<td style="padding:14px 0"><div style="font-size:16px;font-weight:700">' + esc_(x.al.nombre) + '</div><div style="font-size:14px;color:' + (x.al.estado === "por_confirmar" ? AZUL : "#C2304A") + ';margin-top:2px">' + esc_(x.det) + "</div></td>" +
        '<td align="right" style="padding:14px 0 14px 10px;white-space:nowrap">' +
        '<a href="' + esc_(x.wa) + '" style="display:inline-block;background:#25D366;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:9px 14px;border-radius:999px">Mandar WhatsApp</a></td></tr></table>';
    }).join("") +
    '<div style="border-top:1px solid #E9ECF2;padding-top:20px;margin-top:2px">' + boton_("Abrir Cobros", URL_COBROS) + "</div>";
  var pie = "Pulso le manda un correo a cada alumno 5 días antes de su fecha de pago. Este aviso te llega solo los días en que tienes pagos vencidos o por confirmar.";
  var texto = "Hola " + primerNombre_(p.nombre) + ",\n\n" + (n === 1 ? "Este alumno tiene" : "Estos " + n + " alumnos tienen") + " su pago pendiente:\n\n" +
    filas.map(function (x) { return "• " + x.al.nombre + " — " + x.det + "\n  WhatsApp: " + x.wa; }).join("\n\n") +
    "\n\nAbrir Cobros: " + URL_COBROS + "\n\n— Pulso";
  return {
    to: p.email,
    subject: n + (n === 1 ? " alumno con pago pendiente" : " alumnos con pago pendiente") + " · Pulso",
    htmlBody: marco_(marca, html, pie), body: texto, name: remitente_(p.marca)
  };
}

/* ───── Ejemplos para probarCorreo() y para las pruebas (datos falsos) ───── */
function correosDeEjemplo_() {
  var hoy = Utilities.formatDate(new Date(), "America/Mexico_City", "yyyy-MM-dd");
  function masDias(n) { var p = partes_(hoy), d = new Date(Date.UTC(p.a, p.m - 1, p.d + n)); return d.toISOString().slice(0, 10); }
  var datos = "Transferencia a la cuenta 1234 5678 9012 3456 (Banco Ejemplo) o efectivo en el gimnasio.";
  return {
    hoy: hoy,
    alumno: correoAlumno_({ cliente_id: "ejemplo", nombre: "Ana López", email: "alumno@ejemplo.com", cobro_proximo: masDias(3), cobro_monto: 600,
      marca: "Judo Ejemplo", profe: "Juan Pérez", datos_pago: datos, profe_email: "profe@ejemplo.com" }, hoy),
    profe: correoProfe_({ entrenador_id: "ejemplo", nombre: "Juan Pérez", marca: "Judo Ejemplo", email: "profe@ejemplo.com", datos_pago: datos, alumnos: [
      { nombre: "Carlos Ruiz", telefono: "81 1234 5678", cobro_proximo: masDias(-4), cobro_monto: null, estado: "vencido" },
      { nombre: "Sofía Méndez", telefono: "", cobro_proximo: masDias(-1), cobro_monto: 750, estado: "vencido" },
      { nombre: "Luis Pérez", telefono: "5512345678", cobro_proximo: masDias(2), cobro_monto: 600, estado: "por_confirmar" }
    ] }, hoy)
  };
}
