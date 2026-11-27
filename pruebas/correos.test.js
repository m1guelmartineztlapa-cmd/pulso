/* Pruebas del programa de correos (Apps Script) sin Google ni Supabase.
   Carga apps-script/*.gs en una caja de arena (vm) con MailApp, UrlFetchApp, PropertiesService,
   Session, Logger, Utilities y ScriptApp simulados. Correr con:  node pruebas/correos.test.js
   Además guarda los correos de ejemplo en pruebas/salida/ para verlos en el navegador. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm");
var COBROS = require("../docs/js/cobros.js");
var RAIZ = path.join(__dirname, "..");
var CODIGO = ["Plantillas.gs", "Codigo.gs"].map(function (f) { return fs.readFileSync(path.join(RAIZ, "apps-script", f), "utf8"); }).join("\n");
var HOY = "2026-11-27";

var ok = 0, mal = 0;
function prueba(nombre, cond, detalle) {
  if (cond) { ok++; console.log("  ✓ " + nombre); }
  else { mal++; console.log("  ✗ " + nombre + (detalle !== undefined ? "\n      " + JSON.stringify(detalle) : "")); }
}

/* Caja de arena con Google simulado. o.respuesta = lo que devuelve recordatorios_del_dia (texto JSON o "") */
function caja(o) {
  o = o || {};
  var s = { enviados: [], llamadas: [], logs: [], disparadores: [], borrados: 0, cupo: o.cupo == null ? 100 : o.cupo, fallarEnvio: o.fallarEnvio || [] };
  var props = Object.assign({ SUPABASE_URL: "https://ejemplo.supabase.co/", SUPABASE_ANON_KEY: "sb_publishable_EJEMPLO", TOKEN: "clave-de-prueba" }, o.props || {});
  var ctx = {
    console: console,
    Logger: { log: function (m) { s.logs.push(String(m)); } },
    PropertiesService: { getScriptProperties: function () { return { getProperty: function (k) { return props[k] == null ? null : props[k]; } }; } },
    Session: { getEffectiveUser: function () { return { getEmail: function () { return "pulso.avisos@ejemplo.com"; } }; } },
    Utilities: { formatDate: function () { return HOY; } },
    MailApp: {
      getRemainingDailyQuota: function () { return s.cupo; },
      sendEmail: function (m) {
        s.intentos = (s.intentos || 0) + 1;
        if (s.fallarEnvio.indexOf(s.intentos) >= 0) throw new Error("Gmail rechazó el correo (simulado)");
        s.cupo--; s.enviados.push(m);
      }
    },
    UrlFetchApp: {
      fetch: function (url, op) {
        var cuerpo = JSON.parse(op.payload), nombre = url.split("/rpc/")[1];
        s.llamadas.push({ url: url, nombre: nombre, cuerpo: cuerpo, headers: op.headers });
        var txt = nombre === "recordatorios_del_dia" ? (o.respuesta === undefined ? "{}" : o.respuesta) : "";
        var codigo = o.codigo || 200;
        return { getResponseCode: function () { return codigo; }, getContentText: function () { return txt; } };
      }
    },
    ScriptApp: {
      getProjectTriggers: function () { return [{ id: 1 }, { id: 2 }]; },
      deleteTrigger: function () { s.borrados++; },
      newTrigger: function (fn) {
        var d = { fn: fn };
        var b = { timeBased: function () { return b; }, everyDays: function (n) { d.dias = n; return b; }, atHour: function (h) { d.hora = h; return b; },
          inTimezone: function (z) { d.zona = z; return b; }, create: function () { s.disparadores.push(d); return d; } };
        return b;
      }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(CODIGO, ctx, { filename: "apps-script" });
  ctx.__s = s;
  return ctx;
}
function marcados(s) { return s.llamadas.filter(function (l) { return l.nombre === "marcar_aviso"; }).map(function (l) { return l.cuerpo; }); }
function waTexto(url) { return decodeURIComponent(url.split("?text=")[1]); }

var DATOS = "Transferencia a la cuenta 1234 5678 9012 3456 (Banco Ejemplo) o efectivo en el gimnasio.";
var A1 = { cliente_id: "11111111-1111-4111-8111-111111111111", nombre: "Ana López", email: "ana@ejemplo.com", cobro_proximo: "2026-11-30", cobro_monto: 600, marca: "Judo Ejemplo", profe: "Juan Pérez", datos_pago: DATOS, profe_email: "juan@ejemplo.com" };
var A2 = { cliente_id: "22222222-2222-4222-8222-222222222222", nombre: "Beto Gómez", email: "beto@ejemplo.com", cobro_proximo: "2026-11-27", cobro_monto: null, marca: "Judo Ejemplo", profe: "Juan Pérez", datos_pago: "", profe_email: "juan@ejemplo.com" };
var P1 = { entrenador_id: "33333333-3333-4333-8333-333333333333", nombre: "Juan Pérez", marca: "Judo Ejemplo", email: "juan@ejemplo.com", datos_pago: DATOS, alumnos: [
  { cliente_id: "c1", nombre: "Carlos Ruiz", telefono: "81 1234 5678", cobro_proximo: "2026-11-23", cobro_monto: null, estado: "vencido" },
  { cliente_id: "c2", nombre: "Sofía Méndez & Hija", telefono: "", cobro_proximo: "2026-11-26", cobro_monto: 750, estado: "vencido" },
  { cliente_id: "c3", nombre: "Luis Peña", telefono: "+52 55 1234 5678", cobro_proximo: "2026-10-31", cobro_monto: 1500, estado: "vencido" }
] };

console.log("Correo al alumno");
(function () {
  var g = caja(), c = g.correoAlumno_(A1, HOY);
  prueba("asunto con día y fecha", c.subject === "Tu mensualidad vence el lunes 30 de noviembre", c.subject);
  prueba("va al correo del alumno", c.to === "ana@ejemplo.com");
  prueba("remitente «marca · Pulso»", c.name === "Judo Ejemplo · Pulso", c.name);
  prueba("responder llega al profe", c.replyTo === "juan@ejemplo.com");
  prueba("lleva el monto", c.htmlBody.indexOf("$600") >= 0 && c.body.indexOf("de $600 vence el lunes 30 de noviembre") >= 0, c.body);
  prueba("lleva los datos para pagar", c.htmlBody.indexOf("Datos para pagar") >= 0 && c.body.indexOf(DATOS) >= 0);
  prueba("HTML completo con azul de Pulso", /^<!doctype html>/.test(c.htmlBody) && c.htmlBody.indexOf("#3B7BFF") >= 0);

  var c2 = g.correoAlumno_(A2, HOY);
  prueba("sin monto: no menciona pesos", c2.htmlBody.indexOf("$") < 0 && c2.body.indexOf("$") < 0, c2.body);
  prueba("sin monto: no hay casilla de monto", c2.htmlBody.indexOf(">Monto<") < 0);
  prueba("sin datos para pagar: no sale esa sección", c2.htmlBody.indexOf("Datos para pagar") < 0);
  prueba("vence hoy lo dice así", c2.body.indexOf("vence hoy, viernes 27 de noviembre") >= 0, c2.body);
  var c3 = g.correoAlumno_(Object.assign({}, A2, { marca: "Pulso", profe_email: null }), HOY);
  prueba("marca «Pulso» no se repite en el remitente", c3.name === "Pulso", c3.name);
  prueba("sin correo del profe no pone replyTo", !("replyTo" in c3));
  var c4 = g.correoAlumno_(Object.assign({}, A1, { nombre: "<script>alert(1)</script>" }), HOY);
  prueba("escapa el HTML de los nombres", c4.htmlBody.indexOf("<script>") < 0 && c4.htmlBody.indexOf("&lt;script&gt;") >= 0);
})();

console.log("Correo al profe con 3 vencidos");
(function () {
  var g = caja(), c = g.correoProfe_(P1, HOY);
  prueba("asunto «3 alumnos con pago pendiente · Pulso»", c.subject === "3 alumnos con pago pendiente · Pulso", c.subject);
  prueba("va al correo del profe", c.to === "juan@ejemplo.com");
  var enlaces = c.htmlBody.match(/https:\/\/wa\.me\/[^"]*/g) || [];
  prueba("3 botones de WhatsApp", enlaces.length === 3, enlaces.length);
  prueba("teléfono de 10 dígitos lleva 52", enlaces[0] && enlaces[0].indexOf("https://wa.me/528112345678?text=") === 0, enlaces[0]);
  prueba("sin teléfono usa wa.me/?text=", enlaces[1] && enlaces[1].indexOf("https://wa.me/?text=") === 0, enlaces[1]);
  prueba("teléfono con +52 queda en dígitos", enlaces[2] && enlaces[2].indexOf("https://wa.me/525512345678?text=") === 0, enlaces[2]);
  var html = function (u) { return u.replace(/&amp;/g, "&"); };
  prueba("texto bien codificado (sin espacios ni & sueltos)", enlaces.every(function (u) { return !/[ \n]/.test(html(u).split("?text=")[1]) && html(u).split("?text=")[1].indexOf("&") < 0; }));
  var t0 = waTexto(html(enlaces[0])), t1 = waTexto(html(enlaces[1]));
  prueba("texto de vencido igual al de la app (sin monto)", t0 === COBROS.textoWhatsApp({ nombre: "Carlos Ruiz", activo: true, cobro_proximo: "2026-11-23" }, DATOS, HOY), t0);
  prueba("texto de vencido igual al de la app (con monto)", t1 === COBROS.textoWhatsApp({ nombre: "Sofía Méndez & Hija", activo: true, cobro_proximo: "2026-11-26", cobro_monto: 750 }, DATOS, HOY), t1);
  prueba("el & del nombre se escapa en el HTML", c.htmlBody.indexOf("Sofía Méndez &amp; Hija") >= 0);
  var conAmp = g.enlaceWhatsApp_({ nombre: "Ana", cobro_proximo: "2026-11-23" }, "Pago en efectivo & transferencia", HOY);
  prueba("un & en los datos viaja codificado como %26", conAmp.indexOf("%26") >= 0 && conAmp.split("?text=")[1].indexOf("&") < 0, conAmp);
  prueba("montos con miles", c.body.indexOf("$1,500") >= 0);
  prueba("botón Abrir Cobros", c.htmlBody.indexOf("https://m1guelmartineztlapa-cmd.github.io/pulso/#/cobros") >= 0 && c.htmlBody.indexOf("Abrir Cobros") >= 0);
  var c1 = g.correoProfe_(Object.assign({}, P1, { alumnos: [Object.assign({}, P1.alumnos[0], { estado: "por_confirmar" })] }), HOY);
  prueba("1 alumno: asunto en singular", c1.subject === "1 alumno con pago pendiente · Pulso", c1.subject);
  prueba("por confirmar lo dice", c1.body.indexOf("Avisó que ya pagó") >= 0);
})();

console.log("Envío del día");
(function () {
  var g = caja({ respuesta: JSON.stringify({ hoy: HOY, alumnos: [A1, A2], profes: [P1] }) }), r = g.enviarRecordatorios(), s = g.__s;
  prueba("manda los 3 correos", s.enviados.length === 3 && r.enviados === 3, r);
  var m = marcados(s);
  prueba("marca cada envío + la señal de vida", m.length === 4, m);
  prueba("alumno se marca con su fecha de vencimiento", m[0] && m[0].p_tipo === "alumno" && m[0].p_ref === A1.cliente_id && m[0].p_clave === "2026-11-30", m[0]);
  prueba("profe se marca con la fecha de hoy", m[2] && m[2].p_tipo === "profe" && m[2].p_clave === HOY, m[2]);
  prueba("señal de vida al final", m[3] && m[3].p_tipo === "sistema" && m[3].p_clave === HOY, m[3]);
  prueba("todas las llamadas llevan la clave", s.llamadas.every(function (l) { return l.cuerpo.p_token === "clave-de-prueba"; }));
  prueba("URL sin doble diagonal y con apikey", s.llamadas[0].url === "https://ejemplo.supabase.co/rest/v1/rpc/recordatorios_del_dia" && s.llamadas[0].headers.apikey === "sb_publishable_EJEMPLO" && !s.llamadas[0].headers.Authorization, s.llamadas[0]);
  prueba("resumen en el log", s.logs.some(function (l) { return /Resumen 2026-11-27: 3 enviados de 3/.test(l); }), s.logs);
  var g2 = caja({ props: { SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiJ9.x.y" }, respuesta: "{}" }); g2.enviarRecordatorios();
  prueba("llave anon antigua (JWT) también va como Bearer", g2.__s.llamadas[0].headers.Authorization === "Bearer eyJhbGciOiJIUzI1NiJ9.x.y");
})();

console.log("Falla el segundo correo");
(function () {
  var g = caja({ respuesta: JSON.stringify({ hoy: HOY, alumnos: [A1, A2], profes: [P1] }), fallarEnvio: [2] }), r = g.enviarRecordatorios(), s = g.__s;
  var m = marcados(s).filter(function (x) { return x.p_tipo !== "sistema"; });
  prueba("los otros 2 sí salen", s.enviados.length === 2 && r.enviados === 2 && r.fallidos === 1, r);
  prueba("el que falló no se marca", !m.some(function (x) { return x.p_ref === A2.cliente_id; }), m);
  prueba("los que salieron sí se marcan", m.length === 2 && m[0].p_ref === A1.cliente_id && m[1].p_tipo === "profe", m);
  prueba("queda registrado en el log", s.logs.some(function (l) { return /No se pudo mandar el correo de alumno \(Beto Gómez\)/.test(l); }), s.logs);
})();

console.log("Cupo agotado");
(function () {
  var g = caja({ respuesta: JSON.stringify({ hoy: HOY, alumnos: [A1, A2], profes: [P1] }), cupo: 1 }), r = g.enviarRecordatorios(), s = g.__s;
  prueba("manda solo lo que alcanza", s.enviados.length === 1 && r.pendientesPorCupo === 2, r);
  prueba("no marca los que no salieron", marcados(s).filter(function (x) { return x.p_tipo !== "sistema"; }).length === 1);
  prueba("avisa en el log", s.logs.some(function (l) { return /Se acabó el cupo/.test(l); }), s.logs);
  var g0 = caja({ respuesta: JSON.stringify({ hoy: HOY, alumnos: [A1], profes: [] }), cupo: 0 }), r0 = g0.enviarRecordatorios();
  prueba("con cupo 0 no manda nada", g0.__s.enviados.length === 0 && r0.pendientesPorCupo === 1, r0);
})();

console.log("Respuestas vacías o con error");
(function () {
  ["", "null", "{}", JSON.stringify({ hoy: HOY, alumnos: null, profes: null })].forEach(function (resp) {
    var g = caja({ respuesta: resp }), r, err = null;
    try { r = g.enviarRecordatorios(); } catch (e) { err = e; }
    prueba("respuesta " + JSON.stringify(resp) + ": no truena y no manda nada", !err && r.total === 0 && g.__s.enviados.length === 0, err && err.message);
  });
  var gx = caja({ respuesta: JSON.stringify({ hoy: HOY, alumnos: [Object.assign({}, A1, { email: null })], profes: [Object.assign({}, P1, { alumnos: [] })] }) });
  prueba("ignora alumnos sin correo y profes sin alumnos", gx.enviarRecordatorios().total === 0);
  var gm = caja({ codigo: 401, respuesta: '{"message":"Clave no válida"}' }), em = null;
  try { gm.enviarRecordatorios(); } catch (e) { em = e.message; }
  prueba("si Supabase rechaza, falla con un mensaje claro y no manda nada", /Supabase respondió 401/.test(em || "") && gm.__s.enviados.length === 0, em);
  var gp = caja({ props: { TOKEN: "" } }), ep = null;
  try { gp.enviarRecordatorios(); } catch (e) { ep = e.message; }
  prueba("sin TOKEN avisa qué propiedad falta", /Faltan propiedades del script: TOKEN/.test(ep || ""), ep);
})();

console.log("Pruebas manuales y disparador");
(function () {
  var g = caja(), n = g.probarCorreo(), s = g.__s;
  prueba("probarCorreo manda 2 ejemplos a la cuenta dueña", n === 2 && s.enviados.length === 2 && s.enviados.every(function (m) { return m.to === "pulso.avisos@ejemplo.com" && /^\[Prueba\]/.test(m.subject) && !m.replyTo; }), s.enviados.map(function (m) { return m.to + " " + m.subject; }));
  prueba("probarCorreo no toca Supabase", s.llamadas.length === 0);
  var go = caja({ props: { CORREO_PRUEBA: " otra@ejemplo.com " } }); go.probarCorreo();
  prueba("con CORREO_PRUEBA manda a ese correo", go.__s.enviados.length === 2 && go.__s.enviados.every(function (m) { return m.to === "otra@ejemplo.com"; }), go.__s.enviados.map(function (m) { return m.to; }));
  var gc = caja({ respuesta: JSON.stringify({ hoy: HOY, alumnos: [A1, A2], profes: [P1] }) }), rc = gc.probarConexion();
  prueba("probarConexion cuenta sin mandar ni marcar", rc.alumnos === 2 && rc.profes === 1 && gc.__s.enviados.length === 0 && marcados(gc.__s).length === 0, rc);
  var gd = caja(); gd.instalarDisparador(); var d = gd.__s.disparadores[0];
  prueba("instalarDisparador borra los anteriores y crea uno diario a las 8 (México)", gd.__s.borrados === 2 && gd.__s.disparadores.length === 1 && d.fn === "enviarRecordatorios" && d.dias === 1 && d.hora === 8 && d.zona === "America/Mexico_City", d);
})();

console.log("Solo usa lo que Apps Script tiene");
(function () {
  var prohibido = /(^|[^.\w])(require\(|module\.exports|process\.|fetch\(|window\.|document\.|localStorage|setTimeout|async |await |import |export )/m;
  prueba("sin APIs de navegador ni de Node en los .gs", !prohibido.test(CODIGO), (CODIGO.match(prohibido) || [])[0]);
  var manif = JSON.parse(fs.readFileSync(path.join(RAIZ, "apps-script", "appsscript.json"), "utf8"));
  prueba("appsscript.json: zona de México y V8", manif.timeZone === "America/Mexico_City" && manif.runtimeVersion === "V8");
  prueba("appsscript.json: solo 4 permisos", manif.oauthScopes.length === 4 && manif.oauthScopes.every(function (x) { return /script\.send_mail|script\.external_request|script\.scriptapp|userinfo\.email/.test(x); }));
})();

// Guarda los ejemplos para verlos en el navegador
(function () {
  var g = caja(), ej = g.correosDeEjemplo_(), dir = path.join(__dirname, "salida");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "correo-alumno.html"), ej.alumno.htmlBody);
  fs.writeFileSync(path.join(dir, "correo-profe.html"), ej.profe.htmlBody);
  console.log("\nEjemplos guardados en pruebas/salida/correo-alumno.html y correo-profe.html");
})();

console.log("\n" + ok + " pruebas bien, " + mal + " mal");
process.exit(mal ? 1 : 0);
