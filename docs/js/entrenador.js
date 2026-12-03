/* Pulso · panel del entrenador */
(function () {
  "use strict";
  var UI = window.UI, DB = window.DB, esc = UI.esc, ico = UI.ico;
  var V = (window.VISTAS = window.VISTAS || { entrenador: {}, cliente: {} }).entrenador;
  var TABS = [
    { id: "inicio", ruta: "", ico: "inicio", txt: "Inicio" },
    { id: "clientes", ruta: "clientes", ico: "clientes", txt: "Alumnos" },
    { id: "entreno", ruta: "rutinas", ico: "pesa", txt: "Entreno", sec: "rutinas" },
    { id: "dietas", ruta: "dietas", ico: "plato", txt: "Nutrición", sec: "nutricion" },
    { id: "ajustes", ruta: "ajustes", ico: "ajustes", txt: "Ajustes" }
  ];
  V.__TABS = function () { return TABS; };
  function A() { return window.APP; }
  function iaActiva() { return DB.modo === "supabase" && !!(window.PULSO_CONFIG || {}).IA_ACTIVA; }
  function app() { return UI.$("#app"); }
  function eid() { return A().ent.id; }
  // ¿Está encendida esta sección? ("rutinas" o "nutricion"; Ajustes › Secciones)
  function sec(n) { return A().seccion(n); }

  /* Globito rojo en la pestaña «Inicio» con lo que el profe tiene pendiente: solicitudes de ayuda
     sin atender y pagos por confirmar. Se actualiza al abrir Inicio, al cambiar de pantalla y al
     volver a la app (como mucho una vez cada 30 s). Si falta un SQL, esa parte cuenta 0. */
  var ultAvisos = 0;
  async function avisosInicio() {
    var ap = A();
    if (!ap || ap.rol !== "entrenador" || !ap.ent || Date.now() - ultAvisos < 30000) return;
    ultAvisos = Date.now();
    var id = ap.ent.id, hoy = DB.hoyISO();
    var r = await Promise.all([
      DB.ayudaLista().then(function (ok) { return ok ? DB.sel("solicitudes_ayuda", { entrenador_id: id, atendida: false }) : []; }).catch(function () { return []; }),
      DB.cobrosListos().then(function (ok) { return ok ? DB.sel("clientes", { entrenador_id: id }) : []; }).catch(function () { return []; })
    ]);
    if (!A().ent || A().ent.id !== id) return; // cambió de cuenta mientras tanto
    var cls = {}; r[1].forEach(function (c) { cls[c.id] = c; });
    var ayuda = r[0].filter(function (s) { return cls[s.cliente_id] || !r[1].length; }).length;
    var porConfirmar = r[1].filter(function (c) { return c.activo && window.COBROS.estadoCobro(c, hoy).estado === "por_confirmar"; }).length;
    UI.badge("inicio", ayuda + porConfirmar);
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) avisosInicio(); });
  window.addEventListener("hashchange", function () { setTimeout(avisosInicio, 0); });

  // Foto o iniciales de quien está usando la app: el miembro del equipo ve las suyas, no las del dueño
  function avatarEnt() {
    var y = A().yo, e = y || A().ent, txt = y ? (y.nombre || A().correo()) : (e.nombre || e.marca);
    return '<a class="avatar" href="#/ajustes" aria-label="Ajustes">' + (e.logo_url ? '<img src="' + esc(e.logo_url) + '" alt="">' : esc(UI.iniciales(txt))) + "</a>";
  }
  function cabecera(buscar, extra) {
    return '<div class="barra-sup">' + avatarEnt() +
      '<label class="buscador">' + ico("buscar", ' width="20" height="20"') + '<input id="buscar" placeholder="' + esc(buscar || "Buscar") + '" autocomplete="off"></label>' +
      (extra || '<a class="btn-redondo" href="#/clientes" aria-label="Alumnos">' + ico("grafica") + "</a>" + (sec("rutinas") ? '<a class="btn-redondo" href="#/rutinas" aria-label="Rutinas">' + ico("rutinas") + "</a>" : "")) + "</div>";
  }
  function atras(dest, txt) { return '<a class="atras" href="#/' + dest + '">' + ico("izq", ' width="22" height="22"') + esc(txt || "Atrás") + "</a>"; }

  /* ───────── Datos comunes ───────── */
  async function cargarTodo() {
    var r = await Promise.all([
      DB.sel("clientes", { entrenador_id: eid() }, { orden: "nombre" }),
      DB.sel("rutinas", { entrenador_id: eid() }, { orden: "actualizado", desc: true }),
      DB.sel("asignaciones", { entrenador_id: eid() }),
      DB.sel("sesiones", { entrenador_id: eid(), terminada: true }, { orden: "fecha", desc: true, limite: 300 })
    ]);
    return { clientes: r[0], rutinas: r[1], asig: r[2], ses: r[3] };
  }
  function ultimaSesion(ses, cid) { var s = ses.find(function (x) { return x.cliente_id === cid; }); return s ? s.fecha : null; }
  function inicioSemana() { var d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return DB.hoyISO(d); }

  /* ───────── Inicio del entrenador (tablero tipo apps de coaching) ───────── */
  V[""] = async function () {
    UI.tabbar(TABS, "inicio");
    app().innerHTML = UI.cargando();
    var hoyISO = DB.hoyISO();
    var conRut = sec("rutinas"), conNut = sec("nutricion");
    var r = await Promise.all([cargarTodo(), conNut ? DB.sel("registro_alim", { entrenador_id: eid(), fecha: hoyISO }).catch(function () { return []; }) : [], DB.cobrosListos(), cargarAyuda()]);
    var cobrosOk = r[2], ayudas = r[3];
    var d = r[0], checkins = r[1].filter(function (x) { return x.sentir && Object.keys(x.sentir).length; });
    var activos = d.clientes.filter(function (c) { return c.activo; });
    var porIdCli = {}; d.clientes.forEach(function (c) { porIdCli[c.id] = c; });
    var lun = inicioSemana(), semana = d.ses.filter(function (s) { return s.fecha >= lun; });
    var metaSem = d.asig.filter(function (a) { var c = porIdCli[a.cliente_id]; return a.activa && c && c.activo; }).reduce(function (t, a) { return t + (a.dias || []).length; }, 0);
    var cumple = metaSem ? Math.min(100, Math.round(semana.length / metaSem * 100)) : null;
    var pendientes = activos.filter(function (c) { return !c.user_id; });
    var DL = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"], MS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"], hoyD = new Date();
    // En un equipo, cada profe ve su propio nombre (A().yo = su fila de entrenador), no el del dueño
    var quien = esMiembro() && A().yo ? A().yo : A().ent;
    var nombre = ((quien.nombre || (esMiembro() ? "" : quien.marca) || "Profe") + "").split(" ")[0];

    var html = A().bandaDemo() + '<section class="hero compacto"><div class="cab-pag">' + avatarEnt() + '<div class="cab-txt"><small>' + DL[hoyD.getDay()] + " " + hoyD.getDate() + " " + MS[hoyD.getMonth()] +
      "</small><h1>Hola, " + esc(nombre) + '</h1></div><button class="btn-redondo" id="crear" aria-label="Crear">' + ico("mas") + "</button></div></section><div class=\"contenido\">";

    // Solicitudes de ayuda pendientes (arriba de todo: son lo más delicado)
    html += tarjetaAyuda(ayudas, porIdCli);

    // Tarjeta principal "Esta semana": entrenamientos programados contra hechos, día por día
    var hoyIdx = (hoyD.getDay() + 6) % 7, Lt = ["L", "M", "M", "J", "V", "S", "D"], DLc = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
    var prog = [0, 0, 0, 0, 0, 0, 0], hech = [0, 0, 0, 0, 0, 0, 0], lunD = new Date(lun + "T12:00:00");
    var asigAct = d.asig.filter(function (a) { var c = porIdCli[a.cliente_id]; return a.activa && c && c.activo; });
    asigAct.forEach(function (a) { (a.dias || []).forEach(function (dw) { prog[(dw + 6) % 7]++; }); });
    for (var di = 0; di < 7; di++) {
      var fD = new Date(lunD); fD.setDate(fD.getDate() + di); var isoD = DB.hoyISO(fD);
      hech[di] = d.ses.filter(function (s) { return s.fecha === isoD && porIdCli[s.cliente_id] && porIdCli[s.cliente_id].activo; }).length;
    }
    var hastaHoy = prog.slice(0, hoyIdx + 1).reduce(function (t, n) { return t + n; }, 0), hechosHastaHoy = hech.slice(0, hoyIdx + 1).reduce(function (t, n) { return t + n; }, 0);
    var conRutina = activos.filter(function (c) { return asigAct.some(function (a) { return a.cliente_id === c.id; }); });
    var entrenaron = conRutina.filter(function (c) { return semana.some(function (s) { return s.cliente_id === c.id; }); }).length;
    var cc = 2 * Math.PI * 34, pct = cumple || 0;
    if (conRut) html += '<div class="tarjeta semana-card"><div class="sc-top"><div class="sc-anillo"><svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="34" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="8"/>' +
      '<circle cx="40" cy="40" r="34" fill="none" stroke="var(--sec)" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + cc.toFixed(1) + '" stroke-dashoffset="' + (cc * (1 - pct / 100)).toFixed(1) + '"/></svg><b>' + (cumple == null ? "–" : cumple + "%") + "</b></div>" +
      '<div style="flex:1;min-width:0"><div class="lbl">Esta semana</div><h2>' + (metaSem ? semana.length + " de " + metaSem : semana.length) + ' entrenos</h2><p>' + (metaSem ? "hechos de los que programaste" : "asigna rutinas con días para medir el avance") + "</p>" + '</div></div>' +
      '<div class="sc-stats"><div><b>' + entrenaron + "<span>/" + conRutina.length + "</span></b><small>alumnos ya entrenaron</small></div>" +
      "<div><b>" + hech[hoyIdx] + "<span>/" + prog[hoyIdx] + "</span></b><small>entrenos de hoy</small></div>" +
      "<div><b>" + Math.max(0, hastaHoy - hechosHastaHoy) + "</b><small>pendientes hasta hoy</small></div></div>" +
      '<div class="sc-dias-tit">Hechos / programados por día</div><div class="sc-dias">' + prog.map(function (p, i) {
        var h = hech[i], k = p ? Math.min(1, h / p) : 0, cls = i === hoyIdx ? "hoy" : i > hoyIdx ? "fut" : (p && h >= p ? "ok" : p ? "falta" : "");
        return '<div class="' + cls + '" title="' + DLc[i] + ": " + h + " de " + p + '"><span class="scd-barra"><i style="height:' + Math.round(k * 100) + '%"></i></span><b>' + (p || h ? h + "/" + p : "–") + "</b><small>" + Lt[i] + "</small></div>";
      }).join("") + "</div></div>";

    // Cobros: solo vencidos, por confirmar y por vencer (los 5 días previos)
    var cobs = cobrosOk ? activos.map(function (c) { return { c: c, e: K.estadoCobro(c, hoyISO) }; }).filter(function (x) { return porCobrar(x.e); }).sort(ordenCobro) : [];
    if (cobs.length) html += '<div class="titulo-sec"><h2>Cobros</h2><a href="#/cobros">Ver todos</a></div><div class="tarjeta sin-relleno"><div class="lista" id="cobrosIni">' +
      cobs.slice(0, 6).map(function (x) { return filaCobro(x, true); }).join("") + "</div>" +
      (cobs.length > 6 ? '<a class="item" href="#/cobros"><span class="txt"><div class="t2">Y ' + (cobs.length - 6) + ' más</div></span><span class="chev">' + ico("der") + "</span></a>" : "") + "</div>";
    // Primera vez: ningún alumno tiene cobro → invitar a configurarlo (desaparece en cuanto hay uno)
    else if (cobrosOk && activos.length && !activos.some(function (c) { return c.cobro_inicio; }))
      html += '<a class="tarjeta aviso-card" href="#/cobros" style="display:block"><div class="promo"><span class="rut-ico c-racha-bg">' + ico("calendario") + '</span><div style="flex:1"><h3>Lleva tus cobros en Pulso</h3>' +
        "<p>Pon a cada alumno la fecha en que paga y su monto. Pulso te avisa quién está por pagar y le recuerda por ti.</p></div>" + '<span class="chev">' + ico("der") + "</span></div></a>";

    // Necesitan atención (con el motivo)
    var hoyMs = new Date(hoyISO + "T12:00:00").getTime();
    // (los motivos son todos de entrenamiento: sin «Rutinas y entrenos» no aplica)
    var atn = activos.filter(function (c) { return conRut && c.user_id; }).map(function (c) {
      var u = ultimaSesion(d.ses, c.id), tiene = d.asig.some(function (a) { return a.cliente_id === c.id && a.activa; });
      if (!tiene) return { c: c, t: "Sin rutina asignada", g: 1 };
      if (!u) return { c: c, t: "Todavía no entrena", g: 2 };
      var dias = Math.round((hoyMs - new Date(u + "T12:00:00").getTime()) / 864e5);
      return dias > 7 ? { c: c, t: dias + " días sin entrenar", g: dias > 14 ? 3 : 2 } : null;
    }).filter(Boolean).sort(function (a, b) { return b.g - a.g; });
    UI.badge("clientes", atn.length);
    if (atn.length) html += '<div class="titulo-sec"><h2>Necesitan atención</h2><a href="#/clientes">Ver todos</a></div><div class="tarjeta sin-relleno"><div class="lista">' +
      atn.slice(0, 5).map(function (x) {
        return '<a class="item" href="#/cliente/' + x.c.id + '"><span style="position:relative;flex:none">' + UI.avatarCli(x.c) + '<i class="alerta g' + x.g + '"></i></span><span class="txt"><div class="t1">' + esc(x.c.nombre) +
          '</div><div class="t2">' + esc(x.t) + '</div></span><span class="chev">' + ico("der") + "</span></a>";
      }).join("") + "</div></div>";

    if (pendientes.length) html += '<a class="tarjeta aviso-card" href="#/cliente/' + pendientes[0].id + '" style="display:block"><div class="promo"><span class="rut-ico c-racha-bg">' + ico("enlace") + '</span><div style="flex:1"><h3>' +
      pendientes.length + (pendientes.length === 1 ? " alumno no ha entrado" : " alumnos no han entrado") + "</h3><p>Mándales su enlace por WhatsApp para que vean su programa.</p></div>" + '<span class="chev">' + ico("der") + "</span></div></a>";

    // Hoy entrenan
    var dowH = hoyD.getDay();
    var hoyE = !conRut ? [] : activos.map(function (c) {
      var a = d.asig.find(function (x) { return x.cliente_id === c.id && x.activa && (x.dias || []).indexOf(dowH) >= 0; });
      if (!a) return null;
      var rt = d.rutinas.find(function (x) { return x.id === a.rutina_id; });
      return { c: c, rt: rt, hecho: d.ses.some(function (s) { return s.cliente_id === c.id && s.fecha === hoyISO; }) };
    }).filter(Boolean);
    if (hoyE.length) {
      var hechosH = hoyE.filter(function (x) { return x.hecho; }).length;
      html += '<div class="titulo-sec"><h2>Hoy entrenan</h2><span class="adm-de">' + hechosH + " de " + hoyE.length + ' listos</span></div><div class="tarjeta sin-relleno"><div class="lista">' +
        hoyE.map(function (x) {
          return '<a class="item" href="#/cliente/' + x.c.id + '">' + UI.avatarCli(x.c) + '<span class="txt"><div class="t1">' + esc(x.c.nombre) + '</div><div class="t2">' + esc(x.rt ? x.rt.nombre : "Rutina") + "</div></span>" +
            (x.hecho ? '<span class="estado e-ok">✓ Hecho</span>' : '<span class="estado e-pend">Pendiente</span>') + "</a>";
        }).join("") + "</div></div>";
    }

    // Check-ins de hoy (¿cómo se sienten?)
    var CAR = ["😣", "🙁", "😐", "🙂", "😄"];
    if (checkins.length) html += '<div class="titulo-sec"><h2>Cómo se sienten hoy</h2><span class="adm-de">' + checkins.length + (checkins.length === 1 ? " registro" : " registros") + '</span></div><div class="checkins">' +
      checkins.map(function (k) {
        var c = porIdCli[k.cliente_id]; if (!c) return "";
        var vs = Object.keys(k.sentir).map(function (n) { return k.sentir[n]; }), prom = vs.reduce(function (t, v) { return t + v; }, 0) / vs.length;
        var bajo = Object.keys(k.sentir).filter(function (n) { return k.sentir[n] <= 2; });
        return '<a class="checkin" href="#/cliente/' + c.id + '">' + UI.avatarCli(c, "avatar chico") + '<span class="cara">' + CAR[Math.max(0, Math.min(4, Math.round(prom) - 1))] + "</span><b>" + esc(c.nombre.split(" ")[0]) + "</b><small>" +
          (bajo.length ? "↓ " + esc(bajo.slice(0, 2).join(", ")) : "Todo bien") + "</small></a>";
      }).join("") + "</div>";

    // Logros y actividad
    var feed = conRut ? d.ses.slice(0, 6) : [];
    if (conRut) html += '<div class="titulo-sec"><h2>Actividad de tus alumnos</h2></div>';
    if (conRut && !feed.length) html += '<div class="tarjeta"><div class="vacio" style="padding:8px">' + ico("fuego") + "Cuando tus alumnos terminen un entrenamiento, aparecerá aquí.</div></div>";
    feed.forEach(function (s) {
      var c = porIdCli[s.cliente_id] || { nombre: "Alumno" };
      var vol = (s.series || []).reduce(function (t, x) { return t + (Number(x.peso) || 0) * (Number(x.reps) || 0); }, 0);
      var previos = d.ses.filter(function (x) { return x.cliente_id === s.cliente_id && x.rutina_id === s.rutina_id && x.fecha < s.fecha; });
      var maxPrev = Math.max.apply(null, [0].concat(previos.map(function (x) { return (x.series || []).reduce(function (t, y) { return t + (Number(y.peso) || 0) * (Number(y.reps) || 0); }, 0); })));
      var record = vol > 0 && previos.length && vol > maxPrev;
      html += '<a class="tarjeta feed" href="#/cliente/' + s.cliente_id + '"><div class="promo">' + UI.avatarCli(c, "avatar") + '<div style="flex:1;min-width:0"><p class="f1"><b>' + esc(c.nombre.split(" ")[0]) + "</b> terminó <b>" + esc(s.rutina_nombre || "su rutina") +
        '</b></p><p class="f2">' + esc(UI.fecha(s.fecha)) + (vol ? " · " + Math.round(vol).toLocaleString("es-MX") + " kg" : "") + (s.calificacion ? " · ★ " + s.calificacion : "") + "</p></div></div>" +
        (record ? '<div class="logro">🏆 Nuevo récord de volumen en esta rutina</div>' : "") + (s.comentario ? '<div class="burbuja">“' + esc(s.comentario) + "”</div>" : "") + "</a>";
    });
    html += "</div>";
    app().innerHTML = html;
    enlazarAyuda(ayudas, porIdCli);
    // Globito en «Inicio»: solicitudes de ayuda y pagos por confirmar (lo mismo que avisosInicio)
    UI.badge("inicio", ayudas.filter(function (s) { return !s.atendida && porIdCli[s.cliente_id]; }).length + cobs.filter(function (x) { return x.e.estado === "por_confirmar"; }).length);
    ultAvisos = Date.now();
    UI.cargarFotos(app());
    if (cobs.length) enlazarFilasCobro(UI.$("#cobrosIni"), cobs, function (c) { try { sessionStorage.setItem("pulso_ficha_panel", "resumen"); } catch (e) {} A().ir("cliente/" + c.id); });
    UI.$("#crear").onclick = function () {
      UI.hoja("Crear", '<div class="lista" style="margin:0 -18px">' +
        '<button class="item fila-btn" data-c="cliente"><span class="ico c-racha-bg">' + ico("persona") + '</span><span class="txt"><div class="t1">Nuevo alumno</div><div class="t2">Dalo de alta y mándale su enlace</div></span></button>' +
        (conRut ? '<a class="item" href="#/rutina/nueva"><span class="ico c-entreno-bg">' + ico("pesa") + '</span><span class="txt"><div class="t1">Nueva rutina</div><div class="t2">Arma bloques con la biblioteca</div></span></a>' : "") +
        (conNut ? '<a class="item" href="#/dieta/nueva"><span class="ico c-comida-bg">' + ico("plato") + '</span><span class="txt"><div class="t1">Nuevo plan de comida</div><div class="t2">De lunes a domingo, con el recetario</div></span></a>' : "") +
        (conRut ? '<button class="item fila-btn" data-c="asignar"><span class="ico c-bien-bg">' + ico("calendario") + '</span><span class="txt"><div class="t1">Asignar rutina</div><div class="t2">A uno de tus alumnos</div></span></button>' : "") + "</div>", function (h, cerrar) {
        UI.$$("a", h).forEach(function (a) { a.addEventListener("click", cerrar); });
        h.querySelector('[data-c="cliente"]').onclick = function () { cerrar(); hojaCliente(); };
        var bAs = h.querySelector('[data-c="asignar"]');
        if (bAs) bAs.onclick = function () { cerrar(); hojaAsignar({ clientes: d.clientes, rutinas: d.rutinas }); };
      });
    };
  };
  function anillo(txt, pct) {
    var c = 2 * Math.PI * 25;
    return '<div class="anillo"><svg viewBox="0 0 58 58"><circle cx="29" cy="29" r="25" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="4"/>' +
      '<circle cx="29" cy="29" r="25" fill="none" stroke="var(--brand-2)" stroke-width="4" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' +
      (c * (1 - pct)).toFixed(1) + '"/></svg>' + esc(txt) + "</div>";
  }

  /* ───────── Clientes (vistas por estado, como los paneles de coaching) ───────── */
  function cumpleClase(p) { return p >= 80 ? "alto" : p >= 50 ? "medio" : "bajo"; }
  function minutosRutina(r) {
    var s = 0;
    (r.bloques || []).forEach(function (b) { b.items.forEach(function (it) { var n = Number(it.series) || 1; s += n * (40 + (Number(it.descanso) || 60)); }); });
    return s ? Math.max(10, Math.round(s / 60 / 5) * 5) : 0; // 0 = rutina sin ejercicios
  }
  V.clientes = async function (q) {
    UI.tabbar(TABS, "clientes");
    app().innerHTML = UI.cargando();
    var conRut = sec("rutinas"), conNut = sec("nutricion");
    var r = await Promise.all([cargarTodo(), conNut ? DB.sel("asig_alim", { entrenador_id: eid() }).catch(function () { return []; }) : []]);
    var d = r[0], dietas = r[1].filter(function (a) { return a.activa !== false; });
    var lun = inicioSemana(), h7 = new Date(); h7.setDate(h7.getDate() - 7); h7 = DB.hoyISO(h7);
    var ORDEN = { atencion: 0, aldia: 1, sinentrar: 2, pausado: 3 };
    var filas = d.clientes.map(function (c) {
      var asA = d.asig.filter(function (a) { return a.cliente_id === c.id && a.activa; });
      var meta = asA.reduce(function (t, a) { return t + (a.dias || []).length; }, 0);
      var hechas = d.ses.filter(function (s) { return s.cliente_id === c.id && s.fecha >= lun; }).length;
      var u = ultimaSesion(d.ses, c.id);
      // Sin «Rutinas y entrenos» no se mide si entrena: un alumno con cuenta cuenta como «al día»
      var est = !c.activo ? "pausado" : !c.user_id ? "sinentrar" : conRut && (!u || u < h7) ? "atencion" : "aldia";
      return { c: c, asA: asA, meta: meta, hechas: hechas, pct: meta ? Math.min(100, Math.round(hechas / meta * 100)) : null, u: u, est: est,
        dieta: dietas.some(function (a) { return a.cliente_id === c.id; }) };
    }).sort(function (a, b) { return (ORDEN[a.est] - ORDEN[b.est]) || a.c.nombre.localeCompare(b.c.nombre); });
    var F = [{ id: "todos", t: "Todos" }, { id: "atencion", t: "⚠️ Atención" }, { id: "aldia", t: "Al día" }, { id: "sinentrar", t: "Sin entrar" }, { id: "pausado", t: "Pausados" }];
    var activos = d.clientes.filter(function (c) { return c.activo; }).length;
    UI.badge("clientes", filas.filter(function (x) { return x.est === "atencion"; }).length);
    app().innerHTML = A().bandaDemo() + '<section class="hero compacto"><div class="cab-pag">' + avatarEnt() + '<div class="cab-txt"><small>' + activos + (activos === 1 ? " alumno activo" : " alumnos activos") +
      '</small><h1>Alumnos</h1></div><a class="btn-redondo cob-acceso" id="irCobros" href="#/cobros/clientes" aria-label="Cobros" title="Cobros" hidden>$</a><button class="btn-redondo" id="nuevo" aria-label="Nuevo alumno">' + ico("mas") + "</button></div></section>" +
      '<div class="contenido"><label class="buscador buscador-c">' + ico("buscar", ' width="19" height="19"') + '<input id="buscar" placeholder="Buscar alumno" autocomplete="off"></label>' +
      '<div class="chips scroll" id="filtros">' + F.map(function (f) {
        var n = f.id === "todos" ? filas.length : filas.filter(function (x) { return x.est === f.id; }).length;
        return n || f.id === "todos" ? '<button class="chip' + (f.id === "todos" ? " on" : "") + '" data-f="' + f.id + '">' + f.t + ' <span class="cuenta">' + n + "</span></button>" : "";
      }).join("") + "</div>" +
      '<div class="tarjeta sin-relleno"><div class="lista" id="lista"></div></div></div>';
    var filtro = "todos", busq = q || "";
    UI.$("#buscar").value = busq;
    var TXT = { atencion: "Más de 7 días sin entrenar", aldia: "", sinentrar: "Aún no entra a la app", pausado: "Pausado" };
    var hoyC = DB.hoyISO();
    DB.cobrosListos().then(function (si) { var b = UI.$("#irCobros"); if (si && b) b.hidden = false; });
    function lista() {
      var n = UI.normal(busq);
      var fs = filas.filter(function (x) { return (filtro === "todos" || x.est === filtro) && (!n || UI.normal(x.c.nombre + " " + (x.c.email || "")).indexOf(n) >= 0); });
      UI.$("#lista").innerHTML = fs.length ? fs.map(function (x) {
        var c = x.c, t2 = x.est === "aldia" ? (conRut ? UI.hace(x.u) : c.objetivo || "") : TXT[x.est];
        var der = x.est === "pausado" ? '<span class="etiqueta gris">Pausado</span>' : x.est === "sinentrar" ? '<span class="etiqueta ambar">Invitar</span>' : !conRut ? "" :
          x.pct == null ? '<span class="etiqueta gris">Sin rutina</span>' : '<span class="cumple ' + cumpleClase(x.pct) + '">' + x.pct + "%</span><small>esta semana</small>";
        var tel = c.telefono ? (function (t) { t = t.replace(/\D/g, ""); return t.length === 10 ? "52" + t : t; })(c.telefono) : "";
        return '<a class="item cli-fila est-' + x.est + '" data-tel="' + esc(tel) + '" href="#/cliente/' + c.id + '"><span style="position:relative;flex:none">' + UI.avatarCli(c) + (x.est === "atencion" ? '<i class="alerta"></i>' : "") + "</span>" +
          '<span class="txt"><div class="t1">' + esc(c.nombre) + '</div><div class="t2">' + esc(t2) + '</div><div class="cli-tags">' +
          (conRut && x.asA.length ? '<span class="tag t-entreno">' + ico("pesa") + x.hechas + "/" + (x.meta || x.asA.length) + "</span>" : "") + (x.dieta ? '<span class="tag t-comida">🥗 Dieta</span>' : "") + tagCobro(K.estadoCobro(c, hoyC)) +
          '</div></span><span class="der">' + der + "</span></a>";
      }).join("") : '<div class="vacio">' + ico("clientes") + (d.clientes.length ? "Nadie coincide." : "Aún no tienes alumnos. Pulsa + para dar de alta al primero.") + "</div>";
      UI.cargarFotos(UI.$("#lista"));
    }
    lista();
    UI.$("#buscar").oninput = function () { busq = this.value; lista(); };
    UI.$$("#filtros .chip").forEach(function (b) { b.onclick = function () { filtro = b.dataset.f; UI.$$("#filtros .chip").forEach(function (x) { x.classList.toggle("on", x === b); }); lista(); }; });
    UI.$("#nuevo").onclick = function () { hojaCliente(); };
  };

  function hojaCliente(c) {
    c = c || {};
    // Al reactivar a un pausado con cobro: elegir desde cuándo vuelve a pagar (si no, saldría vencido de los meses en pausa)
    var hoyC = DB.hoyISO(), proxC = c.cobro_proximo ? String(c.cobro_proximo).slice(0, 10) : null;
    var reactivable = !!(c.id && c.activo === false && c.cobro_inicio);
    var vuelveVal = proxC && proxC >= hoyC ? proxC : hoyC;
    var vuelveTxt = proxC && proxC < hoyC ? "Antes de pausarlo le tocaba pagar el " + K.fechaMedia(proxC, hoyC) + ". Desde la fecha que elijas se le cobra cada mes ese mismo día." :
      "Desde esa fecha se le cobra cada mes ese mismo día.";
    UI.hoja(c.id ? "Editar alumno" : "Nuevo alumno", '<div class="form">' +
      '<div class="campo"><label>Nombre</label><input class="entrada" id="cNombre" value="' + esc(c.nombre || "") + '" placeholder="Nombre y apellido"></div>' +
      '<div class="campo"><label>Teléfono (para WhatsApp)</label><input class="entrada" id="cTel" type="tel" value="' + esc(c.telefono || "") + '" placeholder="81 1234 5678"></div>' +
      '<div class="campo"><label>Correo (opcional)</label><input class="entrada" id="cEmail" type="email" value="' + esc(c.email || "") + '"></div>' +
      '<div class="campo"><label>Objetivo</label><input class="entrada" id="cObj" value="' + esc(c.objetivo || "") + '" placeholder="Ganar fuerza, bajar de peso…"></div>' +
      '<div class="campo"><label>Notas privadas</label><textarea class="entrada" id="cNotas" placeholder="Lesiones, horarios, lo que necesites recordar">' + esc(c.notas || "") + "</textarea></div>" +
      (c.id ? '<label class="item" style="padding:6px 4px"><span class="txt"><div class="t1">Alumno activo</div><div class="t2">Si lo pausas, deja de contar como activo</div></span><input type="checkbox" id="cActivo" ' + (c.activo ? "checked" : "") + ' style="width:22px;height:22px"></label>' : "") +
      (reactivable ? '<div class="campo" id="cVuelveFila" hidden><label>Vuelve a pagar el</label><input class="entrada" id="cVuelve" type="date" value="' + esc(vuelveVal) + '"></div>' +
        '<p class="ayuda" id="cVuelveTxt" hidden style="margin-top:-6px">' + esc(vuelveTxt) + "</p>" : "") +
      '<button class="btn" id="cGuardar">' + (c.id ? "Guardar cambios" : "Crear alumno") + "</button>" +
      (c.id ? '<button class="btn peligro" id="cBorrar">' + ico("basura") + "Eliminar alumno</button>" : "") + "</div>", function (h, cerrar) {
      var act = h.querySelector("#cActivo");
      if (reactivable) act.addEventListener("change", function () { h.querySelector("#cVuelveFila").hidden = h.querySelector("#cVuelveTxt").hidden = !act.checked; });
      h.querySelector("#cGuardar").onclick = async function () {
        var datos = { nombre: h.querySelector("#cNombre").value.trim(), telefono: h.querySelector("#cTel").value.trim(), email: h.querySelector("#cEmail").value.trim(),
          objetivo: h.querySelector("#cObj").value.trim(), notas: h.querySelector("#cNotas").value.trim() };
        if (!datos.nombre) return UI.aviso("Escribe el nombre", true);
        if (c.id) datos.activo = act.checked;
        if (reactivable && act.checked) {
          var vu = h.querySelector("#cVuelve").value;
          if (!vu) return UI.aviso("Elige desde cuándo vuelve a pagar", true);
          // Nueva fecha = nuevo día de cobro; si es la misma que ya tenía, su cobro sigue igual
          if (vu !== proxC) { datos.cobro_inicio = vu; datos.cobro_proximo = vu; datos.pago_avisado = null; }
        }
        try {
          var g = c.id ? await DB.upd("clientes", c.id, datos) : await DB.ins("clientes", Object.assign({ entrenador_id: eid() }, datos));
          cerrar(); UI.aviso(c.id ? "Guardado ✓" : "Alumno creado ✓");
          if (!c.id) { try { sessionStorage.setItem("pulso_pasos_nuevo", g.id); sessionStorage.setItem("pulso_ficha_panel", "resumen"); } catch (e) {} }
          A().ir("cliente/" + g.id);
        } catch (e) { UI.error(e); }
      };
      var b = h.querySelector("#cBorrar");
      if (b) b.onclick = async function () {
        if (!(await UI.confirmar("¿Eliminar a " + c.nombre + "?", "Se borran también su historial, medidas y rutinas asignadas. No se puede deshacer."))) return;
        try { await DB.del("clientes", c.id); cerrar(); UI.aviso("Alumno eliminado"); A().ir("clientes"); } catch (e) { UI.error(e); }
      };
    });
  }

  function hojaInvitar(c) {
    var url = A().enlaceInvitacion(c.codigo);
    var marca = A().ent.marca || "Pulso";
    var msg = "Hola " + c.nombre.split(" ")[0] + ", ya tienes " + (sec("rutinas") ? "tus rutinas" : "tu programa") + " en " + marca + ". Entra aquí, crea tu cuenta y guárdala en tu pantalla de inicio: " + url;
    var tel = String(c.telefono || "").replace(/\D/g, "");
    if (tel.length === 10) tel = "52" + tel;
    UI.hoja("Invitar a " + c.nombre.split(" ")[0], '<p style="color:var(--suave);margin:0 0 14px;line-height:1.4">' +
      (c.user_id ? "Este alumno ya entró a la app. Puedes volver a mandarle el enlace si lo necesita." : "Mándale su enlace personal. Con él crea su cuenta y ve su programa.") +
      '</p><div class="tarjeta" style="word-break:break-all;font-size:14px;color:var(--suave)">' + esc(url) + '</div><div class="form" style="margin-top:14px">' +
      '<a class="btn" target="_blank" rel="noopener" href="https://wa.me/' + tel + "?text=" + encodeURIComponent(msg) + '">' + ico("whatsapp") + "Mandar por WhatsApp</a>" +
      '<button class="btn vidrio" id="copiar">' + ico("copiar") + "Copiar enlace</button>" +
      (navigator.share ? '<button class="btn vidrio" id="compartir">' + ico("compartir") + "Compartir…</button>" : "") + "</div>", function (h) {
      h.querySelector("#copiar").onclick = function () { UI.copiar(url); };
      var s = h.querySelector("#compartir"); if (s) s.onclick = function () { navigator.share({ title: marca, text: msg }).catch(function () {}); };
    });
  }

  function hojaAsignar(o) {
    var a = o.asig || {};
    var dias = (a.dias || []).slice();
    var cli = o.clienteId || a.cliente_id || "", rut = o.rutinaId || a.rutina_id || "";
    UI.hoja(a.id ? "Editar asignación" : "Asignar rutina", '<div class="form">' +
      (o.clienteId || a.id ? "" : '<div class="campo"><label style="display:flex;justify-content:space-between;align-items:center">Alumnos <button type="button" class="link-btn" id="aTodos">Elegir a todos</button></label>' +
        '<div class="cli-multi" id="aClis">' + (o.clientes || []).filter(function (c) { return c.activo; }).map(function (c) {
          return '<button type="button" data-c="' + c.id + '" class="' + (c.id === cli ? "on" : "") + '">' + UI.avatarCli(c, "avatar chico") + "<span>" + esc(c.nombre.split(" ")[0]) + "</span><i>✓</i></button>"; }).join("") + "</div>" +
        '<p class="nota-demo" style="text-align:left;padding-left:4px" id="aCuantos">Toca uno o varios. Ideal para grupos.</p></div>') +
      (o.rutinaId || a.id ? "" : '<div class="campo"><label>Rutina</label><select class="entrada" id="aRut"><option value="">Elige una rutina</option>' +
        (o.rutinas || []).map(function (r) { return '<option value="' + r.id + '"' + (r.id === rut ? " selected" : "") + ">" + esc(r.nombre) + "</option>"; }).join("") + "</select></div>") +
      '<div class="campo"><label>¿Qué días le toca?</label><div class="dias" id="aDias">' + [1, 2, 3, 4, 5, 6, 0].map(function (d) {
        return '<button data-d="' + d + '" class="' + (dias.indexOf(d) >= 0 ? "on" : "") + '">' + UI.DIAS[d][0] + "</button>"; }).join("") + "</div>" +
      '<p class="nota-demo" style="text-align:left;padding-left:4px">Sin días marcados, la rutina queda disponible para cuando quiera.</p></div>' +
      '<button class="btn" id="aGuardar">' + (a.id ? "Guardar" : "Asignar") + "</button>" +
      (a.id ? '<button class="btn peligro" id="aQuitar">Quitar rutina al alumno</button>' : "") + "</div>", function (h, cerrar) {
      function cuantos() { var n = UI.$$("#aClis button.on", h).length, p = h.querySelector("#aCuantos"); if (p) p.textContent = n ? n + (n === 1 ? " alumno elegido" : " alumnos elegidos") : "Toca uno o varios. Ideal para grupos."; }
      UI.$$("#aClis button", h).forEach(function (b) { b.onclick = function () { b.classList.toggle("on"); cuantos(); }; });
      var tod = h.querySelector("#aTodos");
      if (tod) tod.onclick = function () { var bs = UI.$$("#aClis button", h), todos = bs.every(function (b) { return b.classList.contains("on"); }); bs.forEach(function (b) { b.classList.toggle("on", !todos); }); tod.textContent = todos ? "Elegir a todos" : "Quitar a todos"; cuantos(); };
      UI.$$("#aClis", h).forEach(function () { UI.cargarFotos(h); });
      UI.$$("#aDias button", h).forEach(function (b) {
        b.onclick = function () { var d = Number(b.dataset.d), i = dias.indexOf(d); if (i >= 0) dias.splice(i, 1); else dias.push(d); b.classList.toggle("on"); };
      });
      h.querySelector("#aGuardar").onclick = async function () {
        var lista = o.clienteId || a.cliente_id ? [o.clienteId || a.cliente_id] : UI.$$("#aClis button.on", h).map(function (b) { return b.dataset.c; });
        var r = o.rutinaId || a.rutina_id || h.querySelector("#aRut").value;
        if (!lista.length || !r) return UI.aviso(lista.length ? "Elige la rutina" : "Elige al menos un alumno", true);
        this.disabled = true;
        try {
          if (a.id) await DB.upd("asignaciones", a.id, { dias: dias });
          else {
            var ya = await DB.sel("asignaciones", { rutina_id: r });
            for (var k = 0; k < lista.length; k++) {
              var ex = ya.find(function (x) { return x.cliente_id === lista[k] && x.activa; });
              if (ex) await DB.upd("asignaciones", ex.id, { dias: dias });
              else await DB.ins("asignaciones", { entrenador_id: eid(), cliente_id: lista[k], rutina_id: r, dias: dias, activa: true });
            }
          }
          cerrar(); UI.aviso(lista.length > 1 ? "Rutina asignada a " + lista.length + " alumnos ✓" : "Rutina asignada ✓"); A().recargar();
        } catch (e) { UI.error(e); this.disabled = false; }
      };
      var q = h.querySelector("#aQuitar");
      if (q) q.onclick = async function () { try { await DB.del("asignaciones", a.id); cerrar(); UI.aviso("Rutina quitada"); A().recargar(); } catch (e) { UI.error(e); } };
    });
  }

  /* ───────── Ficha del cliente ───────── */
  V.cliente = async function (id) {
    UI.tabbar(TABS, "clientes");
    app().innerHTML = UI.cargando();
    var r = await Promise.all([
      DB.uno("clientes", { id: id }),
      DB.sel("asignaciones", { cliente_id: id }),
      DB.sel("rutinas", { entrenador_id: eid() }, { orden: "nombre" }),
      DB.sel("sesiones", { cliente_id: id, terminada: true }, { orden: "fecha", desc: true }),
      DB.sel("medidas", { cliente_id: id }, { orden: "fecha" })
    ]);
    var c = r[0], asig = r[1], rutinas = r[2], ses = r[3], med = r[4];
    if (!c) return A().ir("clientes");
    var rutPorId = {}; rutinas.forEach(function (x) { rutPorId[x.id] = x; });
    var lunI = inicioSemana(), semana = ses.filter(function (s) { return s.fecha >= lunI; }).length;
    var asA = asig.filter(function (a) { return a.activa; });
    var metaF = asA.reduce(function (t, a) { return t + (a.dias || []).length; }, 0);
    var pctF = metaF ? Math.min(100, Math.round(semana / metaF * 100)) : null;
    var h7 = new Date(); h7.setDate(h7.getDate() - 7); h7 = DB.hoyISO(h7);
    var conRut = sec("rutinas"), conNut = sec("nutricion");
    var est = !c.activo ? ["gris", "Pausado"] : !c.user_id ? ["ambar", "Sin entrar"] : !conRut ? ["verde", "Activo"] : (!ses[0] || ses[0].fecha < h7) ? ["coral", "Necesita atención"] : ["verde", "Al día"];
    // Paneles de la ficha según las secciones encendidas
    var PF = [["resumen", "Resumen"], conRut && ["semana", "Semana"], conRut && ["entreno", "Entreno"], conNut && ["comida", "Comida"], ["medidas", "Cuerpo"]].filter(Boolean);
    // racha: semanas seguidas con al menos un entrenamiento
    var semanas = {}; ses.forEach(function (s) { var d = new Date(s.fecha + "T12:00:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); semanas[DB.hoyISO(d)] = 1; });
    var racha = 0, cur = new Date(lunI + "T12:00:00"); if (!semanas[lunI]) cur.setDate(cur.getDate() - 7);
    while (semanas[DB.hoyISO(cur)]) { racha++; cur.setDate(cur.getDate() - 7); }
    var pesoU = med.filter(function (m) { return m.peso; }).slice(-1)[0];
    var ejs = UI.ejerciciosRegistrados(ses);
    var tel = c.telefono ? (function (t) { t = t.replace(/\D/g, ""); return t.length === 10 ? "52" + t : t; })(c.telefono) : "";

    var html = A().bandaDemo() + '<section class="hero compacto"><div class="barra-sup" style="justify-content:space-between">' + atras("clientes", "Alumnos") +
      '<button class="btn-redondo" id="editar" aria-label="Editar">' + ico("editar") + "</button></div>" +
      '<div class="perfil-cab"><label class="foto-perfil" title="Cambiar foto">' + UI.avatarCli(c, "avatar grande") +
      '<span class="foto-cam">' + ico("camara") + '</span><input type="file" accept="image/*" id="fotoCli" class="oculto-vista"></label>' +
      '<div style="min-width:0;flex:1"><h1>' + esc(c.nombre) + "</h1><small>" + esc(c.objetivo || "Sin objetivo definido") + '</small><div class="cli-tags" style="margin-top:8px"><span class="tag est-' + est[0] + '">' + est[1] + "</span>" +
      (c.email ? '<span class="tag">' + esc(c.email) + "</span>" : "") + "</div></div></div>" +
      '<div class="acciones">' +
      (conRut ? '<button class="accion" id="asignar"><span class="circ c-entreno">' + ico("pesa") + "</span>Rutina</button>" : "") +
      (conNut ? '<button class="accion" id="dietaCli"><span class="circ c-comida">' + ico("plato") + "</span>Dieta</button>" : "") +
      (c.user_id ? '<button class="accion" id="medir"><span class="circ c-bien">' + ico("regla") + "</span>Medidas</button>" : '<button class="accion" id="invitar"><span class="circ c-racha">' + ico("enlace") + "</span>Invitar</button>") +
      '<button class="accion" id="mensajeCli"><span class="circ c-ok">' + ico("whatsapp") + "</span>Mensaje</button></div></section>" +
      '<div class="contenido">' + (conRut ? '<div class="kpi4">' +
      '<div><b class="' + (pctF == null ? "" : "c-" + cumpleClase(pctF)) + '">' + (metaF ? semana + "/" + metaF : semana) + "</b><small>Esta semana</small></div>" +
      "<div><b>" + (racha ? "🔥 " + racha : "0") + "</b><small>" + (racha === 1 ? "Semana seguida" : "Semanas seguidas") + "</small></div>" +
      "<div><b>" + ses.length + "</b><small>Entrenos</small></div>" +
      "<div><b>" + (pesoU ? UI.num(pesoU.peso) : "–") + "</b><small>Peso (kg)</small></div></div>" : "") +
      '<div class="segmento pegado' + (PF.length === 5 ? " seg5" : "") + '" id="segF">' + PF.map(function (p) { return '<button data-p="' + p[0] + '">' + p[1] + "</button>"; }).join("") + "</div>";

    // ── Resumen ──
    html += '<div data-pan="resumen">';
    if (!c.user_id) html += '<div class="tarjeta aviso-card"><h3>Aún no entra a la app</h3><p>Mándale su enlace para que cree su cuenta y vea su programa.</p><button class="btn" style="margin-top:14px" id="invitar2">' + ico("whatsapp") + "Mandar invitación</button></div>";
    if (conRut || conNut) html += '<div class="titulo-sec"><h2>Programa actual</h2></div><div class="tarjeta sin-relleno"><div class="lista">' +
      (!conRut ? "" : asig.length ? asig.map(function (a) {
        var rt = rutPorId[a.rutina_id] || { nombre: "Rutina eliminada" };
        var n = (rt.bloques || []).reduce(function (t, b) { return t + b.items.length; }, 0);
        return '<div class="item" data-asig="' + a.id + '"><span class="ico cuadro c-entreno-bg">' + ico("pesa") + '</span><span class="txt"><div class="t1">' + esc(rt.nombre) +
          '</div><div class="t2">' + esc(UI.diasTxt(a.dias)) + " · " + n + " ejercicios" + (a.activa ? "" : " · pausada") + '</div></span><span class="chev">' + ico("der") + "</span></div>";
      }).join("") : '<div class="item" id="asignar3"><span class="ico cuadro c-entreno-bg">' + ico("mas") + '</span><span class="txt"><div class="t1">Asignar una rutina</div><div class="t2">Aún no tiene entrenamiento</div></span><span class="chev">' + ico("der") + "</span></div>") +
      (conNut ? '<div class="item" id="progAlim"><span class="ico cuadro c-comida-bg"><span style="font-size:19px">🥗</span></span><span class="txt"><div class="t1">Plan de comida</div><div class="t2" id="progAlimTxt">Cargando…</div></span><span class="chev">' + ico("der") + "</span></div>" : "") + "</div></div>";
    html += '<div id="cobroCli"></div>';
    if (conRut && ses[0]) {
      var s0 = ses[0], vol0 = (s0.series || []).reduce(function (t, x) { return t + (Number(x.peso) || 0) * (Number(x.reps) || 0); }, 0);
      html += '<div class="titulo-sec"><h2>Último entrenamiento</h2></div><div class="tarjeta ult-ses" data-ses="' + s0.id + '"><div class="promo"><span class="rut-ico">' + ico("check") + '</span><div style="flex:1;min-width:0"><h3>' + esc(s0.rutina_nombre || "Rutina") +
        "</h3><p>" + esc(UI.fecha(s0.fecha)) + " · " + (s0.series || []).length + " series" + (vol0 ? " · " + Math.round(vol0).toLocaleString("es-MX") + " kg" : "") + "</p></div>" +
        (s0.calificacion ? '<span class="cumple alto">★ ' + s0.calificacion + "</span>" : "") + "</div>" + (s0.comentario ? '<div class="burbuja">“' + esc(s0.comentario) + "”</div>" : "") + "</div>";
    }
    html += '<div class="titulo-sec"><h2>Notas privadas</h2><button id="editarNotas">Editar</button></div><div class="tarjeta"><p style="white-space:pre-wrap">' + (c.notas ? esc(c.notas) : '<span style="color:var(--tenue)">Lesiones, preferencias, horarios… Solo tú las ves.</span>') + "</p></div>";
    html += "</div>";

    // ── Entreno ──
    html += '<div data-pan="entreno"><div class="titulo-sec"><h2>Resumen de progreso</h2></div><div class="tarjeta" id="resumenCli"></div>' +
      '<div class="titulo-sec"><h2>Progreso de fuerza</h2></div><div class="tarjeta">' +
      (ejs.length ? '<div class="chips scroll" id="chipsEj">' + ejs.map(function (e, i) { return '<button class="chip' + (i ? "" : " on") + '" data-ref="' + esc(e.ref) + '">' + esc(e.nombre) + "</button>"; }).join("") +
        '</div><div id="graf" style="margin-top:12px"></div>' : '<div class="vacio" style="padding:10px">Cuando registre pesos, aquí verás su progreso.</div>') + "</div>" +
      '<div class="titulo-sec"><h2>Historial</h2></div><div class="tarjeta sin-relleno"><div class="lista">' +
      (ses.length ? ses.slice(0, 30).map(function (s) {
        return '<div class="item" data-ses="' + s.id + '"><span class="ico">' + ico("check") + '</span><span class="txt"><div class="t1">' + esc(s.rutina_nombre || "Rutina") +
          '</div><div class="t2">' + esc(UI.fecha(s.fecha)) + (s.comentario ? " · “" + esc(s.comentario) + "”" : "") + '</div></span><span class="der">' + (s.calificacion ? "★ " + s.calificacion : "") + "</span></div>";
      }).join("") : '<div class="vacio">Aún no ha entrenado.</div>') + "</div></div></div>";
    // ── Comida y Cuerpo ──
    html += '<div data-pan="comida"><div class="tarjeta" id="alimCli">' + UI.cargando().replace("cargando", "cargando chico") + "</div></div>";
    html += '<div data-pan="medidas"><div class="titulo-sec"><h2>Medidas y fotos</h2><button id="medir2">+ Agregar</button></div><div class="tarjeta" id="medidas">' + resumenMedidas(med) + "</div></div>";
    html += '<div data-pan="semana" hidden><div id="semanaCli">' + UI.cargando().replace("cargando", "cargando chico") + "</div></div></div>";
    app().innerHTML = html;
    pintarFotos(med);

    function verPanel(pn) {
      UI.$$("#segF button").forEach(function (b) { b.classList.toggle("on", b.dataset.p === pn); });
      UI.$$("[data-pan]").forEach(function (el) { el.hidden = el.dataset.pan !== pn; });
      try { sessionStorage.setItem("pulso_ficha_panel", pn); } catch (e) {}
    }
    var panel = "resumen"; try { panel = sessionStorage.getItem("pulso_ficha_panel") || "resumen"; } catch (e) {}
    verPanel(PF.some(function (p) { return p[0] === panel; }) ? panel : "resumen");
    UI.$$("#segF button").forEach(function (b) { b.onclick = function () { verPanel(b.dataset.p); }; });

    function graf(ref) { UI.$("#graf").innerHTML = UI.grafica(UI.serieFuerza(ses, ref), "kg"); }
    if (ejs.length) {
      graf(ejs[0].ref);
      UI.$$("#chipsEj .chip").forEach(function (b) { b.onclick = function () { UI.$$("#chipsEj .chip").forEach(function (x) { x.classList.toggle("on", x === b); }); graf(b.dataset.ref); }; });
    }
    UI.cargarFotos(app());
    UI.montarResumen(UI.$("#resumenCli"), { ses: ses, med: med, asig: asig });
    if (conNut) {
      if (V.fichaAlim) V.fichaAlim(UI.$("#alimCli"), c);
      (V.planDeCliente ? V.planDeCliente(c.id) : Promise.resolve(null)).then(function (pd) {
        var t = UI.$("#progAlimTxt"); if (t) t.textContent = pd ? pd.plan.nombre + " · desde " + UI.fecha(pd.asig.inicio) : "Sin plan · toca para asignar";
      }).catch(function () {});
      UI.$("#progAlim").onclick = function () { if (V.hojaAsignarDieta) V.hojaAsignarDieta({ clienteId: c.id }); };
      UI.$("#dietaCli").onclick = function () { if (V.hojaAsignarDieta) V.hojaAsignarDieta({ clienteId: c.id }); };
    }
    UI.$("#fotoCli").onchange = async function () {
      var f = this.files[0]; if (!f) return;
      try {
        var ruta = c.entrenador_id + "/" + c.id + "/perfil-" + DB.uuid() + ".jpg";
        await DB.subir("fotos", ruta, await UI.comprimir(f, 600));
        await DB.upd("clientes", c.id, { foto_path: ruta });
        UI.aviso("Foto actualizada ✓"); A().recargar();
      } catch (er) { UI.error(er); }
    };
    UI.$("#editar").onclick = function () { hojaCliente(c); };
    UI.$("#editarNotas").onclick = function () { hojaCliente(c); };
    ["#invitar", "#invitar2"].forEach(function (s) { var b = UI.$(s); if (b) b.onclick = function () { hojaInvitar(c); }; });
    ["#asignar", "#asignar3"].forEach(function (s) { var b = UI.$(s); if (b) b.onclick = function () { hojaAsignar({ clienteId: c.id, rutinas: rutinas }); }; });
    ["#medir", "#medir2"].forEach(function (s) { var b = UI.$(s); if (b) b.onclick = function () { V.hojaMedida(c); }; });
    UI.$("#mensajeCli").onclick = function () {
      var dow = new Date().getDay(), aH = conRut && asig.find(function (x) { return x.activa && (x.dias || []).indexOf(dow) >= 0; });
      hojaMensaje(c, { hoy: aH && rutPorId[aH.rutina_id] ? rutPorId[aH.rutina_id].nombre : "" });
    };
    UI.$$("[data-asig]").forEach(function (el) {
      el.onclick = function () { hojaAsignar({ asig: asig.find(function (a) { return a.id === el.dataset.asig; }) }); };
    });
    UI.$$("[data-ses]").forEach(function (el) {
      el.onclick = function () { V.hojaSesion(ses.find(function (s) { return s.id === el.dataset.ses; })); };
    });
    if (conRut) pintarSemanaCli(c, asig, rutPorId, ses);
    pintarCobroCli(c).catch(function () {});
    var nuevo = null; try { nuevo = sessionStorage.getItem("pulso_pasos_nuevo"); } catch (e) {}
    if (nuevo === c.id) { try { sessionStorage.removeItem("pulso_pasos_nuevo"); } catch (e) {} setTimeout(function () { DB.cobrosListos().then(function (ok) { hojaPasos(c, rutinas, ok); }); }, 350); }
  };
  /* Pasos guiados después de dar de alta a un alumno */
  function hojaPasos(c, rutinas, conCobro) {
    var n = c.nombre.split(" ")[0];
    function paso(num, k, icono, t1, t2) { return '<button class="item fila-btn paso" data-p="' + k + '"><span class="paso-num">' + num + '</span><span class="ico ' + icono + '">' + ico(k === "inv" ? "whatsapp" : k === "rut" ? "pesa" : k === "cob" ? "calendario" : "plato") + '</span><span class="txt"><div class="t1">' + t1 + '</div><div class="t2">' + t2 + '</div></span><span class="chev">' + ico("der") + "</span></button>"; }
    // Solo los pasos de las secciones encendidas, numerados seguidos
    var PS = [["inv", "c-racha-bg", "Mandarle su invitación", "Por WhatsApp, para que cree su cuenta"],
      sec("rutinas") && ["rut", "c-entreno-bg", "Asignarle una rutina", rutinas.length ? "Elige de tus " + rutinas.length + " rutinas y sus días" : "Primero crea una rutina en Entreno"],
      sec("nutricion") && ["die", "c-comida-bg", "Asignarle un plan de comida", "Opcional · de lunes a domingo"],
      conCobro && ["cob", "c-bien-bg", "Configurar su mensualidad", "Fecha en que paga y monto, para recordarle a tiempo"]].filter(Boolean);
    UI.hoja("¡" + n + " ya está en tu lista! 🎉", '<p class="ayuda" style="margin:-8px 0 12px">Termina de prepararle su app en ' + PS.length + (PS.length === 1 ? " paso" : " pasos") + '. Puedes hacerlos ahora o después desde su ficha.</p>' +
      '<div class="tarjeta sin-relleno"><div class="lista">' + PS.map(function (p, i) { return paso(i + 1, p[0], p[1], p[2], p[3]); }).join("") + "</div></div>" +
      '<button class="btn vidrio" data-cerrar style="margin-top:14px">Lo hago después</button>', function (h, cerrar) {
      UI.$$("[data-p]", h).forEach(function (b) {
        b.onclick = function () {
          var k = b.dataset.p; cerrar();
          if (k === "inv") hojaInvitar(c);
          else if (k === "rut") { if (rutinas.length) hojaAsignar({ clienteId: c.id, rutinas: rutinas }); else A().ir("rutina/nueva"); }
          else if (k === "cob") hojaCobro(c);
          else if (V.hojaAsignarDieta) V.hojaAsignarDieta({ clienteId: c.id });
        };
      });
    });
  }
  /* Mensajes de WhatsApp listos para mandar */
  function hojaMensaje(c, ctx) {
    var n = c.nombre.split(" ")[0], tel = String(c.telefono || "").replace(/\D/g, "");
    if (tel.length === 10) tel = "52" + tel;
    var conRut = sec("rutinas");
    var P = [
      conRut ? ["💪", "Felicitar", "¡Buen entrenamiento, " + n + "! Vas muy bien, sigue así 💪"] : null,
      conRut ? ["👋", "Ver cómo va", "Hola " + n + ", ¿cómo vas? Hace unos días que no entrenas, ¿todo bien? Aquí estoy para ayudarte."] : ["👋", "Ver cómo va", "Hola " + n + ", ¿cómo vas? Aquí estoy para ayudarte en lo que necesites."],
      ctx && ctx.hoy ? ["📅", "Recordar la rutina de hoy", n + ", hoy te toca " + ctx.hoy + ". ¡Tú puedes! Avísame cómo te fue."] : null,
      sec("nutricion") ? ["🥗", "Recordar su comida", n + ", no olvides registrar tus comidas y cómo te sientes en la app, me ayuda mucho a ajustar tu plan."] : null,
      conRut ? ["🔥", "Celebrar un logro", "¡Felicidades " + n + "! Superaste tu marca, se nota tu esfuerzo 🔥"] : null,
      ["📏", "Pedir medidas", n + ", esta semana toca registrar tus medidas y una foto de progreso en la app, ¿me ayudas?"]
    ].filter(Boolean);
    UI.hoja("Mensaje para " + n, (tel ? "" : '<p class="ayuda" style="margin:-8px 0 12px;color:var(--ambar)">No tiene teléfono guardado: WhatsApp te pedirá elegir el contacto.</p>') +
      '<div class="tarjeta sin-relleno"><div class="lista">' + P.map(function (p, i) {
        return '<button class="item fila-btn msj" data-m="' + i + '"><span class="ico" style="font-size:20px">' + p[0] + '</span><span class="txt"><div class="t1">' + esc(p[1]) + '</div><div class="t2" style="white-space:normal">' + esc(p[2]) + '</div></span><span class="chev">' + ico("whatsapp") + "</span></button>";
      }).join("") + "</div></div>" +
      '<div class="campo" style="margin-top:14px"><label>O escribe el tuyo</label><textarea class="entrada" id="mLibre" rows="3" placeholder="Hola ' + esc(n) + ', …"></textarea></div>' +
      '<button class="btn" id="mEnviar" style="margin-top:10px">' + ico("whatsapp") + "Mandar por WhatsApp</button>", function (h, cerrar) {
      function abrir(txt) { window.open("https://wa.me/" + tel + "?text=" + encodeURIComponent(txt), "_blank"); cerrar(); }
      UI.$$("[data-m]", h).forEach(function (b) { b.onclick = function () { abrir(P[Number(b.dataset.m)][2]); }; });
      h.querySelector("#mEnviar").onclick = function () { var t = h.querySelector("#mLibre").value.trim(); if (!t) return UI.aviso("Escribe tu mensaje o elige uno de arriba", true); abrir(t); };
    });
  }

  /* ───────── Mensualidades (cobros) ─────────
     El profe marca los pagos. «Ya pagué» del alumno solo deja el pago «por confirmar». */
  var K = window.COBROS;
  var COB_CLASE = { vencido: "cob-mal", por_confirmar: "cob-conf", por_vencer: "cob-pronto", al_corriente: "cob-ok", sin: "", inactivo: "" };
  function datosPago() { return (A().ent && A().ent.datos_pago) || ""; }
  function primerNombre(c) { return String(c.nombre || "").split(" ")[0]; }
  function tagCobro(e) { var t = K.etiqueta(e); return t ? '<span class="tag ' + COB_CLASE[e.estado] + '">' + esc(t) + "</span>" : ""; }
  function chipEstado(e) { return '<span class="tag ' + COB_CLASE[e.estado] + '">' + esc(K.NOMBRE[e.estado]) + "</span>"; }
  function porCobrar(e) { return e.estado === "vencido" || e.estado === "por_confirmar" || e.estado === "por_vencer"; }
  function ordenCobro(a, b) { return (K.ORDEN[a.e.estado] - K.ORDEN[b.e.estado]) || ((a.e.dias == null ? 1e9 : a.e.dias) - (b.e.dias == null ? 1e9 : b.e.dias)) || a.c.nombre.localeCompare(b.c.nombre); }
  /* Aviso con botón (para «Deshacer») */
  var tAvisoAcc;
  function avisoDeshacer(msg, deshacer) {
    var a = UI.$("#aviso");
    a.innerHTML = '<span class="aviso-ico">✓</span><span>' + esc(msg) + '</span><button class="aviso-accion" type="button">Deshacer</button>';
    a.className = "aviso ver con-accion";
    clearTimeout(tAvisoAcc); tAvisoAcc = setTimeout(function () { a.className = "aviso"; }, 6000);
    var b = a.querySelector(".aviso-accion");
    b.onclick = async function () {
      clearTimeout(tAvisoAcc); a.className = "aviso"; b.disabled = true;
      try { await deshacer(); } catch (e) { UI.error(e); }
    };
  }
  /* «Pagado» / «Confirmar»: guarda el pago del periodo que vencía, recorre el próximo pago un mes y limpia el aviso del alumno */
  /* Nunca dos pagos del mismo mes: antes de guardar se vuelve a leer al alumno (otro profe del equipo
     pudo registrarlo hace un momento) y se revisa el historial; después de guardar, si dos profes
     guardaron el mismo mes a la vez, se queda el primero y el otro se borra solo. */
  function mismoPeriodo(a, b) { return String(a || "").slice(0, 10) === String(b || "").slice(0, 10); }
  async function pagosDelPeriodo(cid, periodo) {
    var ps = await DB.sel("pagos", { cliente_id: cid }, { orden: "periodo", desc: true, limite: 24 });
    return ps.filter(function (x) { return mismoPeriodo(x.periodo, periodo); })
      .sort(function (a, b) { return String(a.creado || "").localeCompare(String(b.creado || "")) || String(a.id).localeCompare(String(b.id)); });
  }
  async function marcarPagado(c) {
    var hoy = DB.hoyISO(), visto = K.estadoCobro(c, hoy);
    if (!visto.proximo) return;
    var f = await DB.uno("clientes", { id: c.id });
    if (!f) { UI.aviso("Este alumno ya no existe.", true); return A().recargarEnSitio(); }
    var e = K.estadoCobro(f, hoy);
    if (!mismoPeriodo(e.proximo, visto.proximo)) { UI.aviso("Este pago ya lo registró alguien más. Te muestro cómo quedó.", true); return A().recargarEnSitio(); }
    // Pago adelantado (aún no le toca): se pide confirmar para no recorrer un mes por un toque de más
    if (e.estado === "al_corriente" && !(await UI.confirmar("¿Registrar un pago adelantado?", primerNombre(f) + " está al corriente. Se anota su mensualidad del " + K.fechaMedia(e.proximo, hoy) +
      " y su próximo pago pasa al " + K.fechaMedia(K.sumarMes(e.proximo, K.diaAncla(f)), hoy) + ".", "Registrar pago"))) return;
    if ((await pagosDelPeriodo(f.id, e.proximo)).length) {
      // Ya estaba en el historial (por ejemplo, un intento anterior que no terminó): solo se recorre el próximo
      await DB.upd("clientes", f.id, { cobro_proximo: K.sumarMes(e.proximo, K.diaAncla(f)), pago_avisado: null });
      UI.aviso("Ese mes ya estaba registrado ✓"); return A().recargarEnSitio();
    }
    var antes = { cobro_proximo: f.cobro_proximo || null, pago_avisado: f.pago_avisado || null }, nuevoProx = K.sumarMes(e.proximo, K.diaAncla(f));
    var p = await DB.ins("pagos", { entrenador_id: f.entrenador_id || eid(), cliente_id: f.id, periodo: e.proximo, monto: e.monto, pagado_el: hoy });
    var mismos = await pagosDelPeriodo(f.id, e.proximo).catch(function () { return [p]; });
    if (mismos.length > 1 && mismos[0].id !== p.id) {
      try { await DB.del("pagos", p.id); } catch (e3) {}
      UI.aviso("Este pago ya lo registró alguien más hace un momento.", true); return A().recargarEnSitio();
    }
    try { await DB.upd("clientes", f.id, { cobro_proximo: nuevoProx, pago_avisado: null }); }
    catch (er) { try { await DB.del("pagos", p.id); } catch (e2) {} throw er; }
    avisoDeshacer((e.estado === "por_confirmar" ? "Pago confirmado · " : "Pago registrado · ") + primerNombre(f), async function () {
      var g = await DB.uno("clientes", { id: f.id });
      if (!g || !mismoPeriodo(g.cobro_proximo, nuevoProx)) { UI.aviso("No se deshizo: su mensualidad cambió mientras tanto. Revísala en su ficha.", true); return A().recargarEnSitio(); }
      await DB.del("pagos", p.id);
      await DB.upd("clientes", f.id, antes);
      UI.aviso("Pago deshecho"); A().recargarEnSitio();
    });
    A().recargarEnSitio();
  }
  function botonPagar(e) {
    if (!porCobrar(e) && e.estado !== "al_corriente") return "";
    return '<button class="btn chico' + (e.estado === "por_confirmar" ? "" : " vidrio") + '" data-pagar>' + (e.estado === "por_confirmar" ? "Confirmar" : "Pagado") + "</button>";
  }
  /* Fila de un alumno en Cobros o en Inicio */
  function filaCobro(x, conWa) {
    var hoy = DB.hoyISO(), c = x.c, e = x.e;
    return '<div class="item cob-fila" data-k="' + c.id + '">' + UI.avatarCli(c) + '<span class="txt"><div class="t1">' + esc(c.nombre) + '</div><div class="t2">' + esc(K.detalle(e, hoy)) + "</div>" +
      (conWa ? "" : '<div class="cli-tags">' + (e.estado === "sin" ? "" : chipEstado(e)) + (K.sinCorreo(c) ? '<span class="tag">Sin correo</span>' : "") + "</div>") + "</span>" +
      (conWa ? '<a class="cob-wa" data-wa href="' + esc(K.enlaceWhatsApp(c, datosPago(), hoy)) + '" target="_blank" rel="noopener" aria-label="Mandar recordatorio por WhatsApp">' + ico("whatsapp") + "</a>" : "") +
      (botonPagar(e) || '<span class="chev">' + ico("der") + "</span>") + "</div>";
  }
  function enlazarFilasCobro(raiz, lista, alTocar) {
    UI.$$(".cob-fila", raiz).forEach(function (el) {
      var x = lista.find(function (y) { return y.c.id === el.dataset.k; });
      if (!x) return;
      el.onclick = function (ev) { if (ev.target.closest("[data-pagar],[data-wa]")) return; alTocar(x.c); };
      var b = el.querySelector("[data-pagar]");
      if (b) b.onclick = async function () { if (b.disabled) return; b.disabled = true; try { await marcarPagado(x.c); } catch (er) { UI.error(er); } b.disabled = false; };
    });
  }
  /* Hoja para poner o cambiar la fecha de inicio y el monto.
     cola: alumnos sin fecha que siguen (para configurar varios seguidos con «Guardar y seguir»). */
  function ultimoMonto() { try { var n = Number(localStorage.getItem("pulso_ult_monto_" + eid())); return n > 0 ? n : null; } catch (e) { return null; } }
  function hojaCobro(c, cola) {
    var hoy = DB.hoyISO(), nuevo = !c.cobro_inicio;
    cola = (cola || []).filter(function (x) { return x.id !== c.id && !x.cobro_inicio; });
    // Valores propuestos la primera vez: hoy como inicio y el último monto que usó el profe
    var iniVal = c.cobro_inicio || hoy, montoVal = K.montoDe(c) != null ? K.montoDe(c) : (nuevo ? ultimoMonto() : null);
    UI.hoja("Mensualidad de " + primerNombre(c), '<div class="form">' +
      (nuevo && cola.length ? '<p class="ayuda" style="margin:-8px 0 0">Revisa la fecha en que empezó a pagar y guarda. Quedan ' + (cola.length + 1) + " alumnos sin fecha.</p>" : "") +
      '<div class="campo"><label>Fecha de inicio</label><input class="entrada" id="kIni" type="date" value="' + esc(iniVal) + '"></div>' +
      '<p class="ayuda" id="kProx" style="margin-top:-6px"></p>' +
      '<label class="item" id="kYaFila" style="padding:6px 4px" hidden><span class="txt"><div class="t1">Ya pagó este mes</div><div class="t2" id="kYaTxt" style="white-space:normal"></div></span>' +
      '<input type="checkbox" id="kYa" checked style="width:22px;height:22px"></label>' +
      '<div class="campo"><label>Monto al mes (opcional)</label><input class="entrada" id="kMonto" inputmode="decimal" placeholder="Ej. 1200" value="' + esc(montoVal == null ? "" : String(montoVal)) + '"></div>' +
      '<p class="ayuda" style="margin-top:-6px">Se cobra cada mes el mismo día de la fecha de inicio. Sin fecha no hay cobro ni recordatorios (útil para becados).</p>' +
      (nuevo && cola.length ? '<button class="btn" id="kSeguir">' + ico("check") + "Guardar y seguir con " + esc(primerNombre(cola[0])) + '</button><button class="btn vidrio" id="kGuardar">Guardar y terminar</button>' :
        '<button class="btn" id="kGuardar">' + ico("check") + "Guardar</button>") +
      (c.cobro_inicio ? '<button class="btn peligro" id="kQuitar">Quitar cobro</button>' : "") + "</div>", function (h, cerrar) {
      var ini = h.querySelector("#kIni"), prox = h.querySelector("#kProx"), yaFila = h.querySelector("#kYaFila"), ya = h.querySelector("#kYa");
      // «Ya pagó este mes»: solo al poner o cambiar la fecha, y si el inicio es hoy o antes (marcada por defecto)
      function aplicaYa(v) { return !!v && v <= hoy && v !== (c.cobro_inicio || ""); }
      function calculo(v) { return K.primerCobro(v, hoy, aplicaYa(v) && ya.checked); }
      function proximoDe(v) { return v === (c.cobro_inicio || "") && c.cobro_proximo ? c.cobro_proximo : calculo(v).proximo; }
      function vista() {
        var v = ini.value; yaFila.hidden = !aplicaYa(v);
        prox.textContent = v ? "Próximo pago: " + K.fechaLarga(proximoDe(v), hoy) : "Elige la fecha en que empezó a pagar.";
        var pc = aplicaYa(v) ? K.primerCobro(v, hoy, true) : null;
        h.querySelector("#kYaTxt").textContent = pc ? (ya.checked ? "Se anota su pago del " + K.fechaMedia(pc.periodoPagado, hoy) + " y no se le cobra hasta el " + K.fechaMedia(pc.proximo, hoy) + "." :
          "Queda pendiente su pago del " + K.fechaMedia(pc.periodoPagado, hoy) + ".") : "";
      }
      ini.oninput = vista; ini.onchange = vista; ya.onchange = vista; vista();
      async function guardar(btn, seguir) {
        var v = ini.value, m = K.leerMonto(h.querySelector("#kMonto").value);
        if (m !== null && !(m >= 0)) return UI.aviso("Escribe el monto solo con números, por ejemplo 1200", true);
        if (m === 0) m = null; // $0 = sin monto
        var datos = { cobro_inicio: v || null, cobro_monto: m };
        var pc = v ? calculo(v) : { proximo: null, periodoPagado: null };
        if (v !== (c.cobro_inicio || "")) { datos.cobro_proximo = pc.proximo; if (!v || pc.periodoPagado) datos.pago_avisado = null; }
        btn.disabled = true;
        try {
          // Si ya pagó este mes, se anota ese pago (historial y «Cobrado este mes» cuadran)
          var pago = null;
          // (si ese mes ya estaba en su historial, no se anota otra vez)
          if (pc.periodoPagado && datos.cobro_proximo && !(await pagosDelPeriodo(c.id, pc.periodoPagado)).length) pago = await DB.ins("pagos", { entrenador_id: c.entrenador_id || eid(), cliente_id: c.id, periodo: pc.periodoPagado, monto: m, pagado_el: hoy });
          try { await DB.upd("clientes", c.id, datos); }
          catch (e1) { if (pago) { try { await DB.del("pagos", pago.id); } catch (e2) {} } throw e1; }
          if (m) { try { localStorage.setItem("pulso_ult_monto_" + eid(), String(m)); } catch (e) {} }
          cerrar(); UI.aviso("Mensualidad de " + primerNombre(c) + " guardada ✓");
          await A().recargarEnSitio();
          if (seguir && cola.length) hojaCobro(cola[0], cola.slice(1));
        } catch (er) { UI.error(er); btn.disabled = false; }
      }
      h.querySelector("#kGuardar").onclick = function () { guardar(this, false); };
      var bs = h.querySelector("#kSeguir"); if (bs) bs.onclick = function () { guardar(this, true); };
      var q = h.querySelector("#kQuitar");
      if (q) q.onclick = async function () {
        this.disabled = true;
        try { await DB.upd("clientes", c.id, { cobro_inicio: null, cobro_proximo: null, pago_avisado: null }); cerrar(); UI.aviso("Ya no se le cobra a " + primerNombre(c)); A().recargarEnSitio(); }
        catch (er) { UI.error(er); this.disabled = false; }
      };
    });
  }
  /* Pantalla Cobros: todos los alumnos activos, primero los que deben */
  V.cobros = async function (desde) {
    var vuelta = desde === "clientes" ? "clientes" : "";
    UI.tabbar(TABS, vuelta ? "clientes" : "inicio");
    app().innerHTML = UI.cargando();
    var hoy = DB.hoyISO(), mes = hoy.slice(0, 7);
    var r = await Promise.all([DB.sel("clientes", { entrenador_id: eid() }, { orden: "nombre" }), DB.cobrosListos()]);
    var cab = A().bandaDemo() + '<section class="hero compacto"><div class="barra-sup" style="justify-content:space-between">' + atras(vuelta, vuelta ? "Alumnos" : "Inicio") + "</div>";
    if (!r[1]) {
      app().innerHTML = cab + '<h1 class="titulo-pag">Cobros</h1></section><div class="contenido"><div class="tarjeta"><h3>Todavía no está activado</h3><p>Falta un paso de instalación en la base de datos. Cuando se haga, aquí verás las mensualidades de tus alumnos.</p></div></div>';
      return;
    }
    var pagosMes = await DB.sel("pagos", { entrenador_id: eid() }, { desde: ["pagado_el", mes + "-01"] }).catch(function () { return []; });
    var lista = r[0].filter(function (c) { return c.activo; }).map(function (c) { return { c: c, e: K.estadoCobro(c, hoy) }; }).sort(ordenCobro);
    var finMes = mes + "-31";
    var cobrado = pagosMes.filter(function (p) { return String(p.pagado_el).slice(0, 7) === mes; }).reduce(function (t, p) { return t + (Number(p.monto) || 0); }, 0);
    // Por cobrar = cada mensualidad sin pagar hasta fin de mes (si debe dos meses, cuentan las dos)
    var pendiente = lista.reduce(function (t, x) { return t + K.porCobrarHasta(x.c, finMes); }, 0);
    var sinMonto = lista.filter(function (x) { return !x.e.monto && K.pendientes(x.c, finMes).length; }).length;
    var hayMontos = cobrado > 0 || lista.some(function (x) { return x.e.monto; });
    var nVenc = lista.filter(function (x) { return x.e.estado === "vencido"; }).length;
    var MESES_L = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
    var html = cab + '<h1 class="titulo-pag">Cobros</h1><p class="sub-pag">' + lista.length + (lista.length === 1 ? " alumno activo" : " alumnos activos") + (nVenc ? " · " + nVenc + (nVenc === 1 ? " vencido" : " vencidos") : "") + "</p></section><div class=\"contenido\">";
    if (hayMontos) html += '<div class="cob-totales"><div class="tarjeta"><small>Cobrado en ' + MESES_L[Number(mes.slice(5)) - 1] + "</small><b>" + K.textoMonto(cobrado) + '</b></div><div class="tarjeta"><small>Por cobrar este mes</small><b>' + K.textoMonto(pendiente) + "</b>" +
      (sinMonto ? '<small class="cob-sinmonto">Sin contar ' + sinMonto + (sinMonto === 1 ? " alumno" : " alumnos") + " sin monto</small>" : "") + "</div></div>";
    html += '<p class="ayuda" id="lineaCorreos" hidden>Pulso le manda un correo a cada alumno 5 días antes. Si se vence, te avisamos por correo.</p>';
    if (!datosPago()) html += '<a class="tarjeta aviso-card" href="#/ajustes/cobros" style="display:block"><h3>Agrega tus datos para pagar</h3><p>Cuenta, CLABE o «efectivo en el gimnasio». Se escriben una vez y tus alumnos los ven en su aviso de pago.</p></a>';
    var sinFecha = lista.filter(function (x) { return x.e.estado === "sin"; }).map(function (x) { return x.c; });
    // Primera vez: nadie tiene fecha todavía → explicar qué hacer antes de la lista
    if (sinFecha.length && sinFecha.length === lista.length) html += '<div class="tarjeta"><h3>Empieza aquí</h3><p>Toca a tu primer alumno, revisa la fecha en que empezó a pagar y su monto, y usa «Guardar y seguir» para pasar al siguiente. Pulso calcula cada mes quién está por pagar.</p></div>';
    var GR = [["vencido", "Vencidos"], ["por_confirmar", "Por confirmar"], ["por_vencer", "Por vencer"], ["al_corriente", "Al corriente"], ["sin", "Sin fecha de cobro"]];
    GR.forEach(function (g) {
      var xs = lista.filter(function (x) { return x.e.estado === g[0]; });
      if (!xs.length) return;
      if (g[0] === "sin" && sinFecha.length < lista.length) html += '<p class="ayuda" style="margin:14px 4px -6px">Toca a un alumno para ponerle fecha de inicio y monto. Sin fecha no se le cobra (útil para becados).</p>';
      html += '<div class="titulo-sec"><h2>' + g[1] + '</h2><span class="adm-de">' + xs.length + '</span></div><div class="tarjeta sin-relleno"><div class="lista">' + xs.map(function (x) { return filaCobro(x, false); }).join("") + "</div></div>";
    });
    if (!lista.length) html += '<div class="tarjeta"><div class="vacio">' + ico("clientes") + "Aún no tienes alumnos activos.</div></div>";
    app().innerHTML = html + "</div>";
    UI.cargarFotos(app());
    enlazarFilasCobro(app(), lista, function (c) {
      if (c.cobro_inicio) return hojaCobro(c);
      var i = sinFecha.findIndex(function (x) { return x.id === c.id; });
      hojaCobro(c, sinFecha.slice(i + 1).concat(sinFecha.slice(0, i))); // sigue con los que faltan
    });
    // La línea de correos solo sale si el programa de correos corrió en los últimos 3 días (en el demo, siempre)
    // y si el dueño de la cuenta no apagó los correos automáticos (Ajustes › Cobros)
    if (A().ent.correos_auto !== false)
      (DB.modo === "demo" ? Promise.resolve(true) : DB.rpc("correos_activos", {})).then(function (si) { var l = UI.$("#lineaCorreos"); if (si === true && l) l.hidden = false; }).catch(function () {});
  };
  /* Sección «Mensualidad» en la ficha del alumno */
  async function pintarCobroCli(c) {
    var cont = UI.$("#cobroCli"); if (!cont) return;
    if (!(await DB.cobrosListos())) return;
    var hoy = DB.hoyISO(), e = K.estadoCobro(c, hoy);
    var pagos = await DB.sel("pagos", { cliente_id: c.id }, { orden: "periodo", desc: true, limite: 6 }).catch(function () { return []; });
    var html = '<div class="titulo-sec"><h2>Mensualidad</h2>' + (c.cobro_inicio ? '<button id="kEditar">Editar</button>' : "") + "</div>";
    if (e.estado === "inactivo") {
      html += '<div class="tarjeta"><p>' + esc(primerNombre(c)) + " está pausado: no se le cobra ni se le manda recordatorio. Al reactivarlo, eliges desde cuándo vuelve a pagar.</p></div>";
    } else if (e.estado === "sin") {
      html += '<div class="tarjeta"><p>No tiene cobro configurado. Ponle fecha de inicio y monto para llevar sus pagos y recordarle a tiempo.</p><button class="btn vidrio" id="kConfig" style="margin-top:12px">' + ico("calendario") + "Configurar cobro</button></div>";
    } else {
      html += '<div class="tarjeta cob-ficha"><div class="cob-cab"><div style="min-width:0"><div class="lbl">' + (e.estado === "inactivo" ? "Pausado" : "Próximo pago") + "</div><h3>" + esc(K.fechaLarga(e.proximo, hoy).replace(/^./, function (x) { return x.toUpperCase(); })) + "</h3><p>" +
        esc((e.monto ? K.textoMonto(e.monto) + " al mes" : "Sin monto") + " · desde el " + K.fechaMedia(c.cobro_inicio || e.proximo, hoy)) + "</p></div>" + chipEstado(e) + "</div>" +
        (e.estado === "por_confirmar" ? '<p class="cob-nota">' + esc(primerNombre(c)) + " avisó que ya pagó. Confírmalo cuando lo veas.</p>" : "") +
        (e.pendientes > 1 ? '<p class="cob-nota mal">Debe ' + e.pendientes + " mensualidades: " + esc(K.pendientes(c, K.sumarDias(hoy, -1)).map(function (x) { return K.fechaCorta(x, hoy); }).join(", ")) +
          (e.monto ? " (" + K.textoMonto(e.monto * e.pendientes) + ")" : "") + ". Cada «Pagado» registra una, empezando por la más antigua.</p>" : "") +
        (K.sinCorreo(c) ? '<p class="cob-nota gris">Sin correo: aún no tiene cuenta ni correo anotado.</p>' : "") +
        (e.estado === "inactivo" ? "" : '<div class="fila-btns" style="margin-top:14px"><button class="btn chico" id="kPagar">' + ico("check") + (e.estado === "por_confirmar" ? "Confirmar" : "Pagado") + '</button><button class="btn chico vidrio" id="kRecordar">' + ico("whatsapp") + "Recordatorio</button></div>") + "</div>";
    }
    if (pagos.length) html += '<div class="lbl grupo" style="margin-top:6px">Últimos pagos</div><div class="tarjeta sin-relleno"><div class="lista cob-hist">' + pagos.map(function (p, i) {
      return '<div class="item"><span class="ico cob-ico">' + ico("check") + '</span><span class="txt"><div class="t1">Mensualidad del ' + esc(K.fechaCorta(p.periodo, hoy)) + '</div><div class="t2">Pagada el ' + esc(K.fechaCorta(p.pagado_el, hoy)) + (K.montoDe(p.monto == null ? {} : { cobro_monto: p.monto }) ? " · " + K.textoMonto(p.monto) : "") + "</div></span>" +
        (i === 0 && K.deshacible(p, c) ? '<button class="btn chico vidrio" data-deshacer="' + p.id + '">Deshacer</button>' : "") + "</div>";
    }).join("") + "</div></div>";
    cont.innerHTML = html;
    var b;
    if ((b = UI.$("#kEditar"))) b.onclick = function () { hojaCobro(c); };
    if ((b = UI.$("#kConfig"))) b.onclick = function () { hojaCobro(c); };
    if ((b = UI.$("#kRecordar"))) b.onclick = function () { window.open(K.enlaceWhatsApp(c, datosPago(), hoy), "_blank"); };
    var bp = UI.$("#kPagar");
    if (bp) bp.onclick = async function () { if (bp.disabled) return; bp.disabled = true; try { await marcarPagado(c); } catch (er) { UI.error(er); } bp.disabled = false; };
    var bd = cont.querySelector("[data-deshacer]");
    if (bd) bd.onclick = async function () {
      var p = pagos[0];
      if (!(await UI.confirmar("¿Deshacer este pago?", "Se borra del historial y su próximo pago regresa al " + K.fechaMedia(p.periodo, hoy) + ".", "Deshacer pago"))) return;
      try {
        // Otro profe del equipo pudo cambiar algo mientras tanto: se revisa con los datos de ahora
        var g = await DB.uno("clientes", { id: c.id });
        if (!g || !K.deshacible(p, g)) { UI.aviso("No se deshizo: su mensualidad cambió mientras tanto. Te muestro cómo quedó.", true); return A().recargar(); }
        await DB.del("pagos", p.id); await DB.upd("clientes", c.id, { cobro_proximo: String(p.periodo).slice(0, 10) }); UI.aviso("Pago deshecho"); A().recargar();
      } catch (er) { UI.error(er); }
    };
  }

  /* Semana del alumno tipo calendario: rutina y comida de cada día, y si cumplió */
  async function pintarSemanaCli(c, asig, rutPorId, ses) {
    var cont = UI.$("#semanaCli"); if (!cont) return;
    var conNut = sec("nutricion"), pd = null; try { pd = conNut && V.planDeCliente ? await V.planDeCliente(c.id) : null; } catch (e) {}
    var DL = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"], hoyI = DB.hoyISO();
    var lun = new Date(inicioSemana() + "T12:00:00"), asA = asig.filter(function (a) { return a.activa; });
    var meta = 0, hechos = 0, filas = "";
    for (var i = 0; i < 7; i++) {
      var f = new Date(lun); f.setDate(f.getDate() + i); var iso = DB.hoyISO(f), dow = f.getDay();
      var rs = asA.filter(function (a) { return (a.dias || []).indexOf(dow) >= 0; }).map(function (a) { return rutPorId[a.rutina_id]; }).filter(Boolean);
      var hecho = ses.some(function (s) { return s.fecha === iso; });
      if (rs.length) { meta++; if (hecho) hechos++; }
      var est = hecho ? '<span class="estado e-ok">✓ Entrenó</span>' : !rs.length ? '<span class="estado e-off">Descanso</span>' : iso < hoyI ? '<span class="estado e-mal">No entrenó</span>' :
        iso === hoyI ? '<span class="estado e-pend">Hoy</span>' : '<span class="estado e-off">Pendiente</span>';
      var com = "";
      if (pd && V.indiceDia) { var dd = pd.plan.dias[V.indiceDia(pd.asig, pd.plan, iso)]; if (dd) { var tema = dd.nombre.replace(/^(Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo)\s*·?\s*/, ""), nc = (dd.comidas || []).length; com = "🥗 " + [tema, nc ? nc + (nc === 1 ? " comida" : " comidas") : "Sin comidas en el plan"].filter(Boolean).join(" · "); } }
      filas += '<div class="item sem-dia' + (iso === hoyI ? " hoy" : "") + '"><span class="ico sem-num"><small>' + DL[i].slice(0, 3) + "</small>" + f.getDate() + '</span><span class="txt"><div class="t1">' +
        (rs.length ? esc(rs.map(function (r) { return r.nombre; }).join(" + ")) : '<span style="color:var(--suave)">Sin entrenamiento</span>') + '</div><div class="t2">' + esc(com || (pd || !conNut ? "" : "Sin plan de alimentación")) + "</div></span>" + est + "</div>";
    }
    var pct = meta ? Math.round(hechos / meta * 100) : null;
    cont.innerHTML = '<div class="tarjeta"><div class="promo"><div style="flex:1"><h3>' + (meta ? hechos + " de " + meta + " entrenamientos" : "Sin rutinas con días asignados") + "</h3><p>Semana del " +
      lun.getDate() + " al " + (function () { var x = new Date(lun); x.setDate(x.getDate() + 6); return x.getDate(); })() + "</p></div>" + (pct != null ? '<span class="cumple grande ' + cumpleClase(pct) + '">' + pct + "%</span>" : "") + "</div>" +
      (meta ? '<div class="barrita ancha"><i class="b-' + cumpleClase(pct) + '" style="width:' + pct + '%"></i></div>' : "") + "</div>" +
      '<div class="tarjeta sin-relleno"><div class="lista">' + filas + "</div></div>";
  }

  /* Compartido con la app del cliente */
  function resumenMedidas(med) {
    if (!med.length) return '<div class="vacio" style="padding:10px">Sin medidas todavía.</div>';
    var pri = med[0], ult = med[med.length - 1];
    var campos = [["peso", "Peso", "kg"], ["cintura", "Cintura", "cm"], ["cadera", "Cadera", "cm"], ["pecho", "Pecho", "cm"], ["brazo", "Brazo", "cm"], ["pierna", "Pierna", "cm"], ["grasa", "Grasa", "%"]];
    var celdas = campos.filter(function (k) { return ult[k[0]] != null && ult[k[0]] !== ""; }).map(function (k) {
      var dif = pri !== ult && pri[k[0]] != null ? Number(ult[k[0]]) - Number(pri[k[0]]) : null;
      return '<div class="dato"><div class="v">' + UI.num(ult[k[0]]) + '<small style="font-size:13px;color:var(--suave)"> ' + k[2] + '</small></div><div class="l">' + k[1] +
        (dif ? ' · <span style="color:' + (dif < 0 ? "var(--ok)" : "var(--ambar)") + '">' + (dif > 0 ? "+" : "") + UI.num(dif) + "</span>" : "") + "</div></div>";
    }).join("");
    var pesos = med.filter(function (m) { return Number(m.peso) > 0; }).map(function (m) { return { f: m.fecha, v: Number(m.peso) }; });
    return '<div class="lbl" style="margin-bottom:8px">Última: ' + esc(UI.fecha(ult.fecha)) + '</div><div class="datos">' + celdas + "</div>" +
      (pesos.length > 1 ? '<div class="lbl" style="margin:14px 0 4px">Peso corporal</div>' + UI.grafica(pesos, "kg") : "") +
      '<div class="fotos" id="fotosMed" style="margin-top:12px"></div>';
  }
  async function pintarFotos(med) {
    var cont = UI.$("#fotosMed"); if (!cont) return;
    var con = med.filter(function (m) { return m.foto_path; }).slice(-6);
    var urls = await Promise.all(con.map(function (m) { return DB.urlFirmada("fotos", m.foto_path).catch(function () { return ""; }); }));
    cont.innerHTML = urls.map(function (u, i) { return u ? '<img src="' + esc(u) + '" alt="Foto del ' + esc(UI.fecha(con[i].fecha)) + '">' : ""; }).join("");
  }
  V.resumenMedidas = resumenMedidas; V.pintarFotos = pintarFotos;

  V.hojaMedida = function (c) {
    var campos = [["peso", "Peso (kg)"], ["cintura", "Cintura (cm)"], ["cadera", "Cadera (cm)"], ["pecho", "Pecho (cm)"], ["brazo", "Brazo (cm)"], ["pierna", "Pierna (cm)"], ["grasa", "Grasa (%)"]];
    UI.hoja("Nueva medida", '<div class="form"><div class="rejilla">' + campos.map(function (k) {
      return '<div class="campo"><label>' + k[1] + '</label><input class="entrada" inputmode="decimal" data-k="' + k[0] + '"></div>'; }).join("") +
      '</div><div class="campo"><label>Foto de progreso <span class="opc">opcional</span></label>' + UI.selector("mFoto", { tipo: "foto", ayuda: "Solo la ven el alumno y su entrenador." }) + "</div>" +
      '<button class="btn" id="mGuardar">Guardar</button></div>', function (h, cerrar) {
      var selM = UI.enlazarSelector(h, "mFoto");
      h.querySelector("#mGuardar").onclick = async function () {
        var fila = { entrenador_id: c.entrenador_id, cliente_id: c.id, fecha: DB.hoyISO() }, alguno = false;
        UI.$$("[data-k]", h).forEach(function (i) { var v = i.value.replace(",", ".").trim(); if (v) { fila[i.dataset.k] = Number(v); alguno = true; } });
        var f = selM.archivo();
        if (!alguno && !f) return UI.aviso("Escribe al menos una medida o sube una foto", true);
        this.disabled = true;
        try {
          if (f) {
            var blob = await UI.comprimir(f, 1280);
            fila.foto_path = c.entrenador_id + "/" + c.id + "/" + DB.uuid() + ".jpg";
            await DB.subir("fotos", fila.foto_path, blob);
          }
          await DB.ins("medidas", fila); cerrar(); UI.aviso("Medida guardada ✓"); A().recargar();
        } catch (e) { UI.error(e); this.disabled = false; }
      };
    });
  };

  V.hojaSesion = function (s) {
    var grupos = {};
    (s.series || []).forEach(function (x) { (grupos[x.ref] = grupos[x.ref] || { nombre: x.nombre, series: [] }).series.push(x); });
    UI.hoja(s.rutina_nombre || "Sesión", '<p style="color:var(--suave);margin:-6px 0 14px">' + esc(UI.fecha(s.fecha)) + (s.calificacion ? " · ★ " + s.calificacion : "") + "</p>" +
      (s.comentario ? '<div class="tarjeta" style="margin-bottom:12px"><p style="color:#fff">“' + esc(s.comentario) + "”</p></div>" : "") +
      Object.keys(grupos).map(function (k) {
        var g = grupos[k];
        return '<div class="tarjeta" style="margin-bottom:10px;padding:14px"><h3 style="font-size:16px">' + esc(g.nombre) + "</h3>" + g.series.map(function (x) {
          return '<div style="display:flex;justify-content:space-between;color:var(--suave);font-size:14px;margin-top:6px"><span>Serie ' + x.serie + "</span><span>" +
            (x.peso ? UI.num(x.peso) + " kg × " : "") + (x.reps ? x.reps + " reps" : "–") + (x.rir !== "" && x.rir != null ? " · " + (x.tipo || "RIR") + " " + esc(x.rir) : "") + "</span></div>";
        }).join("") + "</div>";
      }).join("") + (Object.keys(grupos).length ? "" : '<div class="vacio">No registró series.</div>'));
  };

  /* ───────── Rutinas ───────── */
  V.rutinas = async function () {
    UI.tabbar(TABS, "entreno");
    app().innerHTML = UI.cargando();
    var d = await cargarTodo();
    app().innerHTML = A().bandaDemo() + '<section class="hero compacto"><div class="cab-pag">' + avatarEnt() + '<div class="cab-txt"><small>Entreno</small><div class="subnav"><a class="on" href="#/rutinas">Rutinas</a><a href="#/biblioteca">Ejercicios</a></div></div>' +
      '<a class="btn-redondo" href="#/rutina/nueva" aria-label="Nueva rutina">' + ico("mas") + "</a></div></section>" +
      '<div class="contenido"><label class="buscador buscador-c">' + ico("buscar", ' width="19" height="19"') + '<input id="buscar" placeholder="Buscar rutina" autocomplete="off"></label><div id="lista" class="rut-lista"></div>' +
      '<div class="fila-btns"><a class="btn azul" href="#/rutina/nueva">' + ico("mas") + "Nueva rutina</a>" +
      (iaActiva() ? '<button class="btn" id="conIA">' + ico("chispa") + "Crear con IA</button>" : "") + "</div></div>";
    if (iaActiva()) UI.$("#conIA").onclick = function () {
      hojaIA("Crear rutina con IA", "Ej. Pierna y glúteo para principiante, 45 min, en gimnasio", [
        "Cuerpo completo para principiante, 3 días, con mancuernas",
        "Torso hipertrofia, intermedio, 60 min",
        "Pierna y glúteo, 45 min, cuida rodillas",
        "Circuito en casa sin equipo, 30 min"
      ], async function (pedido) {
        var cat = await catalogoIA();
        var res = await DB.ia({ accion: "rutina", pedido: pedido, ejercicios: cat.lista });
        var r = rutinaDesdeIA(res.rutina, cat.porRef);
        if (!r.bloques.length) throw new Error("La IA no encontró ejercicios para ese pedido. Prueba con otras palabras.");
        sessionStorage.setItem("pulso_rutina_ia", JSON.stringify(r));
        A().ir("rutina/nueva");
      });
    };
    function lista(q) {
      var n = UI.normal(q);
      var fs = d.rutinas.filter(function (r) { return !n || UI.normal(r.nombre).indexOf(n) >= 0; });
      UI.$("#lista").innerHTML = fs.length ? fs.map(function (r) {
        var ne = (r.bloques || []).reduce(function (t, b) { return t + b.items.length; }, 0);
        var nc = d.asig.filter(function (a) { return a.rutina_id === r.id; }).length;
        var musc = Array.from(new Set((r.bloques || []).reduce(function (t, b) { return t.concat(b.items.map(function (it) { return it.musculo || it.m || ""; })); }, []).filter(Boolean))).slice(0, 3);
        return '<a class="tarjeta rut-card" href="#/rutina/' + r.id + '"><div class="rut-top"><span class="rut-ico">' + ico("pesa") + '</span><div style="flex:1;min-width:0"><h3>' + esc(r.nombre) + "</h3>" +
          (r.descripcion ? "<p>" + esc(r.descripcion) + "</p>" : "") + '</div><span class="chev">' + ico("der") + '</span></div><div class="cli-tags" style="margin-top:12px">' +
          '<span class="tag">' + ne + " ejercicios</span>" + (ne ? '<span class="tag">~' + minutosRutina(r) + " min</span>" : "") + '<span class="tag t-entreno">' + ico("clientes") + nc + (nc === 1 ? " alumno" : " alumnos") + "</span>" +
          musc.map(function (m) { return '<span class="tag">' + esc(m) + "</span>"; }).join("") + "</div></a>";
      }).join("") : '<div class="tarjeta"><div class="vacio">' + ico("rutinas") + (d.rutinas.length ? "Nada coincide." : "Aún no tienes rutinas. Crea la primera con el botón +.") + "</div></div>";
    }
    lista("");
    UI.$("#buscar").oninput = function () { lista(this.value); };
    // Plantillas listas para copiar
    fetch("datos/plantillas-rutinas.json").then(function (x) { return x.json(); }).then(function (pls) {
      var cont = document.createElement("div");
      cont.innerHTML = '<div class="titulo-sec"><h2>Empieza con una plantilla</h2></div><div class="plant-tira">' + pls.map(function (p) {
        var n = p.bloques.reduce(function (t, b) { return t + b.items.length; }, 0);
        return '<button class="plant-card" data-pl="' + esc(p.id) + '"><span class="pc-emoji">' + p.emoji + "</span><b>" + esc(p.nombre) + "</b><small>" + esc(p.descripcion) + '</small><span class="cli-tags"><span class="tag">' + n + ' ejercicios</span><span class="tag">' + esc(p.nivel) + "</span></span></button>";
      }).join("") + "</div>";
      var c = UI.$(".contenido"); if (!c) return;
      c.appendChild(cont);
      UI.$$("[data-pl]", cont).forEach(function (b) {
        b.onclick = function () { verPlantilla(pls.find(function (p) { return p.id === b.dataset.pl; })); };
      });
    }).catch(function () {});
    function verPlantilla(p) {
      UI.hoja(p.emoji + " " + p.nombre, '<p class="ayuda" style="margin:-8px 0 10px">' + esc(p.descripcion) + " · " + esc(p.dias) + "</p>" +
        p.bloques.map(function (b) {
          return '<div class="lbl" style="margin:12px 4px 6px">' + esc(b.nombre) + '</div><div class="tarjeta sin-relleno"><div class="lista">' + b.items.map(function (it) {
            return '<div class="item"><span class="ico cuadro">' + UI.miniEj(it) + '</span><span class="txt"><div class="t1">' + esc(it.nombre) + '</div><div class="t2">' +
              esc([it.series + " series", it.reps && it.reps + " reps", it.tiempo, it.intTipo && it.int && it.intTipo + " " + it.int].filter(Boolean).join(" · ")) + "</div></span></div>";
          }).join("") + "</div></div>";
        }).join("") + '<button class="btn" id="usarPl" style="margin-top:16px">' + ico("mas") + "Usar esta plantilla</button>" +
        '<p class="nota-demo">Se copia a tus rutinas y la puedes cambiar como quieras.</p>', function (h, cerrar) {
        h.querySelector("#usarPl").onclick = async function () {
          this.disabled = true;
          try {
            var bl = p.bloques.map(function (b) {
              return { id: DB.uuid(), nombre: b.nombre, items: b.items.map(function (it) { return Object.assign({ id: DB.uuid(), video: "", peso: "", grupo: "" }, it); }) };
            });
            var n = await DB.ins("rutinas", { entrenador_id: eid(), nombre: p.nombre, descripcion: p.descripcion, bloques: bl });
            cerrar(); UI.aviso("Plantilla copiada ✓ Ajústala a tu gusto"); A().ir("rutina/" + n.id);
          } catch (e) { UI.error(e); this.disabled = false; }
        };
      });
    }
  };

  /* Editor */
  V.rutina = async function (id) {
    UI.tabbar(null);
    document.body.classList.add("ancho");
    app().innerHTML = UI.cargando();
    var r = id === "nueva" ? { nombre: "", descripcion: "", bloques: [{ id: DB.uuid(), nombre: "Calentamiento", items: [] }, { id: DB.uuid(), nombre: "Bloque principal", items: [] }] }
      : await DB.uno("rutinas", { id: id });
    if (!r) return A().ir("rutinas");
    var cambios = false;
    function marcar() { cambios = true; }
    var deIA = id === "nueva" && sessionStorage.getItem("pulso_rutina_ia");
    if (deIA) {
      sessionStorage.removeItem("pulso_rutina_ia");
      try { r = JSON.parse(deIA); cambios = true; setTimeout(function () { UI.aviso("✨ Rutina lista: revísala y pulsa Guardar"); }, 300); } catch (e) {}
    }
    function item(b, it, i) {
      var sigUnido = b.items[i + 1] && it.grupo && b.items[i + 1].grupo === it.grupo;
      return '<div class="ej' + (it.grupo ? " super" : "") + '" data-i="' + i + '"><div class="ej-cab"><span class="ico">' + UI.miniEj(it) + '<b class="ej-num">' + (i + 1) + '</b></span><div class="nom">' + esc(it.nombre) +
        "<small>" + esc([it.series && it.series + " series", it.reps && it.reps + " reps", it.tiempo, it.intTipo && it.int && it.intTipo + " " + it.int].filter(Boolean).join(" · ")) + "</small></div>" +
        '<button class="mini" data-acc="sube" aria-label="Subir">' + ico("arriba") + '</button><button class="mini" data-acc="quita" aria-label="Quitar">' + ico("x") + "</button></div>" +
        '<div class="ej-campos">' +
        campo("Series", "series", it.series, "numeric") + campo("Reps", "reps", it.reps, "text", "8-10") + campo("Peso kg", "peso", it.peso, "decimal") + campo("Desc. (s)", "descanso", it.descanso, "numeric") +
        '<div class="campo ancho2"><label>Intensidad</label><div style="display:flex;gap:6px"><select class="entrada" data-k="intTipo" style="flex:1">' +
        ["", "RIR", "RPE", "%"].map(function (o) { return '<option value="' + o + '"' + (it.intTipo === o ? " selected" : "") + ">" + (o || "—") + "</option>"; }).join("") +
        '</select><input class="entrada" data-k="int" value="' + esc(it.int || "") + '" style="flex:1" inputmode="decimal"></div></div>' +
        campo("Tiempo", "tiempo", it.tiempo, "text", "30 s", "ancho2") +
        '<div class="campo ancho4"><label>Nota para el alumno</label><input class="entrada izq" data-k="nota" value="' + esc(it.nota || "") + '" placeholder="Técnica, tempo, etc."></div></div>' +
        (b.items[i + 1] ? '<button class="liga-super" data-acc="une" style="background:none;border:0;cursor:pointer">' + ico("liga", ' width="15" height="15"') +
          (sigUnido ? "En superserie con el siguiente · separar" : "Unir con el siguiente (superserie / circuito)") + "</button>" : "") + "</div>";
    }
    function campo(lbl, k, v, modo, ph, cls) {
      return '<div class="campo ' + (cls || "") + '"><label>' + lbl + '</label><input class="entrada" data-k="' + k + '" value="' + esc(v == null ? "" : v) + '" inputmode="' + modo + '"' + (ph ? ' placeholder="' + ph + '"' : "") + "></div>";
    }
    function dibujar() {
      var nEj = r.bloques.reduce(function (t, b) { return t + b.items.length; }, 0), nSer = r.bloques.reduce(function (t, b) { return t + b.items.reduce(function (u, it) { return u + (Number(it.series) || 0); }, 0); }, 0);
      app().innerHTML = A().bandaDemo() + '<section class="hero compacto editor-cab"><div class="barra-sup" style="justify-content:space-between">' + atras("rutinas", "Rutinas") +
        '<div style="display:flex;gap:8px">' + (iaActiva() ? '<button class="btn-redondo" id="ajustarIA" aria-label="Ajustar con IA" title="Ajustar con IA">' + ico("chispa") + "</button>" : "") + (r.id ? '<button class="btn-redondo" id="duplicar" aria-label="Duplicar">' + ico("duplicar") + '</button><button class="btn-redondo" id="borrar" aria-label="Eliminar">' + ico("basura") + "</button>" : "") +
        '</div></div><input class="titulo-pag" id="rNombre" value="' + esc(r.nombre) + '" placeholder="Nombre de la rutina" style="background:none;border:0;outline:0;width:100%;color:#fff">' +
        '<input id="rDesc" value="' + esc(r.descripcion || "") + '" placeholder="Descripción (opcional)" style="background:none;border:0;outline:0;width:100%;color:var(--suave);font-size:16px;margin-top:4px">' +
        '<div class="cli-tags" style="margin-top:12px"><span class="tag t-entreno">' + ico("pesa") + nEj + (nEj === 1 ? " ejercicio" : " ejercicios") + '</span><span class="tag">' + nSer + ' series</span>' + (nEj ? '<span class="tag">~' + minutosRutina(r) + " min</span>" : "") + '<span class="tag">' + r.bloques.length + (r.bloques.length === 1 ? " bloque" : " bloques") + "</span></div></section>" +
        '<div class="contenido" id="bloques">' + r.bloques.map(function (b, bi) {
          return '<div class="bloque" data-b="' + bi + '"><div class="bloque-cab"><span class="bloque-num">' + (bi + 1) + '</span><input data-bn value="' + esc(b.nombre) + '" placeholder="Nombre del bloque">' +
            (bi > 0 ? '<button class="mini" data-bacc="sube" aria-label="Subir bloque">' + ico("arriba") + "</button>" : "") + '<button class="mini" data-bacc="quita" aria-label="Quitar bloque">' + ico("basura") + "</button></div>" +
            b.items.map(function (it, i) { return item(b, it, i); }).join("") +
            '<button class="btn vidrio chico" data-bacc="agrega" style="margin-top:10px;width:100%">' + ico("mas") + "Agregar ejercicio</button></div>";
        }).join("") + '<button class="btn vidrio" id="nuevoBloque">' + ico("mas") + "Agregar bloque</button>" +
        '<div class="fila-btns" style="position:sticky;bottom:calc(12px + var(--abajo));z-index:5"><button class="btn" id="guardar">' + ico("check") + "Guardar rutina</button>" +
        (r.id ? '<button class="btn azul" id="asignarR" style="flex:.6">Asignar</button>' : "") + "</div></div>";
      enlazar();
    }
    function enlazar() {
      var salir = UI.$(".hero .atras");
      if (salir) salir.onclick = async function (e) {
        if (!cambios) return;
        e.preventDefault();
        if (await UI.confirmar("¿Salir sin guardar?", "Tienes cambios en esta rutina que todavía no guardaste. Si sales, se pierden.", "Salir sin guardar")) {
          cambios = false; A().ir("rutinas");
        }
      };
      UI.$("#rNombre").oninput = function () { r.nombre = this.value; marcar(); };
      UI.$("#rDesc").oninput = function () { r.descripcion = this.value; marcar(); };
      UI.$$(".bloque").forEach(function (el) {
        var b = r.bloques[Number(el.dataset.b)];
        el.querySelector("[data-bn]").oninput = function () { b.nombre = this.value; marcar(); };
        UI.$$(".ej", el).forEach(function (ejEl) {
          var it = b.items[Number(ejEl.dataset.i)];
          UI.$$("[data-k]", ejEl).forEach(function (inp) {
            inp.oninput = inp.onchange = function () {
              var k = inp.dataset.k, v = inp.value;
              it[k] = (k === "series" || k === "descanso") ? (v === "" ? "" : Number(v)) : v; marcar();
              var sm = ejEl.querySelector(".nom small");
              sm.textContent = [it.series && it.series + " series", it.reps && it.reps + " reps", it.tiempo, it.intTipo && it.int && it.intTipo + " " + it.int].filter(Boolean).join(" · ");
            };
          });
          UI.$$("[data-acc]", ejEl).forEach(function (btn) {
            btn.onclick = function () {
              var i = Number(ejEl.dataset.i), acc = btn.dataset.acc;
              if (acc === "quita") b.items.splice(i, 1);
              if (acc === "sube" && i > 0) { var t = b.items[i - 1]; b.items[i - 1] = b.items[i]; b.items[i] = t; }
              if (acc === "une") {
                var sig = b.items[i + 1];
                if (it.grupo && sig.grupo === it.grupo) sig.grupo = "";
                else { var g = it.grupo || String.fromCharCode(65 + Math.floor(Math.random() * 26)); it.grupo = g; sig.grupo = g; }
              }
              b.items.forEach(function (x, j) { // limpia grupos sueltos
                if (x.grupo && !(b.items[j - 1] && b.items[j - 1].grupo === x.grupo) && !(b.items[j + 1] && b.items[j + 1].grupo === x.grupo)) x.grupo = "";
              });
              marcar(); dibujar();
            };
          });
        });
        UI.$$("[data-bacc]", el).forEach(function (btn) {
          btn.onclick = async function () {
            var bi = Number(el.dataset.b), acc = btn.dataset.bacc;
            if (acc === "agrega") return elegirEjercicio(function (ej) {
              b.items.push({ id: DB.uuid(), ref: ej.ref, nombre: ej.nombre, img: ej.img || "", video: ej.video || "", series: 3, reps: "10", tiempo: "", descanso: 60, peso: "", intTipo: "", int: "", nota: "", grupo: "" });
              marcar(); clearTimeout(window.__tDib); window.__tDib = setTimeout(dibujar, 0);
              setTimeout(function () { var bl = UI.$$(".bloque")[bi]; var ult = bl && UI.$$(".ej", bl).pop(); if (ult) ult.scrollIntoView({ block: "center", behavior: "smooth" }); }, 50);
            });
            if (acc === "quita") {
              if (b.items.length && !(await UI.confirmar("¿Quitar el bloque “" + b.nombre + "”?", "Se quitan sus " + b.items.length + " ejercicios.", "Quitar"))) return;
              r.bloques.splice(bi, 1);
            }
            if (acc === "sube" && bi > 0) { var t = r.bloques[bi - 1]; r.bloques[bi - 1] = b; r.bloques[bi] = t; }
            marcar(); dibujar();
          };
        });
      });
      UI.$("#nuevoBloque").onclick = function () { r.bloques.push({ id: DB.uuid(), nombre: "Nuevo bloque", items: [] }); marcar(); dibujar(); };
      UI.$("#guardar").onclick = guardar;
      var ar = UI.$("#asignarR");
      if (ar) ar.onclick = async function () {
        if (cambios) await guardar(true);
        var cl = await DB.sel("clientes", { entrenador_id: eid() }, { orden: "nombre" });
        hojaAsignar({ rutinaId: r.id, clientes: cl });
      };
      if (UI.$("#ajustarIA")) UI.$("#ajustarIA").onclick = function () {
        var vacia = !r.bloques.some(function (b) { return b.items.length; });
        hojaIA(vacia ? "Armar con IA" : "Ajustar con IA", vacia ? "Ej. Espalda y bíceps, intermedio, 50 min" : "Ej. Hazla más ligera, cambia la barra por mancuernas", vacia ? [
          "Cuerpo completo para principiante", "Pierna con énfasis en glúteo", "Empuje (pecho, hombro, tríceps)"
        ] : ["Hazla más ligera para esta semana", "Cámbiala para entrenar en casa con mancuernas", "Agrega un bloque de abdomen", "Súbele la intensidad"], async function (pedido) {
          var cat = await catalogoIA();
          var actual = { nombre: r.nombre, bloques: r.bloques.map(function (b) {
            return { nombre: b.nombre, items: b.items.map(function (it) { return { ref: it.ref, nombre: it.nombre, series: it.series, reps: it.reps, tiempo: it.tiempo, descanso: it.descanso, intTipo: it.intTipo, int: it.int, nota: it.nota, superserie: !!it.grupo }; }) };
          }) };
          // los ejercicios que ya están en la rutina también cuentan como disponibles
          r.bloques.forEach(function (b) { b.items.forEach(function (it) {
            if (!cat.porRef[it.ref]) { cat.porRef[it.ref] = { nombre: it.nombre, img: it.img, video: it.video }; cat.lista.push({ ref: it.ref, nombre: it.nombre }); }
          }); });
          var res = await DB.ia(vacia ? { accion: "rutina", pedido: pedido, ejercicios: cat.lista } : { accion: "variar", pedido: pedido, rutina: actual, ejercicios: cat.lista });
          var nueva = rutinaDesdeIA(res.rutina, cat.porRef);
          if (!nueva.bloques.length) throw new Error("La IA no devolvió ejercicios. Prueba con otras palabras.");
          if (!r.nombre.trim()) r.nombre = nueva.nombre;
          if (!(r.descripcion || "").trim()) r.descripcion = nueva.descripcion;
          r.bloques = nueva.bloques; marcar(); dibujar();
          UI.aviso("✨ Listo: revisa y pulsa Guardar");
        });
      };
      var du = UI.$("#duplicar");
      if (du) du.onclick = async function () {
        try {
          var copia = await DB.ins("rutinas", { entrenador_id: eid(), nombre: r.nombre + " (copia)", descripcion: r.descripcion, bloques: r.bloques });
          UI.aviso("Rutina duplicada ✓"); A().ir("rutina/" + copia.id);
        } catch (e) { UI.error(e); }
      };
      var bo = UI.$("#borrar");
      if (bo) bo.onclick = async function () {
        if (!(await UI.confirmar("¿Eliminar “" + r.nombre + "”?", "Se quita también a los alumnos que la tienen asignada. Su historial se conserva."))) return;
        try { await DB.del("rutinas", r.id); cambios = false; UI.aviso("Rutina eliminada"); A().ir("rutinas"); } catch (e) { UI.error(e); }
      };
    }
    async function guardar(silencio) {
      if (!r.nombre.trim()) { UI.aviso("Ponle nombre a la rutina", true); UI.$("#rNombre").focus(); return; }
      try {
        var datos = { nombre: r.nombre.trim(), descripcion: (r.descripcion || "").trim(), bloques: r.bloques, actualizado: new Date().toISOString() };
        if (r.id) await DB.upd("rutinas", r.id, datos);
        else { var n = await DB.ins("rutinas", Object.assign({ entrenador_id: eid() }, datos)); r.id = n.id; cambios = false; if (silencio !== true) UI.aviso("Rutina guardada ✓"); return A().ir("rutina/" + r.id); }
        cambios = false; if (silencio !== true) UI.aviso("Rutina guardada ✓");
      } catch (e) { UI.error(e); }
    }
    window.onbeforeunload = function () { return cambios ? "Hay cambios sin guardar" : undefined; };
    dibujar();
  };

  /* ───────── IA ───────── */
  async function catalogoIA() {
    var r = await Promise.all([UI.biblioteca(), DB.sel("ejercicios", { entrenador_id: eid() }, { orden: "nombre" })]);
    var lista = [], porRef = {};
    r[1].forEach(function (e) {
      var ref = "own:" + e.id;
      lista.push({ ref: ref, nombre: e.nombre, m: e.musculo || "", e: e.equipo || "" });
      porRef[ref] = { nombre: e.nombre, img: e.imagen_url || "", video: e.video_url || "" };
    });
    r[0].filter(function (e) { return e.es; }).forEach(function (e) {
      var ref = "lib:" + e.id;
      lista.push({ ref: ref, nombre: e.n, m: e.m, e: e.e });
      porRef[ref] = { nombre: e.n, img: e.img[0] || "", video: "" };
    });
    return { lista: lista, porRef: porRef };
  }
  function rutinaDesdeIA(ia, porRef) {
    var letras = "ABCDEFGHIJKLMNOPQRSTUVWXYZ", g = 0;
    var bloques = (ia.bloques || []).map(function (b) {
      var items = (b.items || []).filter(function (it) { return porRef[it.ref]; }).map(function (it) {
        var ej = porRef[it.ref];
        return { id: DB.uuid(), ref: it.ref, nombre: ej.nombre, img: ej.img, video: ej.video, series: Number(it.series) || 3, reps: String(it.reps || ""), tiempo: String(it.tiempo || ""),
          descanso: Number(it.descanso) || 60, peso: "", intTipo: it.intTipo || "", int: String(it.int || ""), nota: String(it.nota || ""), grupo: "", _sup: !!it.superserie_con_siguiente };
      });
      items.forEach(function (it, i) {
        if (it._sup && items[i + 1]) { var letra = it.grupo || letras[g++ % 26]; it.grupo = letra; items[i + 1].grupo = letra; }
      });
      items.forEach(function (it) { delete it._sup; });
      return { id: DB.uuid(), nombre: b.nombre || "Bloque", items: items };
    }).filter(function (b) { return b.items.length; });
    return { nombre: ia.nombre || "", descripcion: ia.descripcion || "", bloques: bloques };
  }
  function hojaIA(titulo, ejemplo, sugerencias, alEnviar) {
    UI.hoja(titulo, '<div class="form"><p style="color:var(--suave);margin:-6px 0 0;line-height:1.4">Escribe lo que necesitas: objetivo, nivel, tiempo, equipo, lesiones… La IA usa los ejercicios de tu biblioteca.</p>' +
      '<textarea class="entrada" id="iaPedido" maxlength="600" placeholder="' + esc(ejemplo) + '"></textarea><div class="chips">' +
      sugerencias.map(function (s) { return '<button class="chip" data-s="' + esc(s) + '">' + esc(s) + "</button>"; }).join("") +
      '</div><button class="btn" id="iaIr">' + ico("chispa") + 'Generar</button><p class="nota-demo">Tarda unos segundos. Revisa siempre lo que propone antes de asignarlo.</p></div>', function (h, cerrar) {
      UI.$$("[data-s]", h).forEach(function (b) { b.onclick = function () { h.querySelector("#iaPedido").value = b.dataset.s; }; });
      var ir = h.querySelector("#iaIr");
      ir.onclick = async function () {
        var pedido = h.querySelector("#iaPedido").value.trim();
        if (!pedido) return UI.aviso("Escribe qué necesitas", true);
        ir.disabled = true; ir.innerHTML = '<span class="girar" style="width:18px;height:18px;border-width:2px;border-color:rgba(255,255,255,.3);border-top-color:#fff"></span>Pensando…';
        try { await alEnviar(pedido); cerrar(); }
        catch (e) { UI.error(e); ir.disabled = false; ir.innerHTML = ico("chispa") + "Generar"; }
      };
    });
  }

  /* Selector de ejercicios (biblioteca + propios) */
  async function elegirEjercicio(alElegir) {
    var r = await Promise.all([UI.biblioteca(), DB.sel("ejercicios", { entrenador_id: eid() }, { orden: "nombre" })]);
    var todos = r[1].map(function (e) { return { ref: "own:" + e.id, nombre: e.nombre, m: e.musculo || "Propio", e: e.equipo || "", img: e.imagen_url || "", video: e.video_url || "", propio: true }; })
      .concat(r[0].map(function (e) { return { ref: "lib:" + e.id, nombre: e.n, en: e.en, m: e.m, e: e.e, img: e.img[0] || "" }; }));
    var musculos = ["Todos", "Propios"].concat(Array.from(new Set(r[0].map(function (e) { return e.m; }))).sort());
    var filtro = "Todos", q = "", sel = [];
    UI.hoja("Agregar ejercicios", '<p class="ayuda" style="margin:-8px 0 10px">Toca todos los que quieras y agrégalos juntos.</p><label class="buscador" style="background:rgba(255,255,255,.08)">' + ico("buscar", ' width="20" height="20"') +
      '<input id="eq" placeholder="Buscar: sentadilla, press, curl…"></label><div class="chips scroll" id="em" style="margin-top:12px">' +
      musculos.map(function (m, i) { return '<button class="chip' + (i ? "" : " on") + '" data-m="' + esc(m) + '">' + esc(m) + "</button>"; }).join("") +
      '</div><div class="lista" id="el" style="margin:8px -18px 0"></div><div class="elegir-barra" id="eBarra" hidden><button class="btn" id="eAgregar"></button></div>', function (h, cerrar) {
      function barra() {
        var b = h.querySelector("#eBarra"); b.hidden = !sel.length;
        h.querySelector("#eAgregar").innerHTML = ico("mas") + "Agregar " + sel.length + (sel.length === 1 ? " ejercicio" : " ejercicios");
      }
      h.querySelector("#eAgregar").onclick = function () { var l = sel.slice(); cerrar(); l.forEach(function (i) { alElegir(todos[i]); }); if (l.length > 1) UI.aviso(l.length + " ejercicios agregados"); };
      function lista() {
        var n = UI.normal(q);
        var fs = todos.filter(function (e) {
          if (filtro === "Propios" && !e.propio) return false;
          if (filtro !== "Todos" && filtro !== "Propios" && e.m !== filtro) return false;
          return !n || UI.normal(e.nombre + " " + (e.en || "")).indexOf(n) >= 0;
        }).slice(0, 80);
        h.querySelector("#el").innerHTML = fs.length ? fs.map(function (e, i) {
          var ix = todos.indexOf(e), k = sel.indexOf(ix);
          return '<div class="item elegible' + (k >= 0 ? " sel" : "") + '" data-i="' + ix + '"><span class="ico cuadro">' + UI.miniEj(e) + '</span><span class="txt"><div class="t1">' + esc(e.nombre) +
            '</div><div class="t2">' + esc([e.m, e.e].filter(Boolean).join(" · ")) + '</div></span><span class="marca-sel">' + (k >= 0 ? k + 1 : "") + "</span></div>";
        }).join("") : '<div class="vacio">Nada encontrado. Puedes crear tu propio ejercicio en la pestaña Ejercicios.</div>';
        UI.$$("[data-i]", h).forEach(function (el) {
          el.onclick = function () {
            var ix = Number(el.dataset.i), k = sel.indexOf(ix);
            if (k >= 0) sel.splice(k, 1); else sel.push(ix);
            lista(); barra();
          };
        });
      }
      lista();
      h.querySelector("#eq").oninput = function () { q = this.value; lista(); };
      UI.$$("#em .chip", h).forEach(function (b) { b.onclick = function () { filtro = b.dataset.m; UI.$$("#em .chip", h).forEach(function (x) { x.classList.toggle("on", x === b); }); lista(); }; });
    });
  }

  /* ───────── Biblioteca ───────── */
  V.biblioteca = async function () {
    UI.tabbar(TABS, "entreno");
    app().innerHTML = UI.cargando();
    var r = await Promise.all([UI.biblioteca(), DB.sel("ejercicios", { entrenador_id: eid() }, { orden: "nombre" })]);
    var lib = r[0], propios = r[1];
    var musculos = ["Todos"].concat(Array.from(new Set(lib.map(function (e) { return e.m; }))).sort());
    var vista = propios.length ? "propios" : "biblio", filtro = "Todos", q = "";
    app().innerHTML = A().bandaDemo() + '<section class="hero compacto"><div class="cab-pag">' + avatarEnt() + '<div class="cab-txt"><small>Entreno</small><div class="subnav"><a href="#/rutinas">Rutinas</a><a class="on" href="#/biblioteca">Ejercicios</a></div></div>' +
      '<button class="btn-redondo" id="nuevoEj" aria-label="Nuevo ejercicio">' + ico("mas") + "</button></div></section>" +
      '<div class="contenido"><label class="buscador buscador-c">' + ico("buscar", ' width="19" height="19"') + '<input id="buscar" placeholder="Buscar ejercicio" autocomplete="off"></label><div class="segmento"><button data-v="propios">Mis ejercicios (' + propios.length +
      ')</button><button data-v="biblio">Biblioteca (' + lib.length + ')</button></div><div class="chips scroll" id="musc"></div>' +
      '<div class="tarjeta sin-relleno"><div class="lista" id="lista"></div></div></div>';
    function dibujar() {
      UI.$$(".segmento button").forEach(function (b) { b.classList.toggle("on", b.dataset.v === vista); });
      UI.$("#musc").innerHTML = vista === "biblio" ? musculos.map(function (m) { return '<button class="chip' + (m === filtro ? " on" : "") + '" data-m="' + esc(m) + '">' + esc(m) + "</button>"; }).join("") : "";
      UI.$$("#musc .chip").forEach(function (b) { b.onclick = function () { filtro = b.dataset.m; dibujar(); }; });
      var n = UI.normal(q), fs;
      if (vista === "propios") {
        fs = propios.filter(function (e) { return !n || UI.normal(e.nombre).indexOf(n) >= 0; });
        UI.$("#lista").innerHTML = fs.length ? fs.map(function (e) {
          return '<div class="item" data-p="' + e.id + '"><span class="ico cuadro">' + (e.imagen_url ? '<img src="' + esc(e.imagen_url) + '" alt="">' : ico(e.video_url ? "video" : "pesa")) +
            '</span><span class="txt"><div class="t1">' + esc(e.nombre) + '</div><div class="t2">' + esc([e.musculo, e.equipo, e.video_url ? "con video" : ""].filter(Boolean).join(" · ")) +
            '</div></span><span class="chev">' + ico("der") + "</span></div>";
        }).join("") : '<div class="vacio">' + ico("video") + "Sube tus propios ejercicios con tu video de YouTube. Pulsa +.</div>";
        UI.$$("[data-p]").forEach(function (el) { el.onclick = function () { hojaEjercicio(propios.find(function (e) { return e.id === el.dataset.p; })); }; });
      } else {
        fs = lib.filter(function (e) { return (filtro === "Todos" || e.m === filtro) && (!n || UI.normal(e.n + " " + e.en).indexOf(n) >= 0); });
        UI.$("#lista").innerHTML = fs.slice(0, 120).map(function (e) {
          return '<div class="item" data-l="' + esc(e.id) + '"><span class="ico cuadro">' + UI.miniEj({ img: e.img[0] }) + '</span><span class="txt"><div class="t1">' + esc(e.n) +
            '</div><div class="t2">' + esc(e.m + " · " + e.e) + "</div></span></div>";
        }).join("") + (fs.length > 120 ? '<div class="vacio">Y ' + (fs.length - 120) + " más. Busca para afinar.</div>" : "") + (fs.length ? "" : '<div class="vacio">Nada encontrado.</div>');
        UI.$$("[data-l]").forEach(function (el) { el.onclick = function () { verLib(lib.find(function (e) { return e.id === el.dataset.l; })); }; });
      }
    }
    function verLib(e) {
      UI.hoja(e.n, '<p style="color:var(--suave);margin:-8px 0 8px">' + esc(e.m + " · " + e.e + " · " + e.c) + (e.es ? "" : " · " + esc(e.en)) + "</p>" +
        e.img.map(function (i) { return '<img class="foto-ej" src="' + esc(UI.imgEj(i)) + '" alt="">'; }).join(""));
    }
    UI.$$(".segmento button").forEach(function (b) { b.onclick = function () { vista = b.dataset.v; dibujar(); }; });
    UI.$("#buscar").oninput = function () { q = this.value; dibujar(); };
    UI.$("#nuevoEj").onclick = function () { hojaEjercicio(); };
    dibujar();
  };

  function hojaEjercicio(e) {
    e = e || {};
    var tieneVideoArchivo = UI.esVideoArchivo(e.video_url), tieneYt = !!UI.youtube(e.video_url);
    UI.hoja(e.id ? "Editar ejercicio" : "Nuevo ejercicio", '<div class="form">' +
      '<div class="campo"><label>Nombre del ejercicio</label><input class="entrada" id="xN" value="' + esc(e.nombre || "") + '" placeholder="Ej. Sentadilla búlgara"></div>' +
      '<div class="rejilla"><div class="campo"><label>Músculo</label><input class="entrada" id="xM" value="' + esc(e.musculo || "") + '" placeholder="Ej. Pierna"></div>' +
      '<div class="campo"><label>Equipo</label><input class="entrada" id="xE" value="' + esc(e.equipo || "") + '" placeholder="Ej. Mancuernas"></div></div>' +
      '<div class="campo"><label>1. Foto del ejercicio <span class="opc">opcional</span></label>' +
      UI.selector("xI", { tipo: "foto", actual: e.imagen_url, ayuda: "Se ve en tu lista de ejercicios y en las rutinas." }) + "</div>" +
      '<div class="campo"><label>2. Video de cómo se hace <span class="opc">opcional</span></label>' +
      '<div class="segmento" id="xVM"><button type="button" data-m="archivo">Subir un video</button><button type="button" data-m="yt">Enlace de YouTube</button></div>' +
      '<div id="xVar">' + UI.selector("xF", { tipo: "video", actual: tieneVideoArchivo ? e.video_url : "",
        ayuda: "Hasta 2 minutos. La app lo hace más ligero antes de subirlo (sin sonido). Deja la app abierta mientras se sube." }) + "</div>" +
      '<div id="xVyt"><input class="entrada" id="xV" value="' + esc(tieneYt ? e.video_url : "") + '" placeholder="Pega aquí el enlace, ej. https://youtu.be/…">' +
      '<p class="ayuda">En YouTube: botón Compartir › Copiar enlace.</p></div></div>' +
      '<div class="campo"><label>3. Instrucciones <span class="opc">opcional</span></label><textarea class="entrada" id="xT" placeholder="Ej. Baja lento, la rodilla alineada con el pie.">' + esc(e.instrucciones || "") + "</textarea></div>" +
      '<button class="btn" id="xG">' + ico("check") + (e.id ? "Guardar cambios" : "Guardar ejercicio") + "</button>" +
      (e.id ? '<button class="btn peligro" id="xB">' + ico("basura") + "Eliminar ejercicio</button>" : "") + "</div>", function (h, cerrar) {
      var selFoto = UI.enlazarSelector(h, "xI"), selVideo = UI.enlazarSelector(h, "xF");
      var modoV = tieneYt ? "yt" : "archivo";
      function pintarModo() {
        UI.$$("#xVM button", h).forEach(function (b) { b.classList.toggle("on", b.dataset.m === modoV); });
        h.querySelector("#xVyt").hidden = modoV !== "yt"; h.querySelector("#xVar").hidden = modoV !== "archivo";
      }
      UI.$$("#xVM button", h).forEach(function (b) { b.onclick = function () { modoV = b.dataset.m; pintarModo(); }; });
      pintarModo();
      h.querySelector("#xG").onclick = async function () {
        var btn = this;
        var d = { nombre: h.querySelector("#xN").value.trim(), musculo: h.querySelector("#xM").value.trim(), equipo: h.querySelector("#xE").value.trim(),
          instrucciones: h.querySelector("#xT").value.trim() };
        if (!d.nombre) { h.querySelector("#xN").focus(); return UI.aviso("Escribe el nombre del ejercicio", true); }
        var fv = selVideo.archivo();
        if (modoV === "yt") {
          d.video_url = h.querySelector("#xV").value.trim();
          if (d.video_url && !UI.youtube(d.video_url)) return UI.aviso("Ese enlace no es de YouTube. Cópialo con Compartir › Copiar enlace.", true);
        } else if (!fv) {
          d.video_url = selVideo.quitado() ? "" : (tieneVideoArchivo ? e.video_url : "");
        } else {
          if (DB.modo === "demo") return UI.aviso("En el modo demo no se pueden subir videos", true);
          if (fv.size > 400 * 1024 * 1024) return UI.aviso("El video pesa " + Math.round(fv.size / 1048576) + " MB. Recórtalo o grábalo más corto.", true);
        }
        if (selFoto.quitado() && !selFoto.archivo()) d.imagen_url = null;
        btn.disabled = true;
        var giro = '<span class="girar" style="width:18px;height:18px;border-width:2px;border-color:rgba(255,255,255,.3);border-top-color:#fff"></span>';
        try {
          if (modoV === "archivo" && fv) {
            btn.innerHTML = giro + "Preparando video…";
            var subir = fv;
            try {
              subir = await UI.comprimirVideo(fv, function (pct) { btn.innerHTML = giro + "Preparando video… " + pct + "%"; });
              if (subir.size > fv.size) subir = fv;
            } catch (ev) {
              if (/2 minutos/.test(ev.message)) throw ev;
              subir = fv;
            }
            if (subir.size > 50 * 1024 * 1024) throw new Error("El video sigue pesando " + Math.round(subir.size / 1048576) + " MB y el máximo es 50 MB. Recórtalo o grábalo más corto.");
            btn.innerHTML = giro + "Subiendo video…";
            var ext = subir === fv ? ((fv.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "") || "mp4") : (/webm/.test(subir.type) ? "webm" : "mp4");
            var rutaV = eid() + "/" + DB.uuid() + "." + ext;
            await DB.subir("videos", rutaV, subir);
            d.video_url = DB.urlPublica("videos", rutaV);
          }
          var f = selFoto.archivo();
          if (f) {
            btn.innerHTML = giro + "Subiendo foto…";
            var ruta = eid() + "/ej-" + DB.uuid() + ".jpg";
            await DB.subir("logos", ruta, await UI.comprimir(f, 800));
            d.imagen_url = DB.urlPublica("logos", ruta);
          }
          if (e.id) await DB.upd("ejercicios", e.id, d); else await DB.ins("ejercicios", Object.assign({ entrenador_id: eid() }, d));
          cerrar(); UI.aviso("Ejercicio guardado ✓"); A().recargar();
        } catch (er) { UI.error(er); btn.disabled = false; btn.innerHTML = ico("check") + (e.id ? "Guardar cambios" : "Guardar ejercicio"); }
      };
      var b = h.querySelector("#xB");
      if (b) b.onclick = async function () {
        if (!(await UI.confirmar("¿Eliminar “" + e.nombre + "”?", "Las rutinas que ya lo usan lo conservan."))) return;
        try { await DB.del("ejercicios", e.id); cerrar(); A().recargar(); } catch (er) { UI.error(er); }
      };
    });
  }

  /* ───────── Ajustes ───────── */
  var COLORES = ["#3B7BFF", "#1E40AF", "#0EA5E9", "#6366F1", "#7C3AED", "#14B8A6", "#22C55E", "#FF7A59", "#DB2777", "#64748B"];
  V.ajustes = async function (seccion) {
    UI.tabbar(TABS, "ajustes");
    var e = A().ent, miembro = esMiembro();
    // El miembro del equipo cambia lo mismo que el dueño (marca, logo, color, datos de pago, correos,
    // apoyo y secciones), salvo la gestión del equipo. Necesita supabase/ajustes-equipo.sql (columna
    // «secciones» + permiso en la base); sin él, el miembro no ve estas partes, como antes.
    var puedeEditar = !miembro || "secciones" in e;
    // «Tu nombre» es el de quien entra: para el miembro, su propia fila (A().yo), no la del dueño
    var filaNombre = miembro ? A().yo : e;
    var interruptorCorreos = "correos_auto" in e ? // la columna solo existe si ya se corrió supabase/equipo.sql
      '<div class="tarjeta sin-relleno"><div class="lista"><label class="item"><span class="txt"><div class="t1">Correos automáticos</div><div class="t2" style="white-space:normal">Recordatorio al alumno 5 días antes y aviso diario de vencidos. Apágalo si prefieres mandarlos tú por WhatsApp.</div></span>' +
      '<input type="checkbox" class="switch" id="correosAuto"' + (e.correos_auto !== false ? " checked" : "") + ' aria-label="Correos automáticos"></label></div></div>' : "";
    // Apoyo psicológico: solo si ya se corrió supabase/ayuda.sql (la columna existe)
    var interruptorAyuda = "ayuda_activa" in e ?
      '<div class="tarjeta sin-relleno"><div class="lista"><label class="item"><span class="txt"><div class="t1">Apoyo psicológico</div><div class="t2" style="white-space:normal">Tus alumnos ven un botón para pedir ayuda. Te llega la solicitud aquí en Inicio.</div></span>' +
      '<input type="checkbox" class="switch" id="ayudaActiva"' + (e.ayuda_activa ? " checked" : "") + ' aria-label="Apoyo psicológico"></label></div></div>' : "";
    // Secciones visibles: solo si ya se corrió supabase/ajustes-equipo.sql (la columna existe)
    function interruptorSec(k, t1, t2) {
      return '<label class="item"><span class="txt"><div class="t1">' + t1 + '</div><div class="t2" style="white-space:normal">' + t2 + "</div></span>" +
        '<input type="checkbox" class="switch" data-seccion="' + k + '"' + (sec(k) ? " checked" : "") + ' aria-label="' + t1 + '"></label>';
    }
    var interruptoresSec = "secciones" in e ? '<div class="tarjeta sin-relleno"><div class="lista">' +
      interruptorSec("rutinas", "Rutinas y entrenos", "Rutinas, ejercicios y el registro de entrenos de tus alumnos.") +
      interruptorSec("nutricion", "Nutrición", "Planes de comida, recetario y registro de comidas.") + "</div></div>" +
      '<p class="ayuda" style="margin:8px 4px 0">Al apagar una sección desaparece para ti, tu equipo y tus alumnos. No se borra nada: al encenderla, todo sigue ahí.</p>' : "";
    var grupoAlumnos = interruptorAyuda || interruptoresSec ? '<div class="lbl grupo">Alumnos</div>' + interruptorAyuda + interruptoresSec : "";
    app().innerHTML = A().bandaDemo() + '<section class="hero compacto"><div class="cab-pag">' + avatarEnt() + '<div class="cab-txt"><small>' + esc(e.marca || "Pulso") + "</small><h1>Ajustes</h1></div></div></section><div class=\"contenido\">" +
      (!puedeEditar ? "" :
      '<div class="lbl grupo">' + (miembro ? "Marca del equipo" : "Tu marca") + '</div><div class="tarjeta form">' +
      "<p>" + (miembro ? "Los alumnos del equipo ven este logo, nombre de marca y color en su app." : "Tus alumnos ven tu logo, tu nombre de marca y tu color en su app.") + "</p>" +
      '<div style="display:flex;align-items:center;gap:14px"><div class="avatar grande" id="logoPrev">' + (e.logo_url ? '<img src="' + esc(e.logo_url) + '" alt="">' : esc(UI.iniciales(e.marca))) +
      '</div><label class="btn vidrio chico" style="cursor:pointer">' + ico("camara") + 'Cambiar logo<input type="file" accept="image/*" id="logo" class="oculto-vista"></label></div>' +
      '<div class="campo"><label>Nombre de tu marca</label><input class="entrada" id="marca" value="' + esc(e.marca || "") + '" placeholder="Ej. Team Fuerza"></div>' +
      (filaNombre ? '<div class="campo"><label>Tu nombre</label><input class="entrada" id="nombre" value="' + esc(filaNombre.nombre || "") + '"></div>' : "") +
      '<div class="campo"><label>Color</label><div class="colores" id="colores">' + COLORES.map(function (c) {
        return '<button style="background:' + c + '" data-c="' + c + '" class="' + (c.toLowerCase() === String(e.color).toLowerCase() ? "on" : "") + '" aria-label="Color ' + c + '"></button>'; }).join("") +
      '<input type="color" id="colorLibre" value="' + esc(e.color || "#3B7BFF") + '" style="width:40px;height:40px;border:0;background:none;padding:0;cursor:pointer" aria-label="Otro color"></div></div>' +
      '<button class="btn" id="guardarMarca">Guardar</button></div>' +
      '<div id="grupoCobros" hidden><div class="lbl grupo">Cobros</div><div class="tarjeta form">' +
      '<p>Tus alumnos ven estos datos en el aviso de su mensualidad y en su perfil. Escríbelos una sola vez.</p>' +
      '<div class="campo"><label>Datos para pagar</label><textarea class="entrada" id="datosPago" rows="3" placeholder="Ej. Transferencia a BBVA, cuenta 0123 4567 8901 a nombre de Juan Pérez, o efectivo en el gimnasio.">' + esc(e.datos_pago || "") + "</textarea></div>" +
      '<button class="btn" id="guardarPago">Guardar</button><a class="link-btn" href="#/cobros" style="text-align:center">Ver cobros de mis alumnos</a></div>' + interruptorCorreos + "</div>" + grupoAlumnos) +
      '<div id="grupoEquipo" hidden></div>' +
      '<div class="lbl grupo">Mis datos</div><div class="tarjeta sin-relleno"><div class="lista"><div class="item" id="descargarDatos"><span class="ico">' + ico("compartir") + '</span><span class="txt"><div class="t1">Descargar mis datos</div><div class="t2" style="white-space:normal">Alumnos, pagos y entrenos en archivos que abren en Excel</div></span><span class="chev">' + ico("der") + "</span></div></div></div>" +
      '<div class="lbl grupo">App</div><div class="tarjeta sin-relleno"><div class="lista"><div class="item" id="instalarApp"><span class="ico">' + ico("compartir") + '</span><span class="txt"><div class="t1">Instalar en tu celular</div><div class="t2">Tus alumnos hacen lo mismo con su enlace</div></span><span class="chev">' + ico("der") + "</span></div>" +
      (sec("nutricion") ? '<a class="item" href="#/dietas/recetario"><span class="ico"><span style="font-size:18px">📖</span></span><span class="txt"><div class="t1">Recetario</div><div class="t2">57 recetas para tus planes</div></span><span class="chev">' + ico("der") + "</span></a>" : "") + "</div></div>" +
      '<div class="lbl grupo">Cuenta</div>' +
      '<div class="tarjeta sin-relleno" id="adminLink" hidden><div class="lista"><a class="item" href="#/admin"><span class="ico">' + ico("grafica") +
      '</span><span class="txt"><div class="t1">Panel de administrador</div><div class="t2">Quién usa Pulso y qué hace</div></span><span class="chev">' + ico("der") + "</span></a></div></div>" +
      '<div class="tarjeta sin-relleno"><div class="lista"><div class="item" id="salir"><span class="ico">' + ico("salir") + '</span><span class="txt"><div class="t1">' + (A().esAdmin ? "Salir de la cuenta" : "Cerrar sesión") + '</div><div class="t2">' +
      (A().esAdmin ? "Regresas al panel de administrador" : esc(A().correo())) + "</div></span></div></div></div></div>";
    UI.$("#instalarApp").onclick = function () {
      UI.hoja("Instalar en tu celular", '<div class="lista" style="margin:0 -18px"><div class="item"><span class="ico">' + ico("compartir") + '</span><span class="txt"><div class="t1">iPhone</div><div class="t2" style="white-space:normal">En Safari, toca Compartir y luego «Agregar a pantalla de inicio».</div></span></div>' +
        '<div class="item"><span class="ico">' + ico("puntos") + '</span><span class="txt"><div class="t1">Android</div><div class="t2" style="white-space:normal">En Chrome, abre el menú ⋮ y toca «Instalar app».</div></span></div></div>');
    };
    // El admin (dentro de una cuenta o viendo la app como entrenador) regresa a su panel; no cierra su propia sesión
    UI.$("#salir").onclick = function () { if (A().esAdmin) A().verComoEntrenador(false); else A().salir(); };
    // Dentro de la cuenta de un profe, el admin la ve igual que él: sin el enlace al panel
    if (DB.modo === "supabase" && !A().suplanta) DB.rpc("es_admin", {}).then(function (si) { var l = UI.$("#adminLink"); if (si === true && l) l.hidden = false; }).catch(function () {});
    UI.$("#descargarDatos").onclick = hojaDescargar;
    pintarEquipo();
    if (!puedeEditar) return;
    var color = e.color;
    UI.$$("#colores [data-c]").forEach(function (b) { b.onclick = function () { color = b.dataset.c; UI.aplicarMarca(color); UI.$$("#colores [data-c]").forEach(function (x) { x.classList.toggle("on", x === b); }); }; });
    UI.$("#colorLibre").oninput = function () { color = this.value; UI.aplicarMarca(color); UI.$$("#colores [data-c]").forEach(function (x) { x.classList.remove("on"); }); };
    UI.$("#logo").onchange = async function () {
      var f = this.files[0]; if (!f) return;
      try {
        var ruta = eid() + "/logo-" + Date.now() + ".jpg";
        await DB.subir("logos", ruta, await UI.comprimir(f, 512));
        var url = DB.urlPublica("logos", ruta);
        A().ent = await DB.upd("entrenadores", eid(), { logo_url: url });
        UI.$("#logoPrev").innerHTML = '<img src="' + esc(url) + '" alt="">'; UI.aviso("Logo actualizado ✓");
      } catch (er) { UI.error(er); }
    };
    UI.$("#guardarMarca").onclick = async function () {
      try {
        var nom = UI.$("#nombre"), cambiosM = { marca: UI.$("#marca").value.trim() || "Pulso", color: color };
        if (nom && !miembro) cambiosM.nombre = nom.value.trim();
        A().ent = await DB.upd("entrenadores", eid(), cambiosM);
        // El miembro guarda su nombre en su propia fila
        if (nom && miembro && filaNombre && nom.value.trim() !== (filaNombre.nombre || "")) A().yo = await DB.upd("entrenadores", filaNombre.id, { nombre: nom.value.trim() });
        UI.aviso("Guardado ✓");
      } catch (er) { UI.error(er); }
    };
    DB.cobrosListos().then(function (si) {
      var g = UI.$("#grupoCobros"); if (!si || !g) return;
      g.hidden = false;
      // Llegó desde Cobros («Agrega tus datos para pagar»): directo al campo
      if (seccion === "cobros") { g.scrollIntoView({ block: "center" }); var t = UI.$("#datosPago"); if (t) t.focus({ preventScroll: true }); }
    });
    UI.$("#guardarPago").onclick = async function () {
      this.disabled = true;
      try {
        A().ent = await DB.upd("entrenadores", eid(), { datos_pago: UI.$("#datosPago").value.trim() || null }); UI.aviso("Datos para pagar guardados ✓");
        if (seccion === "cobros") A().ir("cobros");
      }
      catch (er) { UI.error(er); }
      this.disabled = false;
    };
    var swA = UI.$("#ayudaActiva");
    if (swA) swA.onchange = async function () {
      var si = swA.checked; swA.disabled = true;
      try {
        A().ent = await DB.upd("entrenadores", eid(), { ayuda_activa: si });
        UI.aviso(si ? "Apoyo psicológico encendido ✓" : "Apoyo psicológico apagado. Tus alumnos ya no ven el botón.");
      } catch (er) { swA.checked = !si; UI.error(er); }
      swA.disabled = false;
    };
    var sw = UI.$("#correosAuto");
    if (sw) sw.onchange = async function () {
      var si = sw.checked; sw.disabled = true;
      try {
        A().ent = await DB.upd("entrenadores", eid(), { correos_auto: si });
        UI.aviso(si ? "Correos automáticos encendidos ✓" : "Correos automáticos apagados. Pulso ya no mandará correos de cobro.");
      } catch (er) { sw.checked = !si; UI.error(er); }
      sw.disabled = false;
    };
    // Secciones: se guarda el objeto completo; una llave en false oculta esa sección (los datos no se tocan)
    UI.$$("[data-seccion]").forEach(function (s) {
      s.onchange = async function () {
        var k = s.dataset.seccion, si = s.checked, rut = k === "rutinas";
        var nuevas = Object.assign({}, A().ent.secciones || {}); if (si) delete nuevas[k]; else nuevas[k] = false;
        s.disabled = true;
        try {
          A().ent = await DB.upd("entrenadores", eid(), { secciones: nuevas });
          UI.tabbar(TABS, "ajustes"); // la pestaña aparece o desaparece al momento
          var rec = UI.$('a[href="#/dietas/recetario"]'); if (k === "nutricion" && rec) rec.hidden = !si;
          UI.aviso(si ? (rut ? "Rutinas y entrenos encendidos ✓" : "Nutrición encendida ✓") :
            (rut ? "Rutinas y entrenos ocultos. No se borró nada: al encenderlos, todo sigue ahí." : "Nutrición oculta. No se borró nada: al encenderla, todo sigue ahí."));
        } catch (er) { s.checked = !si; UI.error(er); }
        s.disabled = false;
      };
    });
  };

  /* ───────── Descargar mis datos (archivos CSV que abren en Excel) ─────────
     Con BOM UTF-8 para que Excel lea bien los acentos; comas como separador y comillas solo donde hacen falta. */
  function celdaCSV(v) {
    if (v === null || v === undefined) return "";
    var s = String(v);
    // Un texto que empieza con = + - @ Excel lo toma como fórmula: se le pone ' delante (los teléfonos y números se quedan igual)
    if (typeof v === "string" && /^[=@]|^[+\-](?![\d\s().]*$)/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function descargarCSV(nombre, filas) {
    var csv = String.fromCharCode(0xFEFF) + filas.map(function (f) { return f.map(celdaCSV).join(","); }).join("\r\n") + "\r\n";
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
  }
  V.__csv = { celda: celdaCSV }; // para revisar en la consola
  // Todas las filas, de 1000 en 1000 (Supabase entrega como máximo 1000 por consulta)
  async function todas(tabla, filtro, orden) {
    var out = [], pag = 1000;
    for (var i = 0; ; i += pag) {
      var p = await DB.sel(tabla, filtro, Object.assign({ limite: pag, saltar: i }, orden || {}));
      out = out.concat(p); if (p.length < pag) return out;
    }
  }
  function fechaCSV(v) { return v ? String(v).slice(0, 10) : ""; }
  function montoCSV(v) { var n = Number(v); return v === null || v === undefined || v === "" || !isFinite(n) ? "" : n; }
  async function hojaDescargar() {
    var cobrosOk = await DB.cobrosListos();
    UI.hoja("Descargar mis datos", '<p class="ayuda" style="margin:-8px 0 12px">Cada archivo se guarda en tu celular o computadora y abre en Excel o Google Sheets.</p>' +
      '<div class="tarjeta sin-relleno"><div class="lista">' +
      '<button class="item fila-btn" data-d="alumnos"><span class="ico">' + ico("clientes") + '</span><span class="txt"><div class="t1">Alumnos</div><div class="t2" style="white-space:normal">Nombre, teléfono, correo, objetivo' + (cobrosOk ? ", mensualidad y estado de pago" : "") + "</div></span>" + '<span class="chev">' + ico("der") + "</span></button>" +
      (cobrosOk ? '<button class="item fila-btn" data-d="pagos"><span class="ico">' + ico("calendario") + '</span><span class="txt"><div class="t1">Pagos</div><div class="t2" style="white-space:normal">Alumno, mes que paga, fecha de pago y monto</div></span><span class="chev">' + ico("der") + "</span></button>" : "") +
      '<button class="item fila-btn" data-d="entrenos"><span class="ico">' + ico("pesa") + '</span><span class="txt"><div class="t1">Entrenos</div><div class="t2" style="white-space:normal">Alumno, fecha, rutina, calificación y comentario</div></span><span class="chev">' + ico("der") + "</span></button>" +
      "</div></div>", function (h) {
      UI.$$("[data-d]", h).forEach(function (b) {
        b.onclick = async function () {
          if (b.disabled) return; b.disabled = true;
          try { var n = await descargar(b.dataset.d, cobrosOk); UI.aviso(n === 1 ? "Archivo descargado · 1 fila ✓" : "Archivo descargado · " + n + " filas ✓"); }
          catch (er) { UI.error(er); }
          b.disabled = false;
        };
      });
    });
  }
  async function descargar(tipo, cobrosOk) {
    var hoy = DB.hoyISO(), id = eid();
    var cls = await todas("clientes", { entrenador_id: id }, { orden: "nombre" });
    var nombreDe = {}; cls.forEach(function (c) { nombreDe[c.id] = c.nombre; });
    var filas;
    if (tipo === "alumnos") {
      filas = [["Nombre", "Teléfono", "Correo", "Objetivo", "Activo"].concat(cobrosOk ? ["Inicio de cobro", "Monto", "Próximo pago", "Estado"] : [])].concat(cls.map(function (c) {
        var f = [c.nombre || "", c.telefono || "", c.email || "", c.objetivo || "", c.activo === false ? "no" : "sí"];
        if (cobrosOk) { var e = K.estadoCobro(c, hoy); f.push(fechaCSV(c.cobro_inicio), montoCSV(K.montoDe(c)), fechaCSV(e.proximo), K.NOMBRE[e.estado] || ""); }
        return f;
      }));
    } else if (tipo === "pagos") {
      var ps = await todas("pagos", { entrenador_id: id }, { orden: "periodo", desc: true });
      filas = [["Alumno", "Mes que paga", "Fecha de pago", "Monto"]].concat(ps.map(function (p) {
        return [nombreDe[p.cliente_id] || "", fechaCSV(p.periodo), fechaCSV(p.pagado_el), montoCSV(p.monto)];
      }));
    } else {
      var ss = await todas("sesiones", { entrenador_id: id, terminada: true }, { orden: "fecha", desc: true });
      filas = [["Alumno", "Fecha", "Rutina", "Calificación", "Comentario"]].concat(ss.map(function (s) {
        return [nombreDe[s.cliente_id] || "", fechaCSV(s.fecha), s.rutina_nombre || "", s.calificacion == null ? "" : s.calificacion, s.comentario || ""];
      }));
    }
    descargarCSV(tipo + "-" + hoy + ".csv", filas);
    return filas.length - 1;
  }

  /* ───────── Solicitudes de ayuda (apoyo psicológico) ─────────
     Las ven el profe y los miembros de su equipo. Si aún no se corrió supabase/ayuda.sql, no aparece nada. */
  async function cargarAyuda() {
    try {
      if (!(await DB.ayudaLista())) return [];
      return await DB.sel("solicitudes_ayuda", { entrenador_id: eid() }, { orden: "creado", desc: true, limite: 300 });
    } catch (e) { return []; }
  }
  function telWa(t) { t = String(t || "").replace(/\D/g, ""); return t.length === 10 ? "52" + t : t; }
  function tarjetaAyuda(todas, porIdCli) {
    var pend = todas.filter(function (s) { return !s.atendida && porIdCli[s.cliente_id]; });
    if (!pend.length) return "";
    return '<div class="tarjeta aviso-card apoyo-prof" id="ayudaIni"><h3>Solicitudes de ayuda (' + pend.length + ")</h3>" + pend.map(function (s) {
      var c = porIdCli[s.cliente_id];
      // La solicitud anterior más reciente del mismo alumno (la lista viene de la más nueva a la más vieja)
      var antes = todas.find(function (x) { return x.cliente_id === s.cliente_id && x.id !== s.id && x.creado < s.creado; });
      return '<div class="apoyo-sol"><div class="apoyo-cab">' + UI.avatarCli(c) + '<span class="txt"><div class="t1">' + esc(c.nombre) + '</div><div class="t2">Pidió ayuda el ' + esc(UI.diaMes(s.creado)) + "</div></span></div>" +
        (s.mensaje ? '<p class="apoyo-msg">' + esc(s.mensaje) + "</p>" : '<p class="apoyo-msg gris">Sin mensaje</p>') +
        (antes ? '<p class="apoyo-nota">Ya había pedido ayuda el ' + esc(UI.diaMes(antes.creado)) + "</p>" : "") +
        '<div class="fila-btns"><a class="btn chico" target="_blank" rel="noopener" data-ayuda-wa="' + s.id + '">' + ico("whatsapp") + 'WhatsApp</a><button class="btn chico vidrio" data-ayuda-ok="' + s.id + '">Marcar como atendida</button></div></div>';
    }).join("") + "</div>";
  }
  function enlazarAyuda(todas, porIdCli) {
    UI.$$("[data-ayuda-wa]").forEach(function (a) {
      var s = todas.find(function (x) { return x.id === a.dataset.ayudaWa; }), c = porIdCli[s.cliente_id];
      var msg = "Hola " + String(c.nombre || "").split(" ")[0] + ", vi tu solicitud de apoyo. ¿Cuándo te queda bien que platiquemos para agendar tu sesión?";
      a.href = "https://wa.me/" + telWa(c.telefono) + "?text=" + encodeURIComponent(msg);
    });
    UI.$$("[data-ayuda-ok]").forEach(function (b) {
      b.onclick = async function () {
        b.disabled = true;
        try {
          await DB.upd("solicitudes_ayuda", b.dataset.ayudaOk, { atendida: true, atendida_el: new Date().toISOString() });
          UI.aviso("Marcada como atendida ✓"); A().recargarEnSitio();
        } catch (er) { UI.error(er); b.disabled = false; }
      };
    });
  }

  /* ───────── Equipo: varios profes con los mismos alumnos ───────── */
  function esMiembro() { return !!(A().equipo && A().equipo.rol === "miembro"); }
  // Sección «Equipo» de Ajustes. Solo aparece si ya se corrió supabase/equipo.sql (APP.equipoListo)
  // El admin dentro de la cuenta la ve igual (con supabase/equipo-admin.sql), pero sus botones solo avisan.
  async function pintarEquipo() {
    var g = UI.$("#grupoEquipo"), adm = !!A().suplanta;
    if (!g || (!adm && !A().equipoListo)) return;
    var eq;
    try {
      if (adm) eq = esMiembro() ? A().equipo : await DB.rpc("admin_mi_equipo", { p_ent: A().ent.id });
      else eq = await DB.rpc("mi_equipo", {});
    } catch (er) { return; }
    g = UI.$("#grupoEquipo"); if (!g || !eq) return;
    if (!adm) A().equipo = eq;
    function soloAdmin() { if (adm) { UI.aviso("Estás en esta cuenta como admin: esto lo hace el profe desde su cuenta.", true); return true; } return false; }
    if (eq.rol === "miembro") {
      g.innerHTML = '<div class="lbl grupo">Equipo</div><div class="tarjeta form"><p>Eres parte del equipo de <b>' + esc(eq.nombre || eq.marca || "otro profe") +
        "</b>. Ves y manejas sus alumnos, rutinas, dietas y cobros con tu propia cuenta.</p>" +
        '<button class="btn vidrio" id="eqSalir">' + ico("salir") + "Salir del equipo</button></div>";
      g.hidden = false;
      UI.$("#eqSalir").onclick = async function () {
        if (soloAdmin()) return;
        if (!(await UI.confirmar("¿Salir del equipo?", "Dejarás de ver los alumnos de " + (eq.nombre || eq.marca || "este equipo") + ". Para volver necesitas un enlace nuevo.", "Salir del equipo"))) return;
        try { await DB.rpc("salir_del_equipo", {}); await A().detectarRol(); A().ir(""); UI.aviso("Saliste del equipo. Ahora estás en tu cuenta."); } catch (er) { UI.error(er); }
      };
      return;
    }
    var ms = eq.miembros || [];
    g.innerHTML = '<div class="lbl grupo">Equipo</div><div class="tarjeta sin-relleno"><div class="lista">' +
      ms.map(function (m) {
        return '<div class="item"><span class="ico">' + ico("persona") + '</span><span class="txt"><div class="t1">' + esc(m.nombre || m.email || "Profe") + '</div><div class="t2">' + esc(m.email || "") +
          '</div></span><button class="link-btn" data-quitar="' + esc(m.user_id) + '" data-nombre="' + esc(m.nombre || m.email || "este profe") + '">Quitar</button></div>';
      }).join("") +
      '<div class="item" id="eqInvitar"><span class="ico">' + ico("whatsapp") + '</span><span class="txt"><div class="t1">Invitar a otro profe</div><div class="t2" style="white-space:normal">Verá y manejará tus mismos alumnos con su propia cuenta</div></span><span class="chev">' + ico("der") + "</span></div>" +
      '<div class="item" id="eqNuevo"><span class="ico">' + ico("recargar") + '</span><span class="txt"><div class="t1">Cambiar enlace de invitación</div><div class="t2" style="white-space:normal">El enlace anterior deja de servir</div></span></div>' +
      "</div></div>";
    g.hidden = false;
    UI.$("#eqInvitar").onclick = function () { hojaInvitarProfe(eq.codigo); };
    UI.$("#eqNuevo").onclick = async function () {
      if (soloAdmin()) return;
      if (!(await UI.confirmar("¿Cambiar el enlace?", "El enlace que ya mandaste dejará de servir. Los profes que ya están en tu equipo siguen igual.", "Cambiar enlace"))) return;
      try { eq.codigo = await DB.rpc("nuevo_codigo_equipo", {}); UI.aviso("Listo: el enlace anterior ya no sirve ✓"); } catch (er) { UI.error(er); }
    };
    UI.$$("[data-quitar]", g).forEach(function (b) {
      b.onclick = async function () {
        if (soloAdmin()) return;
        if (!(await UI.confirmar("¿Quitar a " + b.dataset.nombre + " del equipo?", "Dejará de ver tus alumnos. Sus cambios anteriores se quedan.", "Quitar"))) return;
        try { await DB.rpc("quitar_del_equipo", { p_user: b.dataset.quitar }); UI.aviso("Quitado del equipo ✓"); pintarEquipo(); } catch (er) { UI.error(er); }
      };
    });
  }
  function hojaInvitarProfe(codigo) {
    var url = A().enlaceEquipo(codigo), marca = A().ent.marca || "Pulso";
    var msg = "Hola, te invito a mi equipo" + (marca !== "Pulso" ? " de " + marca : "") + " en Pulso para que llevemos juntos a los alumnos. Entra aquí con tu cuenta de entrenador (o crea una): " + url;
    UI.hoja("Invitar a otro profe", '<p style="color:var(--suave);margin:0 0 14px;line-height:1.4">Con este enlace, el otro profe entra con su propia cuenta y ve tus mismos alumnos, rutinas, dietas y cobros. También puede cambiar los ajustes de la cuenta (marca, datos de pago, correos y secciones), pero no invitar ni quitar profes.</p>' +
      '<div class="tarjeta" style="word-break:break-all;font-size:14px;color:var(--suave)">' + esc(url) + '</div><div class="form" style="margin-top:14px">' +
      '<a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(msg) + '">' + ico("whatsapp") + "Mandar por WhatsApp</a>" +
      '<button class="btn vidrio" id="copiar">' + ico("copiar") + "Copiar enlace</button>" +
      (navigator.share ? '<button class="btn vidrio" id="compartir">' + ico("compartir") + "Compartir…</button>" : "") + "</div>", function (h) {
      h.querySelector("#copiar").onclick = function () { UI.copiar(url); };
      var s = h.querySelector("#compartir"); if (s) s.onclick = function () { navigator.share({ title: marca, text: msg }).catch(function () {}); };
    });
  }

  /* ───────── Panel de administrador (solo el dueño de la plataforma) ───────── */
  var TABS_ADMIN = [
    { id: "panel", ruta: "", ico: "grafica", txt: "Panel" },
    { id: "usuarios", ruta: "usuarios", ico: "clientes", txt: "Usuarios" },
    { id: "ajustes", ruta: "ajustes", ico: "ajustes", txt: "Ajustes" }
  ];
  function esModoAdmin() { return A().rol === "admin"; }
  function tabsAdmin(activa) { if (esModoAdmin()) UI.tabbar(TABS_ADMIN, activa === "ajustes" || activa === "usuarios" ? activa : "panel"); else UI.tabbar(TABS, "ajustes"); }
  var MESES_C = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  var DIA_C = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  function cuando(iso) {
    if (!iso) return "Nunca";
    var d = new Date(iso), min = Math.round((Date.now() - d.getTime()) / 60000);
    if (min < 1) return "Ahora";
    if (min < 60) return "Hace " + min + " min";
    if (min < 1440) return "Hace " + Math.round(min / 60) + " h";
    var dias = Math.round(min / 1440);
    if (dias < 7) return "Hace " + dias + (dias === 1 ? " día" : " días");
    return UI.fecha(iso);
  }
  function hora(iso) { var d = new Date(iso); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
  function fechaHora(iso) { if (!iso) return "Nunca"; var d = new Date(iso); return d.getDate() + " " + MESES_C[d.getMonth()] + " · " + hora(iso); }
  function claveDia(iso) { var d = new Date(iso); return d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate(); }
  function diaDe(iso) {
    var d = new Date(iso), hoy = new Date(), ayer = new Date(); ayer.setDate(hoy.getDate() - 1);
    if (d.toDateString() === hoy.toDateString()) return "Hoy";
    if (d.toDateString() === ayer.toDateString()) return "Ayer";
    return UI.DIAS_L[d.getDay()].replace(/^./, function (x) { return x.toUpperCase(); }) + " " + d.getDate() + " de " + MESES_C[d.getMonth()];
  }
  function mins(m) { m = Math.round(Number(m) || 0); if (m < 60) return m + " min"; return Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : ""); }
  var ICO_TIPO = { entreno: "check", alumno: "persona", rutina: "rutinas", registro: "mas", asignacion: "calendario", medida: "regla", acceso: "reloj" };
  var ES_ENT = { alumno: 1, rutina: 1, asignacion: 1 };

  function avatarAdm(e, clase) {
    return '<span class="' + (clase || "ico") + '" style="position:relative">' + (e.logo_url ? '<img src="' + esc(e.logo_url) + '" alt="">' : esc(UI.iniciales(e.nombre || e.marca))) + "</span>";
  }
  function puntoEnLinea(on) { return on ? '<span class="adm-punto" title="En línea"></span>' : ""; }

  /* Periodo del panel: 7, 30 o 90 días (se recuerda en este celular) */
  var PERIODOS = { "7": "7 días", "30": "30 días", "90": "3 meses" };
  function periodoAdm() { var p = "7"; try { p = localStorage.getItem("pulso_adm_periodo") || "7"; } catch (e) {} return PERIODOS[p] ? p : "7"; }
  function desdePeriodo() { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (Number(periodoAdm()) - 1)); return d; }
  function enPeriodo(a) { return new Date(a.cuando) >= desdePeriodo(); }
  function chipsPeriodo() {
    return '<div class="segmento" id="periodoAdm">' + Object.keys(PERIODOS).map(function (k) { return '<button data-p="' + k + '" class="' + (k === periodoAdm() ? "on" : "") + '">' + PERIODOS[k] + "</button>"; }).join("") + "</div>";
  }
  function enlazarPeriodo(volver) {
    UI.$$("#periodoAdm button").forEach(function (b) { b.onclick = function () { try { localStorage.setItem("pulso_adm_periodo", b.dataset.p); } catch (e) {} volver(); }; });
  }
  /* Minutos de uso por día (7 o 30 días) o por semana (3 meses): [{l, ent, alu}] */
  function usoSemana(accesos) {
    var p = Number(periodoAdm()), cub = [], hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    if (p <= 30) {
      for (var i = p - 1; i >= 0; i--) { var d = new Date(hoy); d.setDate(hoy.getDate() - i); var f = new Date(d); f.setDate(d.getDate() + 1);
        cub.push({ ini: d, fin: f, l: i === 0 ? "Hoy" : (p === 7 ? DIA_C[d.getDay()] : d.getDate() + " " + MESES_C[d.getMonth()]), ent: 0, alu: 0 }); }
    } else {
      for (var w = 12; w >= 0; w--) { var fw = new Date(hoy); fw.setDate(hoy.getDate() + 1 - 7 * w); var iw = new Date(fw); iw.setDate(fw.getDate() - 7);
        cub.push({ ini: iw, fin: fw, l: w === 0 ? "Esta sem." : iw.getDate() + " " + MESES_C[iw.getMonth()], ent: 0, alu: 0 }); }
    }
    accesos.forEach(function (a) {
      var t = new Date(a.cuando), c = cub.find(function (x) { return t >= x.ini && t < x.fin; });
      if (c) c[a.rol === "entrenador" ? "ent" : "alu"] += Number(a.min) || 0;
    });
    return cub;
  }
  function graficaUso(dias, soloUno) {
    var W = 340, H = 150, base = 120, top = 18, max = 1;
    dias.forEach(function (d) { max = Math.max(max, soloUno ? d.ent + d.alu : Math.max(d.ent, d.alu)); });
    var anchoDia = (W - 20) / dias.length, x0 = 10, svg = "", bw = Math.min(22, anchoDia * .62), salto = Math.ceil(dias.length / 7);
    dias.forEach(function (d, i) {
      var cx = x0 + i * anchoDia + anchoDia / 2;
      if (soloUno) {
        var hT = (d.ent + d.alu) / max * (base - top);
        svg += '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + (base - hT).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(hT, 1.5).toFixed(1) + '" rx="' + Math.min(5, bw / 3).toFixed(1) + '" fill="var(--brand-2)"/>';
        if (d.ent + d.alu && dias.length <= 13) svg += '<text x="' + cx.toFixed(1) + '" y="' + (base - hT - 5).toFixed(1) + '" text-anchor="middle" font-size="10" fill="var(--suave)">' + Math.round(d.ent + d.alu) + "</text>";
      } else {
        var hE = d.ent / max * (base - top), hA = d.alu / max * (base - top);
        svg += '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + (base - hE).toFixed(1) + '" width="' + (bw / 2).toFixed(1) + '" height="' + Math.max(hE, 1.5).toFixed(1) + '" rx="2" fill="var(--brand-2)"/>';
        svg += '<rect x="' + cx.toFixed(1) + '" y="' + (base - hA).toFixed(1) + '" width="' + (bw / 2).toFixed(1) + '" height="' + Math.max(hA, 1.5).toFixed(1) + '" rx="2" fill="var(--ok)"/>';
      }
      if (i % salto === 0 || i === dias.length - 1) svg += '<text x="' + cx.toFixed(1) + '" y="' + (base + 18) + '" text-anchor="middle" font-size="10.5" fill="var(--suave)"' + (i === dias.length - 1 ? ' font-weight="700"' : "") + ">" + d.l + "</text>";
    });
    svg += '<line x1="6" x2="' + (W - 6) + '" y1="' + base + '" y2="' + base + '" stroke="var(--linea)"/>';
    return '<svg class="grafica" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Minutos de uso por día">' + svg + "</svg>" +
      (soloUno ? '<p class="nota-demo" style="text-align:left;margin-top:4px">Minutos de uso por ' + (periodoAdm() === "90" ? "semana" : "día") + " (todos los usuarios)</p>" :
        '<div class="adm-leyenda"><span><i style="background:var(--brand-2)"></i>Entrenador</span><span><i style="background:var(--ok)"></i>Sus alumnos</span><span style="margin-left:auto">minutos por ' + (periodoAdm() === "90" ? "semana" : "día") + "</span></div>");
  }
  function filaMov(a) {
    return '<div class="item"><span class="ico">' + ico(ICO_TIPO[a.tipo] || "info") + '</span><span class="txt"><div class="t1">' + esc(a.quien || "") +
      (a.de ? ' <span class="adm-de">· ' + esc(a.de) + "</span>" : "") + '</div><div class="t2">' + esc(a.detalle || "") + '</div></span><span class="der">' + hora(a.cuando) +
      "<small>" + esc(cuando(a.cuando)) + "</small></span></div>";
  }
  function porDia(lista, render) {
    var html = "", dia = "";
    lista.forEach(function (a) {
      var d = diaDe(a.cuando);
      if (d !== dia) { dia = d; html += '<div class="adm-dia">' + esc(d) + "</div>"; }
      html += (render || filaMov)(a);
    });
    return html;
  }
  async function datosAdmin() {
    // En pruebas se puede poner un resumen a mano en window.__adminDemo; si no, el demo arma uno con sus datos
    if (DB.modo === "demo" && window.__adminDemo && window.__adminDemo.totales) return window.__adminDemo;
    return await DB.rpc("admin_resumen", {});
  }
  function sinAcceso() {
    app().innerHTML = A().bandaDemo() + '<section class="hero"><a class="atras" href="#/ajustes">' + ico("izq", ' width="22" height="22"') + 'Ajustes</a><h1 class="titulo-pag">Administración</h1></section>' +
      '<div class="contenido"><div class="tarjeta"><h3>Sin acceso</h3><p>Este panel es solo para el administrador de Pulso.</p></div></div>';
  }
  function cabAdmin(volver, txt) {
    if (esModoAdmin() && volver === "ajustes") {
      return '<div class="barra-sup" style="justify-content:space-between"><span class="atras" style="cursor:default">' + ico("pulso", ' width="22" height="22"') + "Pulso · Administración</span>" +
        '<button class="btn-redondo" id="recargar" aria-label="Actualizar datos" title="Actualizar datos">' + ico("recargar") + "</button></div>";
    }
    if (esModoAdmin() && volver === "admin") volver = "";
    return '<div class="barra-sup" style="justify-content:space-between"><a class="atras" href="#/' + volver + '">' + ico("izq", ' width="22" height="22"') + esc(txt) +
      '</a><button class="btn-redondo" id="recargar" aria-label="Actualizar datos" title="Actualizar datos">' + ico("recargar") + "</button></div>";
  }

  V.admin = async function (entId) {
    tabsAdmin("panel");
    app().innerHTML = UI.cargando();
    var d; try { d = await datosAdmin(); } catch (e) { d = null; }
    if (!d) return sinAcceso();
    if (entId) return adminEntrenador(d, entId);
    adminPrincipal(d);
  };
  function adminPrincipal(d) {
    var t = d.totales || {}, act = d.actividad || [], ents = d.entrenadores || [], alus = d.alumnos || [];
    var nomP = PERIODOS[periodoAdm()];
    var accP = act.filter(function (a) { return a.tipo === "acceso" && enPeriodo(a); });
    var minP = accP.reduce(function (s, a) { return s + (Number(a.min) || 0); }, 0);
    var personasP = {}; accP.forEach(function (a) { personasP[a.rol + "|" + a.quien] = 1; });
    var entrenosP = act.filter(function (a) { return a.tipo === "entreno" && enPeriodo(a); }).length;
    function usoEnt(e) { return accP.filter(function (a) { return a.ent === e.id && a.rol === "entrenador"; }); }
    var accesos = act.filter(function (a) { return a.tipo === "acceso"; });
    var hoyK = claveDia(new Date());
    var accHoy = accesos.filter(function (a) { return claveDia(a.cuando) === hoyK; });
    var minHoy = accHoy.reduce(function (s, a) { return s + (Number(a.min) || 0); }, 0);
    var entrenosHoy = act.filter(function (a) { return a.tipo === "entreno" && claveDia(a.cuando) === hoyK; }).length;
    var enLinea = ents.filter(function (e) { return e.en_linea; }).map(function (e) { return { n: e.nombre, h: avatarAdm(e, "avatar chico") }; })
      .concat(alus.filter(function (c) { return c.en_linea; }).map(function (c) { return { n: c.nombre, h: UI.avatarCli(c, "avatar chico") }; }));
    var minEnt = {}; ents.forEach(function (e) { minEnt[e.id] = usoEnt(e).reduce(function (s, a) { return s + (Number(a.min) || 0); }, 0); });
    var maxMin = Math.max.apply(null, [1].concat(ents.map(function (e) { return minEnt[e.id]; })));
    var verTodo = false, q = "";

    var DL = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"], MS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"], hoyD = new Date();
    var nEnLinea = t.en_linea || enLinea.length || 0;
    app().innerHTML = A().bandaDemo() + '<section class="hero compacto"><div class="cab-pag"><span class="marca-mini" style="color:var(--brand-2)">' + ico("pulso", ' width="22" height="22"') + '</span><div class="cab-txt"><small>' +
      DL[hoyD.getDay()] + " " + hoyD.getDate() + " " + MS[hoyD.getMonth()] + ' · Administración</small><h1>Panel de Pulso</h1></div><button class="btn-redondo" id="recargar" aria-label="Actualizar datos" title="Actualizar datos">' + ico("recargar") + "</button></div></section>" +
      '<div class="contenido"><div class="tarjeta en-linea-card"><div class="promo"><span class="pulso-vivo' + (nEnLinea ? " on" : "") + '"></span><div style="flex:1"><h3>' + nEnLinea + (nEnLinea === 1 ? " persona en línea" : " personas en línea") + "</h3><p>" +
      (enLinea.length ? esc(enLinea.slice(0, 3).map(function (p) { return p.n; }).join(", ")) + (enLinea.length > 3 ? " y " + (enLinea.length - 3) + " más" : "") : "Nadie conectado en este momento") + "</p></div></div>" +
      (enLinea.length ? '<div class="adm-enlinea" style="justify-content:flex-start;margin-top:12px">' + enLinea.slice(0, 8).map(function (p) { return '<span title="' + esc(p.n) + '">' + p.h + "</span>"; }).join("") + "</div>" : "") + "</div>" +
      chipsPeriodo() +
      '<div class="adm-kpis"><div class="dato"><div class="v">' + mins(minP) + '</div><div class="l">Tiempo de uso · ' + nomP + "<br>hoy: " + mins(minHoy) + "</div></div>" +
      '<div class="dato"><div class="v">' + accP.length + '</div><div class="l">Visitas · ' + nomP + "<br>hoy: " + accHoy.length + "</div></div>" +
      '<div class="dato"><div class="v">' + Object.keys(personasP).length + '</div><div class="l">Personas que la usaron · ' + nomP + "</div></div>" +
      '<div class="dato"><div class="v">' + entrenosP + '</div><div class="l">Entrenamientos · ' + nomP + "<br>hoy: " + entrenosHoy + "</div></div></div>" +
      (function () {
        var regP = act.filter(function (a) { return a.tipo === "registro" && enPeriodo(a); }).length;
        var conC = t.alumnos ? Math.round((t.alumnos_con_cuenta || 0) / t.alumnos * 100) : 0;
        var entAct = ents.filter(function (e) { return usoEnt(e).length; }).length;
        return '<div class="titulo-sec"><h2>Salud de la plataforma</h2></div><div class="tarjeta salud">' +
          '<div><b>' + regP + '</b><small>Cuentas nuevas · ' + nomP + "</small></div>" +
          '<div><b>' + entAct + " / " + ents.length + "</b><small>Entrenadores que la usaron · " + nomP + "</small></div>" +
          '<div><b>' + (t.alumnos_con_cuenta || 0) + " de " + (t.alumnos || 0) + "</b><small>Alumnos invitados que ya activaron su cuenta (" + conC + "%)</small></div>" +
          '<div><b>' + (t.sesiones || 0) + "</b><small>Entrenamientos en total</small></div>" +
          '<div><b>' + (t.rutinas || 0) + "</b><small>Rutinas creadas</small></div></div>";
      })() +
      '<div class="titulo-sec"><h2>Uso · ' + nomP + '</h2></div><div class="tarjeta">' + graficaUso(usoSemana(accesos), true) + "</div>" +
      '<div class="titulo-sec"><h2>Entrenadores</h2><span class="adm-de">' + (t.entrenadores || ents.length) + "</span></div>" +
      '<div class="tarjeta sin-relleno"><div class="lista">' + (ents.length ? ents.map(function (e) {
        var pct = Math.round(minEnt[e.id] / maxMin * 100);
        return '<a class="item" href="#/admin/' + e.id + '"><span style="position:relative;flex:none">' + avatarAdm(e) + puntoEnLinea(e.en_linea) + '</span><span class="txt"><div class="t1">' +
          esc(e.nombre || "(sin nombre)") + ' <span class="adm-de">· ' + esc(e.marca || "") + '</span></div><div class="t2">' + e.alumnos + " alumnos · " + e.rutinas + " rutinas · " +
          act.filter(function (a) { return a.tipo === "entreno" && a.ent === e.id && enPeriodo(a); }).length + ' entrenos</div><div class="adm-barra"><i style="width:' + pct + '%"></i></div></span><span class="der">' + mins(minEnt[e.id]) +
          "<small>" + (e.en_linea ? '<b style="color:var(--ok)">En línea</b>' : esc(cuando(e.ultimo_acceso))) + "</small></span>" + '<span class="chev">' + ico("der") + "</span></a>";
      }).join("") : '<div class="vacio">Aún no hay entrenadores.</div>') + "</div></div>" +
      '<p class="nota-demo" style="text-align:left;margin:-6px 4px 0">La barra y el tiempo son su uso de la app en ' + (periodoAdm() === "90" ? "los últimos 3 meses" : "los últimos " + nomP) + ". Cambia el periodo arriba.</p>" +
      '<div class="titulo-sec"><h2>Movimientos</h2><button id="verTodo">Ver todos</button></div>' +
      '<label class="buscador" id="busq" hidden style="background:var(--card);height:44px">' + ico("buscar", ' width="18" height="18"') + '<input id="qAdmin" placeholder="Buscar por nombre o marca"></label>' +
      '<div class="tarjeta sin-relleno"><div class="lista" id="listaMov"></div></div>' +
      '<div class="titulo-sec"><h2>Alumnos</h2><span class="adm-de">' + (t.alumnos_con_cuenta || 0) + " de " + (t.alumnos || 0) + " con cuenta</span></div>" +
      '<div class="tarjeta sin-relleno"><div class="lista">' + alus.slice(0, 30).map(filaAlumno).join("") + (alus.length ? "" : '<div class="vacio">Aún no hay alumnos.</div>') + "</div></div></div>";
    function dibujarMov() {
      var n = UI.normal(q);
      var l = act.filter(function (a) { return !n || UI.normal((a.quien || "") + " " + (a.de || "") + " " + (a.detalle || "")).indexOf(n) >= 0; });
      UI.$("#listaMov").innerHTML = (l.length ? porDia(l.slice(0, verTodo ? 300 : 12)) : '<div class="vacio">Sin movimientos.</div>');
    }
    enlazarPeriodo(function () { adminPrincipal(d); });
    UI.$("#verTodo").onclick = function () { verTodo = !verTodo; this.textContent = verTodo ? "Ver menos" : "Ver todos"; UI.$("#busq").hidden = !verTodo; dibujarMov(); };
    UI.$("#qAdmin").oninput = function () { q = this.value; dibujarMov(); };
    UI.$("#recargar").onclick = function () { window.__admRefrescar = true; A().recargar(); };
    dibujarMov();
    UI.cargarFotos(app());
    if (window.__admRefrescar) { window.__admRefrescar = false; UI.aviso("Datos actualizados ✓"); }
  }
  function adminAjustes() {
    tabsAdmin("ajustes");
    app().innerHTML = A().bandaDemo() + '<section class="hero compacto"><div class="cab-pag"><span class="marca-mini" style="color:var(--brand-2)">' + ico("ajustes", ' width="22" height="22"') + '</span><div class="cab-txt"><small>Administración</small><h1>Ajustes</h1></div></div></section><div class="contenido">' +
      '<div class="tarjeta"><div class="promo"><span class="avatar grande">' + ico("ajustes", ' width="34" height="34"') + '</span><div><h3>Cuenta de administrador</h3><p>' +
      esc((A().usuario && A().usuario.email) || "") + '</p></div></div><p style="margin-top:14px">Ves el uso de todos los entrenadores y alumnos. Tu propio uso no se registra ni cuenta en las estadísticas.</p></div>' +
      '<a class="tarjeta" href="#/usuarios" style="display:block"><div class="promo"><span class="rut-ico">' + ico("ajustes") + '</span><div style="flex:1"><h3>Mantenimiento de cuentas</h3><p>Entra a la cuenta de cualquier entrenador o alumno para revisar o corregir sus rutinas, dietas y datos.</p></div><span class="chev">' + ico("der") + "</span></div></a>" +
      '<div class="tarjeta"><h3>Ver la app como entrenador</h3><p>Navega la app igual que un entrenador para revisar cómo está acomodada. Lo que hagas ahí no cuenta en las estadísticas.</p>' +
      '<button class="btn" id="verComo" style="margin-top:14px">' + ico("persona") + "Entrar como entrenador</button></div>" +
      '<div class="tarjeta sin-relleno"><div class="lista"><div class="item" id="salir"><span class="ico">' + ico("salir") + '</span><span class="txt"><div class="t1">Cerrar sesión</div></span></div></div></div></div>';
    UI.$("#salir").onclick = function () { A().salir(); };
    UI.$("#verComo").onclick = function () { A().verComoEntrenador(true); };
  }
  var VIS_ADMIN = (window.VISTAS = window.VISTAS || {}).admin = {};
  VIS_ADMIN[""] = function () { return V.admin(); };
  VIS_ADMIN.admin = function (id) { return V.admin(id); };
  VIS_ADMIN.ajustes = adminAjustes;
  VIS_ADMIN.usuarios = adminUsuarios;
  /* Usuarios: todas las cuentas con su correo, rol, alta y último acceso */
  async function adminUsuarios() {
    tabsAdmin("usuarios");
    app().innerHTML = UI.cargando();
    var d; try { d = await datosAdmin(); } catch (e) { d = null; }
    if (!d) return sinAcceso();
    var ents = d.entrenadores || [], alus = d.alumnos || [];
    var todos = ents.map(function (e) { return { id: "e" + e.id, rol: "entrenador", nombre: e.nombre || "(sin nombre)", email: e.email, marca: e.marca, alta: e.alta, ultimo: e.ultimo_acceso, en_linea: e.en_linea, cuenta: true, ent: e.id,
      extra: (e.alumnos || 0) + " alumnos · " + (e.rutinas || 0) + " rutinas", min7: e.min_7d, av: e.logo_url ? avatarAdm(e) : UI.avatarCli({ nombre: e.nombre }) }; })
      .concat(alus.map(function (c) { return { id: "c" + c.id, rol: "alumno", nombre: c.nombre, email: c.email, marca: c.marca || c.entrenador, alta: c.alta, ultimo: c.ultimo_acceso, en_linea: c.en_linea, cuenta: c.tiene_cuenta, ent: c.ent,
        extra: (c.sesiones || 0) + " entrenos · entrena con " + (c.entrenador || c.marca || "—"), min7: c.min_7d, activo: c.activo, av: UI.avatarCli(c) }; }));
    var h7 = Date.now() - 7 * 864e5;
    var nuevos = todos.filter(function (u) { return u.alta && new Date(u.alta).getTime() >= h7; }).length;
    var F = [{ id: "todos", t: "Todos" }, { id: "entrenador", t: "Entrenadores" }, { id: "alumno", t: "Alumnos" }, { id: "sincuenta", t: "Sin cuenta" }, { id: "linea", t: "En línea" }];
    function pasa(u, f) { return f === "todos" || (f === "sincuenta" ? !u.cuenta : f === "linea" ? u.en_linea : u.rol === f); }
    var filtro = "todos", orden = "alta", q = "";
    app().innerHTML = A().bandaDemo() + '<section class="hero compacto"><div class="cab-pag"><span class="marca-mini" style="color:var(--sec-2)">' + ico("clientes", ' width="22" height="22"') + '</span><div class="cab-txt"><small>' +
      todos.length + ' cuentas · Administración</small><h1>Usuarios</h1></div><button class="btn-redondo" id="exportar" aria-label="Descargar lista" title="Descargar lista (CSV)">' + ico("compartir") + "</button></div></section>" +
      '<div class="contenido"><div class="kpi4"><div><b>' + ents.length + "</b><small>Entrenadores</small></div><div><b>" + alus.filter(function (c) { return c.tiene_cuenta; }).length + "</b><small>Alumnos con cuenta</small></div><div><b>" +
      alus.filter(function (c) { return !c.tiene_cuenta; }).length + "</b><small>Sin cuenta</small></div><div><b>" + nuevos + "</b><small>Nuevos (7 días)</small></div></div>" +
      '<div class="titulo-sec"><h2>🏆 Los que más usan Pulso</h2></div><div class="segmento" id="pU"><button data-d="7" class="on">7 días</button><button data-d="30">30 días</button><button data-d="90">3 meses</button></div>' +
      '<div class="tarjeta sin-relleno"><div class="lista" id="rankU"></div></div>' +
      '<div class="titulo-sec"><h2>Todas las cuentas</h2></div>' +
      '<label class="buscador buscador-c">' + ico("buscar", ' width="19" height="19"') + '<input id="qU" placeholder="Buscar por nombre, correo o marca" autocomplete="off"></label>' +
      '<div class="chips scroll" id="fU">' + F.map(function (f) { var n = todos.filter(function (u) { return pasa(u, f.id); }).length; return '<button class="chip' + (f.id === "todos" ? " on" : "") + '" data-f="' + f.id + '">' + f.t + ' <span class="cuenta">' + n + "</span></button>"; }).join("") + "</div>" +
      '<div class="orden-fila"><span>Ordenar por</span><select class="entrada" id="oU"><option value="alta">Más recientes</option><option value="ultimo">Último acceso</option><option value="nombre">Nombre (A–Z)</option><option value="email">Correo (A–Z)</option><option value="uso">Más uso (7 días)</option></select></div>' +
      '<div class="tarjeta sin-relleno"><div class="lista" id="lU"></div></div>' +
      '<p class="nota-demo" style="text-align:left;margin:0 4px">Las contraseñas no se pueden ver: Supabase las guarda cifradas para proteger a tus usuarios. Si alguien la olvidó, ábrelo y mándale el enlace para cambiarla.</p></div>';
    function lista() {
      var n = UI.normal(q);
      var l = todos.filter(function (u) { return pasa(u, filtro) && (!n || UI.normal(u.nombre + " " + (u.email || "") + " " + (u.marca || "")).indexOf(n) >= 0); });
      l.sort(function (a, b) {
        if (orden === "nombre") return a.nombre.localeCompare(b.nombre);
        if (orden === "email") return (a.email || "~").localeCompare(b.email || "~");
        if (orden === "uso") return (b.min7 || 0) - (a.min7 || 0);
        var k = orden === "ultimo" ? "ultimo" : "alta"; return String(b[k] || "").localeCompare(String(a[k] || ""));
      });
      UI.$("#lU").innerHTML = l.length ? l.map(function (u) {
        return '<button class="item fila-btn" data-u="' + u.id + '"><span style="position:relative;flex:none">' + u.av + puntoEnLinea(u.en_linea) + '</span><span class="txt"><div class="t1">' + esc(u.nombre) +
          '</div><div class="t2">' + (u.email ? esc(u.email) : '<span style="color:var(--ambar)">Sin cuenta todavía</span>') + '</div><div class="cli-tags"><span class="tag ' + (u.rol === "entrenador" ? "t-entreno" : "t-bien") + '">' + (u.rol === "entrenador" ? "Entrenador" : "Alumno") + "</span>" +
          (u.marca ? '<span class="tag">' + esc(u.marca) + "</span>" : "") + '</div></span><span class="der"><small>' + (u.en_linea ? '<b style="color:var(--ok)">En línea</b>' : esc(u.ultimo ? cuando(u.ultimo) : "Nunca")) + "</small></span></button>";
      }).join("") : '<div class="vacio">Nadie coincide.</div>';
      UI.cargarFotos(UI.$("#lU"));
      UI.$$("[data-u]", UI.$("#lU")).forEach(function (b) { b.onclick = function () { hojaUsuario(todos.find(function (u) { return u.id === b.dataset.u; })); }; });
    }
    UI.$("#qU").oninput = function () { q = this.value; lista(); };
    UI.$("#oU").onchange = function () { orden = this.value; lista(); };
    UI.$$("#fU .chip").forEach(function (b) { b.onclick = function () { filtro = b.dataset.f; UI.$$("#fU .chip").forEach(function (x) { x.classList.toggle("on", x === b); }); lista(); }; });
    UI.$("#exportar").onclick = function () {
      var filas = [["Nombre", "Correo", "Rol", "Marca / entrenador", "Alta", "Último acceso", "Tiene cuenta"]].concat(todos.map(function (u) {
        return [u.nombre, u.email || "", u.rol, u.marca || "", u.alta ? String(u.alta).slice(0, 10) : "", u.ultimo ? String(u.ultimo).slice(0, 16).replace("T", " ") : "", u.cuenta ? "sí" : "no"];
      }));
      descargarCSV("pulso-usuarios-" + DB.hoyISO() + ".csv", filas);
      UI.aviso("Lista descargada ✓");
    };
    lista();
    // Ranking: tiempo dentro de la app por persona (entrenadores y alumnos), del que más al que menos
    var acc = (d.actividad || []).filter(function (a) { return a.tipo === "acceso"; });
    function ranking(dias) {
      var desde = Date.now() - dias * 864e5, m = {};
      acc.forEach(function (a) {
        if (new Date(a.cuando).getTime() < desde) return;
        var k = (a.rol || "") + "|" + (a.quien || "");
        if (!m[k]) m[k] = { rol: a.rol, quien: a.quien, de: a.de, min: 0, vis: 0, ult: a.cuando };
        m[k].min += Number(a.min) || 0; m[k].vis++; if (a.cuando > m[k].ult) m[k].ult = a.cuando;
      });
      var l = Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.min - a.min; });
      var max = l.length ? l[0].min : 1, MED = ["🥇", "🥈", "🥉"];
      UI.$("#rankU").innerHTML = l.length ? l.slice(0, 10).map(function (x, i) {
        var u = todos.find(function (t) { return t.rol === x.rol && t.nombre === x.quien; });
        return '<button class="item fila-btn rank-fila"' + (u ? ' data-ru="' + u.id + '"' : "") + '><span class="rank-pos">' + (MED[i] || i + 1) + '</span><span style="position:relative;flex:none">' + (u ? u.av : UI.avatarCli({ nombre: x.quien })) +
          '</span><span class="txt"><div class="t1">' + esc(x.quien || "—") + '</div><div class="cli-tags"><span class="tag ' + (x.rol === "entrenador" ? "t-entreno" : "t-bien") + '">' + (x.rol === "entrenador" ? "Entrenador" : "Alumno") + "</span>" +
          '<span class="tag">' + x.vis + (x.vis === 1 ? " visita" : " visitas") + '</span></div><div class="barrita ancha" style="margin-top:8px;height:6px"><i style="width:' + Math.max(4, Math.round(x.min / max * 100)) + '%"></i></div></span>' +
          '<span class="der"><b class="rank-min">' + mins(x.min) + "</b></span></button>";
      }).join("") : '<div class="vacio">Nadie ha usado la app en este periodo.</div>';
      UI.cargarFotos(UI.$("#rankU"));
      UI.$$("[data-ru]", UI.$("#rankU")).forEach(function (b) { b.onclick = function () { hojaUsuario(todos.find(function (u) { return u.id === b.dataset.ru; })); }; });
    }
    UI.$$("#pU button").forEach(function (b) { b.onclick = function () { UI.$$("#pU button").forEach(function (x) { x.classList.toggle("on", x === b); }); ranking(Number(b.dataset.d)); }; });
    ranking(7);
  }
  function hojaUsuario(u) {
    function fila(t, v) { return '<div class="item"><span class="txt"><div class="t2">' + t + '</div><div class="t1" style="white-space:normal;word-break:break-word">' + v + "</div></span></div>"; }
    UI.hoja(u.nombre, '<div class="cli-tags" style="margin:-6px 0 12px"><span class="tag ' + (u.rol === "entrenador" ? "t-entreno" : "t-bien") + '">' + (u.rol === "entrenador" ? "Entrenador" : "Alumno") + "</span>" +
      (u.en_linea ? '<span class="tag t-comida">En línea ahora</span>' : "") + (u.activo === false ? '<span class="tag">Pausado</span>' : "") + "</div>" +
      '<div class="tarjeta sin-relleno"><div class="lista">' + fila("Correo", u.email ? esc(u.email) : "Sin cuenta todavía") + fila(u.rol === "entrenador" ? "Marca" : "Entrenador", esc(u.marca || "—")) +
      fila("Alta", u.alta ? esc(fechaHora(u.alta)) : "—") + fila("Último acceso", u.ultimo ? esc(fechaHora(u.ultimo)) : "Nunca") + fila("Uso últimos 7 días", mins(u.min7 || 0)) + fila("Actividad", esc(u.extra)) +
      fila("Contraseña", '<span style="color:var(--suave)">Cifrada · nadie puede verla</span>') + "</div></div>" +
      '<div class="form" style="margin-top:14px">' +
      (u.email ? '<button class="btn" id="uReset">' + ico("enlace") + "Mandar enlace para cambiar contraseña</button>" +
        '<div class="fila-btns"><button class="btn vidrio" id="uCopiar">' + ico("copiar") + 'Copiar correo</button><a class="btn vidrio" href="mailto:' + esc(u.email) + '">' + ico("enlace") + "Escribirle</a></div>" : "") +
      '<button class="btn azul" id="uEntrar">' + ico("persona") + "Entrar a su cuenta</button>" +
      '<a class="btn vidrio" href="#/admin/' + esc(u.ent) + '">' + ico("grafica") + (u.rol === "entrenador" ? "Ver su actividad" : "Ver actividad de su entrenador") + "</a></div>", function (h, cerrar) {
      h.querySelector("#uEntrar").onclick = function () { cerrar(); A().entrarComo(u.rol === "entrenador" ? "ent" : "cli", u.id.slice(1), u.nombre, u.email); };
      UI.$$("a", h).forEach(function (a) { a.addEventListener("click", cerrar); });
      var rs = h.querySelector("#uReset");
      if (rs) rs.onclick = async function () {
        if (!(await UI.confirmar("¿Mandar el enlace a " + u.email + "?", "Le llega un correo para que elija una contraseña nueva. La actual sigue funcionando hasta que la cambie.", "Mandar enlace"))) return;
        try { await DB.recuperar(u.email); UI.aviso("Enlace enviado a " + u.email + " ✓"); } catch (e) { UI.error(e); }
      };
      var cp = h.querySelector("#uCopiar");
      if (cp) cp.onclick = function () { try { navigator.clipboard.writeText(u.email); UI.aviso("Correo copiado ✓"); } catch (e) { UI.aviso(u.email); } };
    });
  }


  function filaAlumno(c) {
    return '<a class="item" href="#/admin/' + c.ent + '"><span style="position:relative;flex:none">' + UI.avatarCli(c) + puntoEnLinea(c.en_linea) + '</span><span class="txt"><div class="t1">' +
      esc(c.nombre) + ' <span class="adm-de">· ' + esc(c.marca || c.entrenador || "") + '</span></div><div class="t2">' +
      (c.tiene_cuenta ? c.sesiones + " entrenos · " + mins(c.min_7d) + " de uso (7 días)" : "Aún no crea su cuenta") + '</div></span><span class="der"><small>' +
      (c.en_linea ? '<b style="color:var(--ok)">En línea</b>' : c.tiene_cuenta ? esc(cuando(c.ultimo_acceso)) : "—") + "</small></span></a>";
  }

  /* Detalle de un entrenador: sus visitas (hora de entrada y salida) y lo que hizo en cada una */
  function adminEntrenador(d, entId) {
    var e = (d.entrenadores || []).find(function (x) { return x.id === entId; });
    if (!e) return A().ir(esModoAdmin() ? "" : "admin");
    var movs = (d.actividad || []).filter(function (a) { return a.ent === entId; });
    var alumnos = (d.alumnos || []).filter(function (c) { return c.ent === entId; });
    var accesos = movs.filter(function (a) { return a.tipo === "acceso"; });
    var filtro = "ent", nomP = PERIODOS[periodoAdm()];
    var accEntP = accesos.filter(function (a) { return a.rol === "entrenador" && enPeriodo(a); });
    var minEntP = accEntP.reduce(function (s, a) { return s + (Number(a.min) || 0); }, 0);
    var entrenosP = movs.filter(function (a) { return a.tipo === "entreno" && enPeriodo(a); }).length;
    app().innerHTML = A().bandaDemo() + '<section class="hero" style="padding-bottom:12px">' + cabAdmin("admin", "Administración") +
      '<div class="saldo" style="margin-top:14px"><span style="position:relative;display:inline-block">' + avatarAdm(e, "avatar grande") + "</span>" +
      '<div class="cifra" style="font-size:28px;letter-spacing:-.5px;margin-top:10px">' + esc(e.nombre || "(sin nombre)") + '</div><div class="sub" style="flex-wrap:wrap;justify-content:center">' +
      esc(e.marca || "") + " · " + esc(e.email || "") + "</div>" +
      '<div class="centro" style="margin-top:10px">' + (e.en_linea ? '<span class="etiqueta">● En línea ahora</span>' : '<span class="etiqueta gris">Último acceso: ' + esc(fechaHora(e.ultimo_acceso)) + "</span>") + "</div>" +
      "</div></section><div class=\"contenido\">" + chipsPeriodo() +
      '<div class="adm-kpis"><div class="dato"><div class="v">' + mins(minEntP) + '</div><div class="l">Uso · ' + nomP + " · " + accEntP.length + " visitas<br>hoy: " + mins(e.min_hoy) + "</div></div>" +
      '<div class="dato"><div class="v">' + (accEntP.length ? mins(Math.round(minEntP / accEntP.length)) : "–") + '</div><div class="l">Duración promedio de visita</div></div>' +
      '<div class="dato"><div class="v">' + e.alumnos + '</div><div class="l">Alumnos · ' + e.alumnos_con_cuenta + ' con cuenta</div></div>' +
      '<div class="dato"><div class="v">' + entrenosP + '</div><div class="l">Entrenos de sus alumnos · ' + nomP + "</div></div></div>" +
      '<div class="titulo-sec"><h2>Uso · ' + nomP + '</h2></div><div class="tarjeta">' + graficaUso(usoSemana(accesos)) + "</div>" +
      '<div class="titulo-sec"><h2>Actividad</h2></div>' +
      '<div class="segmento" id="filtros"><button data-f="ent">El entrenador</button><button data-f="alum">Sus alumnos</button><button data-f="todo">Todo</button></div>' +
      '<div class="tarjeta sin-relleno"><div class="lista" id="listaMov"></div></div>' +
      '<div class="titulo-sec"><h2>Sus alumnos</h2><span class="adm-de">' + alumnos.length + "</span></div>" +
      '<div class="tarjeta sin-relleno"><div class="lista">' + (alumnos.length ? alumnos.map(filaAlumno).join("") : '<div class="vacio">Todavía no tiene alumnos.</div>') + "</div></div></div>";

    // Una "visita" del entrenador agrupa lo que hizo entre su hora de entrada y de salida
    function bloqueVisita(v, acciones) {
      return '<div class="adm-visita"><div class="adm-visita-cab"><span class="ico">' + ico("reloj") + '</span><span class="txt"><div class="t1">' + hora(v.cuando) + " – " +
        (v.en_linea ? "ahora" : hora(v.fin || v.cuando)) + '</div><div class="t2">' + (v.en_linea ? "En línea ahora · " : "") + mins(v.min) + " en la app" +
        (acciones.length ? " · " + acciones.length + (acciones.length === 1 ? " acción" : " acciones") : " · solo consultó") + "</div></span></div>" +
        acciones.map(function (a) { return '<div class="adm-accion"><span>' + hora(a.cuando) + "</span>" + ico(ICO_TIPO[a.tipo] || "info") + "<em>" + esc(a.detalle || "") + "</em></div>"; }).join("") + "</div>";
    }
    function dibujar() {
      UI.$$("#filtros button").forEach(function (b) { b.classList.toggle("on", b.dataset.f === filtro); });
      var html = "";
      if (filtro === "ent") {
        var visitas = accesos.filter(function (a) { return a.rol === "entrenador"; });
        var acciones = movs.filter(function (a) { return ES_ENT[a.tipo] || (a.tipo === "registro" && /entrenador/.test(a.detalle)); });
        var usadas = {};
        var items = visitas.map(function (v) {
          var ini = new Date(v.cuando).getTime() - 60000, fin = new Date(v.fin || v.cuando).getTime() + 120000;
          var dentro = acciones.filter(function (a, i) { var t = new Date(a.cuando).getTime(); if (t >= ini && t <= fin && !usadas[i]) { usadas[i] = 1; return true; } return false; })
            .sort(function (x, y) { return x.cuando < y.cuando ? -1 : 1; });
          return { cuando: v.cuando, html: bloqueVisita(v, dentro) };
        });
        acciones.forEach(function (a, i) { if (!usadas[i]) items.push({ cuando: a.cuando, html: filaMov(a) }); });
        items.sort(function (x, y) { return x.cuando < y.cuando ? 1 : -1; });
        html = items.length ? porDia(items, function (x) { return x.html; }) : '<div class="vacio">Sin actividad registrada todavía. Las visitas se miden desde que activaste el registro.</div>';
      } else {
        var l = movs.filter(function (a) {
          if (filtro === "alum") return a.tipo === "entreno" || a.tipo === "medida" || (a.tipo === "acceso" && a.rol === "alumno") || (a.tipo === "registro" && /alumno/.test(a.detalle));
          return true;
        });
        html = l.length ? porDia(l) : '<div class="vacio">Sin movimientos.</div>';
      }
      UI.$("#listaMov").innerHTML = html;
    }
    UI.$$("#filtros button").forEach(function (b) { b.onclick = function () { filtro = b.dataset.f; dibujar(); }; });
    enlazarPeriodo(function () { adminEntrenador(d, entId); });
    UI.$("#recargar").onclick = function () { window.__admRefrescar = true; A().recargar(); };
    dibujar();
    UI.cargarFotos(app());
    if (window.__admRefrescar) { window.__admRefrescar = false; UI.aviso("Datos actualizados ✓"); }
  }
})();
