/**
 * Pulso · correos automáticos de mensualidades.
 * Corre cada mañana (disparador diario) desde el Gmail de Pulso.
 *
 * Propiedades del script (Configuración del proyecto › Propiedades del script):
 *   SUPABASE_URL       https://xxxx.supabase.co
 *   SUPABASE_ANON_KEY  la llave pública (la misma de docs/js/config.js)
 *   TOKEN              la clave que sale de supabase/recordatorios.sql
 *
 * Funciones que se corren a mano desde el editor:
 *   probarCorreo()       te manda a ti un ejemplo de cada correo (datos falsos, no toca Supabase)
 *   probarConexion()     dice cuántos correos saldrían hoy, sin mandar nada
 *   instalarDisparador() deja programado enviarRecordatorios() todos los días entre 8 y 9 am
 */

var ZONA = "America/Mexico_City";
var REF_SISTEMA = "00000000-0000-0000-0000-000000000000";

/** Lee las 3 propiedades del script; avisa claro si falta alguna. */
function config_() {
  var p = PropertiesService.getScriptProperties();
  var c = {
    url: String(p.getProperty("SUPABASE_URL") || "").trim().replace(/\/+$/, ""),
    key: String(p.getProperty("SUPABASE_ANON_KEY") || "").trim(),
    token: String(p.getProperty("TOKEN") || "").trim()
  };
  var faltan = [];
  if (!c.url) faltan.push("SUPABASE_URL");
  if (!c.key) faltan.push("SUPABASE_ANON_KEY");
  if (!c.token) faltan.push("TOKEN");
  if (faltan.length) throw new Error("Faltan propiedades del script: " + faltan.join(", ") + ". Revisa el paso 4 de la guía.");
  return c;
}

/** Llama a una función de Supabase (POST /rest/v1/rpc/<nombre>). */
function rpc_(c, nombre, args) {
  var headers = { apikey: c.key };
  // Las llaves anon antiguas son JWT (empiezan con "eyJ") y también van como Bearer; las nuevas (sb_publishable_…) no.
  if (/^eyJ/.test(c.key)) headers.Authorization = "Bearer " + c.key;
  var res = UrlFetchApp.fetch(c.url + "/rest/v1/rpc/" + nombre, {
    method: "post",
    contentType: "application/json",
    headers: headers,
    payload: JSON.stringify(args || {}),
    muteHttpExceptions: true
  });
  var codigo = res.getResponseCode(), txt = res.getContentText() || "";
  if (codigo < 200 || codigo >= 300) throw new Error("Supabase respondió " + codigo + " en " + nombre + ": " + txt.slice(0, 300));
  if (!txt.trim()) return null;
  return JSON.parse(txt);
}

function hoyMexico_() { return Utilities.formatDate(new Date(), ZONA, "yyyy-MM-dd"); }

/** Lista del día: { hoy, alumnos: [], profes: [] }. Tolera respuestas vacías. */
function leerDia_(c) {
  var d = rpc_(c, "recordatorios_del_dia", { p_token: c.token }) || {};
  return {
    hoy: d.hoy || hoyMexico_(),
    alumnos: Array.isArray(d.alumnos) ? d.alumnos : [],
    profes: Array.isArray(d.profes) ? d.profes : []
  };
}

/** Arma la lista de correos a mandar (cada uno con lo que hay que marcar después). */
function tareasDelDia_(d) {
  var t = [];
  d.alumnos.forEach(function (a) {
    if (!a || !a.email || !a.cliente_id || !a.cobro_proximo) return;
    t.push({ tipo: "alumno", ref: a.cliente_id, clave: String(a.cobro_proximo).slice(0, 10), quien: a.nombre, correo: correoAlumno_(a, d.hoy) });
  });
  d.profes.forEach(function (p) {
    if (!p || !p.email || !p.entrenador_id || !(p.alumnos && p.alumnos.length)) return;
    t.push({ tipo: "profe", ref: p.entrenador_id, clave: d.hoy, quien: p.nombre || p.marca, correo: correoProfe_(p, d.hoy) });
  });
  return t;
}

/** Lo que corre cada mañana. */
function enviarRecordatorios() {
  var c = config_();
  var d = leerDia_(c);
  var tareas = tareasDelDia_(d);
  var r = { hoy: d.hoy, total: tareas.length, enviados: 0, fallidos: 0, sinMarcar: 0, pendientesPorCupo: 0 };

  for (var i = 0; i < tareas.length; i++) {
    var t = tareas[i];
    if (MailApp.getRemainingDailyQuota() < 1) {
      r.pendientesPorCupo = tareas.length - i;
      Logger.log("Se acabó el cupo diario de correos de Gmail. Quedan " + r.pendientesPorCupo + " para mañana (se mandan solos).");
      break;
    }
    try {
      MailApp.sendEmail(t.correo);
    } catch (e) {
      r.fallidos++;
      Logger.log("No se pudo mandar el correo de " + t.tipo + " (" + t.quien + "): " + (e && e.message ? e.message : e));
      continue; // no se marca: mañana se vuelve a intentar
    }
    r.enviados++;
    try {
      rpc_(c, "marcar_aviso", { p_token: c.token, p_tipo: t.tipo, p_ref: t.ref, p_clave: t.clave });
    } catch (e2) {
      r.sinMarcar++;
      Logger.log("Se mandó el correo de " + t.quien + " pero no se pudo registrar (podría repetirse mañana): " + (e2 && e2.message ? e2.message : e2));
    }
  }

  // Señal de vida: la pantalla Cobros muestra que los correos automáticos están activos.
  try { rpc_(c, "marcar_aviso", { p_token: c.token, p_tipo: "sistema", p_ref: REF_SISTEMA, p_clave: d.hoy }); } catch (e3) { Logger.log("No se pudo registrar la señal de vida: " + e3.message); }

  Logger.log("Resumen " + r.hoy + ": " + r.enviados + " enviados de " + r.total + ", " + r.fallidos + " con error" +
    (r.sinMarcar ? ", " + r.sinMarcar + " sin registrar" : "") + (r.pendientesPorCupo ? ", " + r.pendientesPorCupo + " pendientes por cupo" : "") + ".");
  return r;
}

/** Manda un ejemplo de cada correo. No toca Supabase.
 *  Va a la propiedad CORREO_PRUEBA si existe (por ejemplo tu Gmail personal); si no, a la cuenta dueña del script. */
function probarCorreo() {
  var otro = String(PropertiesService.getScriptProperties().getProperty("CORREO_PRUEBA") || "").trim();
  var yo = otro || Session.getEffectiveUser().getEmail();
  Logger.log("Cupo de Gmail disponible hoy antes de enviar: " + MailApp.getRemainingDailyQuota() + ".");
  var ej = correosDeEjemplo_();
  [ej.alumno, ej.profe].forEach(function (m) {
    var copia = {};
    Object.keys(m).forEach(function (k) { copia[k] = m[k]; });
    copia.to = yo;
    copia.subject = "[Prueba] " + m.subject;
    delete copia.replyTo;
    MailApp.sendEmail(copia);
  });
  Logger.log("Listo: te mandé 2 correos de prueba a " + yo + ". Revisa tu bandeja (y la carpeta de spam).");
  return 2;
}

/** Dice cuántos correos saldrían hoy, sin mandar nada. */
function probarConexion() {
  var c = config_();
  var d = leerDia_(c);
  var tareas = tareasDelDia_(d);
  var alumnos = tareas.filter(function (t) { return t.tipo === "alumno"; }).length;
  var profes = tareas.length - alumnos;
  Logger.log("Conexión correcta con Supabase. Hoy (" + d.hoy + ") saldrían " + tareas.length + " correos: " + alumnos + " a alumnos y " + profes + " a profes. Cupo de Gmail disponible hoy: " + MailApp.getRemainingDailyQuota() + ".");
  return { hoy: d.hoy, alumnos: alumnos, profes: profes };
}

/** Borra los disparadores anteriores y deja uno diario entre 8 y 9 am (hora de México). */
function instalarDisparador() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("enviarRecordatorios").timeBased().everyDays(1).atHour(8).inTimezone(ZONA).create();
  Logger.log("Listo: enviarRecordatorios() correrá todos los días entre 8 y 9 am (hora de México).");
}
