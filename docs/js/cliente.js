/* Pulso · app del cliente */
(function () {
  "use strict";
  var UI = window.UI, DB = window.DB, esc = UI.esc, ico = UI.ico;
  var VIS = (window.VISTAS = window.VISTAS || { entrenador: {}, cliente: {} });
  var V = VIS.cliente;
  var TABS = [
    { id: "hoy", ruta: "", ico: "inicio", txt: "Hoy" },
    { id: "entrenos", ruta: "entrenos", ico: "pesa", txt: "Entrenar", sec: "rutinas" },
    { id: "comida", ruta: "comida", ico: "plato", txt: "Comida", sec: "nutricion" },
    { id: "progreso", ruta: "progreso", ico: "grafica", txt: "Progreso" },
    { id: "perfil", ruta: "perfil", ico: "persona", txt: "Perfil" }
  ];
  V.__TABS = TABS;
  function A() { return window.APP; }
  function app() { return UI.$("#app"); }
  function cli() { return A().cli; }
  function ent() { return A().ent || {}; }
  // ¿Su profe dejó encendida esta sección? ("rutinas" o "nutricion")
  function sec(n) { return A().seccion(n); }

  async function cargar() {
    var c = cli();
    var asig = (await DB.sel("asignaciones", { cliente_id: c.id })).filter(function (a) { return a.activa; });
    var ids = asig.map(function (a) { return a.rutina_id; });
    var rutinas = ids.length ? await DB.sel("rutinas", { id: ids }) : [];
    var ses = await DB.sel("sesiones", { cliente_id: c.id, terminada: true }, { orden: "fecha", desc: true, limite: 200 });
    var porId = {}; rutinas.forEach(function (r) { porId[r.id] = r; });
    asig = asig.filter(function (a) { return porId[a.rutina_id]; }).map(function (a) { a.rutina = porId[a.rutina_id]; return a; });
    return { asig: asig, ses: ses };
  }
  function contar(r) { return (r.bloques || []).reduce(function (t, b) { return t + b.items.length; }, 0); }
  function minutos(r) {
    var s = 0;
    (r.bloques || []).forEach(function (b) { b.items.forEach(function (it) { var n = Number(it.series) || 1; s += n * (40 + (Number(it.descanso) || 60)); }); });
    return s ? Math.max(10, Math.round(s / 60 / 5) * 5) : 0; // 0 = rutina sin ejercicios
  }
  // «4 ejercicios · ~35 min»; una rutina vacía dice «Sin ejercicios todavía»
  function resumenRutina(r) { var n = contar(r); return n ? n + (n === 1 ? " ejercicio" : " ejercicios") + " · ~" + minutos(r) + " min" : "Sin ejercicios todavía"; }
  // Semanas seguidas con al menos un entrenamiento
  function rachaSemanas(ses) {
    var sem = {}; ses.forEach(function (s) { var d = new Date(s.fecha + "T12:00:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); sem[DB.hoyISO(d)] = 1; });
    var cur = new Date(); cur.setDate(cur.getDate() - ((cur.getDay() + 6) % 7)); var racha = 0;
    if (!sem[DB.hoyISO(cur)]) cur.setDate(cur.getDate() - 7);
    while (sem[DB.hoyISO(cur)]) { racha++; cur.setDate(cur.getDate() - 7); }
    return racha;
  }
  // Entrenamiento empezado y sin guardar (se guarda en el celular mientras entrenas)
  function enCurso(a) {
    var est; try { est = JSON.parse(localStorage.getItem("pulso_en_curso_" + a.id)); } catch (e) { est = null; }
    if (!est || !est.v || est.rutina_id !== a.rutina.id || Date.now() - est.inicio > 36 * 3600000) return null;
    var hechas = 0; Object.keys(est.v).forEach(function (k) { (est.v[k] || []).forEach(function (s) { if (s && s.ok) hechas++; }); });
    if (!hechas) return null;
    var total = 0; (a.rutina.bloques || []).forEach(function (b) { (b.items || []).forEach(function (it) { total += Number(it.series) || 1; }); });
    return { hechas: hechas, total: total };
  }
  function deHoy(asig) {
    var dow = new Date().getDay();
    return asig.find(function (a) { return (a.dias || []).indexOf(dow) >= 0; }) || null;
  }
  function cabecera() {
    var e = ent();
    return '<div class="barra-sup"><a href="#/perfil" aria-label="Perfil" style="display:contents">' + UI.avatarCli(cli(), "avatar") + '</a>' +
      '<div class="buscador" style="justify-content:center;gap:10px">' + (e.logo_url ? '<img src="' + esc(e.logo_url) + '" alt="" style="width:24px;height:24px;border-radius:7px;object-fit:cover">' : ico("pulso", ' width="20" height="20"')) +
      '<span style="color:#fff;font-weight:600">' + esc(e.marca || "Pulso") + "</span></div>" +
      '<a class="btn-redondo" href="#/progreso" aria-label="Progreso">' + ico("grafica") + '</a><a class="btn-redondo" href="#/perfil" aria-label="Perfil">' + ico("puntos") + "</a></div>";
  }

  /* Cabecera compacta: saludo, fecha y logo del entrenador */
  var DIAS_L = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"], MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  function fechaLarga() { var d = new Date(); return DIAS_L[d.getDay()] + " " + d.getDate() + " " + MESES[d.getMonth()]; }
  function cabPag(titulo, sub, derecha) {
    var e = ent();
    return '<section class="hero compacto"><div class="cab-pag"><a href="#/perfil" aria-label="Perfil" style="display:contents">' + UI.avatarCli(cli(), "avatar") + "</a>" +
      '<div class="cab-txt"><small>' + esc(sub) + "</small><h1>" + esc(titulo) + "</h1></div>" + (derecha || ('<span class="marca-mini">' + (e.logo_url ? '<img src="' + esc(e.logo_url) + '" alt="">' : ico("pulso", ' width="18" height="18"')) + "</span>")) + "</div>";
  }

  /* ───────── Hoy ───────── */
  V[""] = async function () {
    UI.tabbar(TABS, "hoy");
    app().innerHTML = UI.cargando();
    var conRut = sec("rutinas"), conNut = sec("nutricion");
    var r = await Promise.all([conRut ? cargar() : { asig: [], ses: [] }, conNut && V.estadoAlimHoy ? V.estadoAlimHoy() : null]);
    var d = r[0], al = r[1];
    var hoy = deHoy(d.asig), hoyISO = DB.hoyISO();
    var hechaHoy = d.ses.some(function (s) { return s.fecha === hoyISO; });
    var lunes = new Date(); lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7));
    var diasHechos = {}; d.ses.forEach(function (s) { if (s.fecha >= DB.hoyISO(lunes)) diasHechos[s.fecha] = 1; });
    var semana = Object.keys(diasHechos).length;
    var diasProg = {}; d.asig.forEach(function (a) { (a.dias || []).forEach(function (x) { diasProg[x] = 1; }); });
    var meta = Math.max(1, Object.keys(diasProg).length || d.asig.length);
    var principal = hoy || (d.asig.find(function (a) { return !(a.dias || []).length; }) || null);
    var racha = rachaSemanas(d.ses);
    var html = A().bandaDemo() + cabPag("Hola, " + cli().nombre.split(" ")[0], fechaLarga(),
      racha ? '<a class="racha-chip" href="#/progreso" title="Semanas seguidas entrenando">🔥 <b>' + racha + "</b><small>" + (racha === 1 ? "semana" : "semanas") + "</small></a>" : null) + "</section><div class=\"contenido\">";
    var pend = null;
    d.asig.some(function (a) { var e = enCurso(a); if (e) { pend = { a: a, e: e }; return true; } return false; });
    if (pend) {
      html += '<a class="tarjeta reanudar" href="#/entrenar/' + pend.a.id + '"><span class="re-anillo" style="--p:' + Math.round(pend.e.hechas / pend.e.total * 100) + '">' + ico("play") + '</span><span class="txt"><b>Tienes un entreno sin terminar</b><small>' +
        esc(pend.a.rutina.nombre) + " · " + pend.e.hechas + " de " + pend.e.total + ' series</small></span><span class="re-btn">Seguir</span></a>';
    }

    // Entrenamiento de hoy (sin «Rutinas y entrenos», una tarjeta hacia su progreso)
    if (!conRut) {
      html += '<a class="tarjeta entreno-hoy" href="#/progreso/cuerpo" style="display:block"><div class="lbl">Bienvenido</div><h2>Tu progreso</h2><p>Registra tus medidas y fotos para ver cómo avanzas.</p></a>';
    } else if (principal) {
      html += '<div class="tarjeta entreno-hoy"><div class="lbl">' + (hoy ? "Entrenamiento de hoy" : "Tu rutina") + "</div><h2>" + esc(principal.rutina.nombre) + "</h2><p>" +
        (hechaHoy ? "✓ Ya entrenaste hoy. ¡Bien hecho!" : resumenRutina(principal.rutina)) + "</p>" +
        (function () {
          var its = []; (principal.rutina.bloques || []).forEach(function (b) { (b.items || []).forEach(function (it) { its.push(it); }); });
          if (!its.length) return "";
          return '<div class="ej-mini-tira">' + its.slice(0, 5).map(function (it) { return '<span title="' + esc(it.nombre) + '">' + UI.miniEj(it) + "</span>"; }).join("") + (its.length > 5 ? "<span class=\"mas\">+" + (its.length - 5) + "</span>" : "") + "</div>";
        })() +
        '<a class="btn' + (hechaHoy ? " vidrio" : "") + '" href="#/entrenar/' + principal.id + '">' + ico("play") + (pend && pend.a.id === principal.id ? "Continuar" : hechaHoy ? "Repetir" : "Empezar") + "</a></div>";
    } else if (d.asig.length) {
      html += '<div class="tarjeta entreno-hoy"><div class="lbl">Hoy</div><h2>Día de descanso 😌</h2><p>Recupera para volver con todo. Si quieres, puedes hacer otra rutina.</p><a class="btn vidrio" href="#/entrenos">Ver mis rutinas</a></div>';
    } else {
      html += '<div class="tarjeta entreno-hoy"><div class="lbl">Bienvenido</div><h2>Todo listo</h2><p>Tu entrenador aún no te asigna rutinas. En cuanto lo haga, aparecerán aquí.</p></div>';
    }

    // Mensualidad: desde 5 días antes y mientras siga vencida
    var ecH = window.COBROS.estadoCobro(cli(), hoyISO);
    if (ecH.estado === "por_vencer" || ecH.estado === "vencido" || ecH.estado === "por_confirmar") html += tarjetaCobro(ecH);

    // Tu día: lista de pendientes
    function tarea(ok, icono, t1, t2, href, cls) {
      return '<a class="item tarea ' + (cls || "") + (ok ? " ok" : "") + '" href="' + href + '"><span class="ico">' + (ok ? ico("check") : icono) + '</span><span class="txt"><div class="t1">' + t1 + '</div><div class="t2">' + t2 + '</div></span><span class="chev">' + ico("der") + "</span></a>";
    }
    var okEnt = hechaHoy || (!hoy && d.asig.length > 0);
    UI.badge("entrenos", hoy && !hechaHoy ? 1 : 0);
    // «¿Cómo te sientes?» es opcional: no suma al globito de Comida ni es un aro de «Tu día»
    UI.badge("comida", al && al.total ? Math.max(0, al.total - al.hechas) : 0);
    var aros = conRut ? [{ x: "var(--c-entreno)", t: "Entreno", v: okEnt ? 1 : 0, txt: hechaHoy ? "Hecho" : hoy ? "Pendiente" : "Descanso" }] : [];
    if (al && al.total) aros.push({ x: "var(--c-comida)", t: "Comidas", v: al.hechas / al.total, txt: al.hechas + "/" + al.total });
    var hayLista = aros.length || conNut; // (se registra en Comida: solo con «Nutrición» encendida)
    var svg = '<svg viewBox="0 0 120 120">' + aros.map(function (a, i) {
      var rr = 52 - i * 14, cc = 2 * Math.PI * rr;
      return '<circle cx="60" cy="60" r="' + rr + '" fill="none" stroke="' + a.x + '" stroke-opacity=".18" stroke-width="11"/>' +
        '<circle cx="60" cy="60" r="' + rr + '" fill="none" stroke="' + a.x + '" stroke-width="11" stroke-linecap="round" stroke-dasharray="' + cc.toFixed(1) + '" stroke-dashoffset="' + (cc * (1 - Math.min(1, a.v))).toFixed(1) + '"' + (a.v > 0 ? "" : ' opacity="0"') + "/>";
    }).join("") + "</svg>";
    if (hayLista) html += '<div class="titulo-sec"><h2>Tu día</h2></div><div class="tarjeta sin-relleno">' + (aros.length ? '<div class="anillos">' + svg + "<ul>" +
      aros.map(function (a) { return '<li style="--x:' + a.x + '"><i></i><span>' + a.t + "</span><b>" + a.txt + "</b></li>"; }).join("") + "</ul></div>" : "") + '<div class="lista">';
    if (conRut) html += tarea(okEnt, ico("pesa"), "Entrenamiento", hechaHoy ? "Hecho" : hoy ? esc(hoy.rutina.nombre) : "Hoy toca descanso", principal ? "#/entrenar/" + principal.id : "#/entrenos", "t-entreno");
    if (al && al.total) html += tarea(al.hechas >= al.total, '<span style="font-size:19px">🥗</span>', "Comidas · " + al.hechas + "/" + al.total,
      al.siguiente ? "Sigue: " + esc(al.siguiente.nombre) : "Todas registradas", "#/comida", "t-comida");
    if (conNut) html += tarea(al && al.sentir, '<span style="font-size:19px">🙂</span>', "¿Cómo te sientes?", al && al.sentir ? "Ya lo registraste" : "Opcional · toma 1 minuto", "#/comida", "t-bien opcional");
    if (hayLista) html += "</div></div>";

    // Tu semana
    var c = 2 * Math.PI * 25, pct = Math.min(1, semana / meta);
    if (conRut) html += '<div class="titulo-sec"><h2>Tu semana</h2><a href="#/entrenos">Ver plan</a></div><div class="tarjeta"><div class="promo"><div class="anillo"><svg viewBox="0 0 58 58"><circle cx="29" cy="29" r="25" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="4"/>' +
      '<circle cx="29" cy="29" r="25" fill="none" stroke="var(--brand-2)" stroke-width="4" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + (c * (1 - pct)).toFixed(1) + '"/></svg>' +
      semana + "/" + meta + '</div><div><h3>' + (semana >= meta ? "¡Semana completa! 🔥" : "Meta: " + meta + (meta === 1 ? " día" : " días") + " de entreno") + "</h3><p>" +
      (semana >= meta ? "Cumpliste todos tus días. Tu entrenador lo verá." : semana ? "Llevas " + semana + " de " + meta + ". ¡Sigue así!" : "Aún no entrenas esta semana. ¡Hoy puede ser el día!") + "</p></div></div>" + tiraSemana(d, lunes) + "</div>";

    var dowHoy = new Date().getDay();
    if (conRut && (dowHoy === 0 || dowHoy === 6) && semana > 0) {
      var volS = d.ses.filter(function (s) { return s.fecha >= DB.hoyISO(lunes); }).reduce(function (t, s) { return t + (s.series || []).reduce(function (u, x) { return u + (Number(x.peso) || 0) * (Number(x.reps) || 0); }, 0); }, 0);
      html += '<a class="tarjeta" href="#/progreso" style="display:block"><div class="promo"><span class="avatar" style="background:var(--brand)">' + ico("grafica") +
        '</span><div><h3>Tu semana en números 📊</h3><p>' + semana + (semana === 1 ? " entrenamiento" : " entrenamientos") + (volS ? " · " + Math.round(volS).toLocaleString("es-MX") + " kg levantados" : "") +
        ". Toca para ver tu resumen completo.</p></div></div></a>";
    }
    // Apoyo psicológico: solo si el profe lo encendió (la columna existe solo con supabase/ayuda.sql)
    // También se muestra al admin dentro de la cuenta del alumno (para revisar), pero desde ahí no se envía.
    var conAyuda = ent().ayuda_activa === true;
    // Discreto a propósito: una línea pequeña al final, para quien la necesite
    if (conAyuda) html += '<div class="apoyo-link"><button id="pedirAyuda" type="button">💬 ¿Días pesados? Platica con un psicólogo · 1.ª sesión gratis</button></div>';
    html += "</div>";
    app().innerHTML = html;
    UI.cargarFotos(app());
    enlazarCobro();
    if (conAyuda) UI.$("#pedirAyuda").onclick = hojaAyuda;
    var tb = UI.$(".tarea.t-bien");
    if (tb && !(al && al.sentir)) tb.addEventListener("click", function () { try { sessionStorage.setItem("pulso_abrir_sentir", "1"); } catch (e) {} });
  };

  /* ───────── Pedir ayuda (primera sesión con psicólogo gratis) ─────────
     El mensaje del alumno solo va a la base (lo ve su profe). Nunca se escribe en la consola. */
  function hojaAyuda() {
    var c = cli();
    UI.hoja("Platicar con un psicólogo", '<p class="apoyo-intro">A todos nos tocan días o semanas difíciles, y hablarlo ayuda. La primera sesión con un psicólogo es gratis y sin compromiso.</p>' +
      '<p class="apoyo-intro">Tu profe recibe tu solicitud y te escribe en privado para agendar. Solo ve tu nombre y lo que tú quieras escribir aquí.</p><div id="apoyoCuerpo"><div class="vacio" style="padding:12px">Cargando…</div></div>', function (h) {
      var cuerpo = h.querySelector("#apoyoCuerpo");
      function listo(txt) { cuerpo.innerHTML = '<p class="apoyo-listo">' + ico("check") + esc(txt) + '</p><button class="btn vidrio" data-cerrar>Cerrar</button>'; }
      DB.sel("solicitudes_ayuda", { cliente_id: c.id, atendida: false }, { orden: "creado", desc: true, limite: 1 }).catch(function () { return []; }).then(function (ps) {
        if (ps.length) return listo("Ya lo pediste el " + UI.diaMes(ps[0].creado) + ". Tu profe te escribe pronto para agendar.");
        cuerpo.innerHTML = '<div class="form"><div class="campo"><label for="apoyoMsg">Si quieres, cuéntanos algo (opcional, puedes dejarlo en blanco)</label>' +
          '<textarea class="entrada" id="apoyoMsg" rows="3" maxlength="1000"></textarea></div><button class="btn" id="apoyoEnviar">Quiero platicar</button></div>';
        var b = cuerpo.querySelector("#apoyoEnviar");
        b.onclick = async function () {
          // El admin ve la pantalla igual que el alumno, pero no envía solicitudes a su nombre
          if (A().suplanta) return UI.aviso("Estás en la cuenta del alumno como admin: la solicitud solo la puede enviar él.", true);
          b.disabled = true;
          try {
            var m = cuerpo.querySelector("#apoyoMsg").value.trim();
            await DB.ins("solicitudes_ayuda", { entrenador_id: c.entrenador_id, cliente_id: c.id, mensaje: m || null });
            listo("Listo, gracias por dar el paso. Tu profe te escribe pronto para agendar.");
          } catch (e) { UI.aviso("No se pudo enviar. Inténtalo de nuevo.", true); b.disabled = false; }
        };
      });
    });
  }

  /* ───────── Mensualidad del alumno (solo lectura; «Ya pagué» avisa al profe) ───────── */
  function frasePago(ec) {
    var K = window.COBROS, hoy = DB.hoyISO(), m = ec.monto ? " de " + K.textoMonto(ec.monto) : "";
    if (ec.dias < 0) return "Tu mensualidad" + m + " venció el " + K.fechaLarga(ec.proximo, hoy);
    if (ec.dias === 0) return "Tu mensualidad" + m + " vence hoy, " + K.fechaLarga(ec.proximo, hoy);
    if (ec.dias === 1) return "Tu mensualidad" + m + " vence mañana, " + K.fechaLarga(ec.proximo, hoy);
    return "Tu mensualidad" + m + " vence el " + K.fechaLarga(ec.proximo, hoy);
  }
  function tarjetaCobro(ec) {
    var dp = ent().datos_pago;
    return '<div class="tarjeta cob-alumno' + (ec.estado === "vencido" ? " vencida" : "") + '" id="cobroHoy"><div class="lbl">Mensualidad</div><p class="cob-frase">' + esc(frasePago(ec)) + ".</p>" +
      (dp ? '<p class="cob-datos">' + esc(dp) + "</p>" : "") +
      (ec.estado === "por_confirmar" ? '<p class="cob-espera">' + ico("check") + "Avisaste a tu profe · esperando confirmación</p>" :
        '<button class="btn chico vidrio" id="yaPague">Ya pagué, avisar a mi profe</button>') + "</div>";
  }
  function enlazarCobro() {
    var b = UI.$("#yaPague"); if (!b) return;
    b.onclick = async function () {
      // El aviso lo guarda la base con la cuenta que entra; el admin dentro de la cuenta no puede darlo
      if (A().suplanta) return UI.aviso("Estás en la cuenta del alumno como admin: este aviso solo lo puede dar él.", true);
      b.disabled = true;
      try {
        await DB.rpc("avisar_pago", {});
        A().cli.pago_avisado = new Date().toISOString();
        var t = UI.$("#cobroHoy"); if (t) t.outerHTML = tarjetaCobro(window.COBROS.estadoCobro(cli(), DB.hoyISO()));
        UI.aviso("Le avisamos a tu profe ✓");
      } catch (e) { UI.error(e); b.disabled = false; }
    };
  }
  function hojaMensualidad() {
    var K = window.COBROS, hoy = DB.hoyISO(), c = cli(), ec = K.estadoCobro(c, hoy), dp = ent().datos_pago;
    var nombreProfe = (ent().nombre || "tu profe").split(" ")[0];
    UI.hoja("Mi mensualidad", '<div class="datos dos"><div class="dato"><div class="v cob-v">' + esc(K.fechaCorta(ec.proximo, hoy)) + '</div><div class="l">Próximo pago</div></div>' +
      '<div class="dato"><div class="v cob-v">' + (ec.monto ? esc(K.textoMonto(ec.monto)) : "–") + '</div><div class="l">Al mes</div></div></div>' +
      '<p class="cob-frase" style="margin:12px 4px 0">' + esc(frasePago(ec)) + ".</p>" +
      (ec.estado === "por_confirmar" ? '<p class="cob-espera" style="margin:8px 4px 0">' + ico("check") + "Avisaste a tu profe · esperando confirmación</p>" : "") +
      '<div class="lbl grupo" style="margin-top:16px">Datos para pagar</div><div class="tarjeta"><p class="cob-datos" style="margin:0">' + (dp ? esc(dp) : "Tu profe todavía no agrega sus datos para pagar.") + "</p></div>" +
      '<div class="lbl grupo" style="margin-top:16px">Mis pagos</div><div class="tarjeta sin-relleno"><div class="lista" id="misPagos"><div class="vacio" style="padding:12px">Cargando…</div></div></div>' +
      '<p class="ayuda" style="margin-top:12px">' + esc(nombreProfe) + " registra tus pagos. Si ves algo que no cuadra, platícalo con " + esc(nombreProfe) + ".</p>", function (h) {
      DB.sel("pagos", { cliente_id: c.id }, { orden: "periodo", desc: true, limite: 12 }).catch(function () { return []; }).then(function (ps) {
        var l = h.querySelector("#misPagos"); if (!l) return;
        l.innerHTML = ps.length ? ps.map(function (p) {
          return '<div class="item"><span class="ico">' + ico("check") + '</span><span class="txt"><div class="t1">Mensualidad del ' + esc(K.fechaCorta(p.periodo, hoy)) + '</div><div class="t2">Pagada el ' + esc(K.fechaCorta(p.pagado_el, hoy)) + "</div></span>" +
            (Number(p.monto) > 0 ? '<span class="der">' + esc(K.textoMonto(p.monto)) + "</span>" : "") + "</div>";
        }).join("") : '<div class="vacio" style="padding:12px">Aún no hay pagos registrados.</div>';
      });
    });
  }

  /* ───────── Entrenar: plan de la semana, rutinas e historial ───────── */
  V.entrenos = async function () {
    UI.tabbar(TABS, "entrenos");
    app().innerHTML = UI.cargando();
    var d = await cargar(), hoyDow = new Date().getDay();
    var lunE = new Date(); lunE.setDate(lunE.getDate() - ((lunE.getDay() + 6) % 7));
    function hechoEl(dd) { var f = new Date(lunE); f.setDate(f.getDate() + (dd + 6) % 7); var iso = DB.hoyISO(f); return d.ses.some(function (s) { return s.fecha === iso; }); }
    var html = A().bandaDemo() + cabPag("Entrenar", d.ses.length + (d.ses.length === 1 ? " entrenamiento hecho" : " entrenamientos hechos")) + "</section><div class=\"contenido\">";
    html += '<div class="titulo-sec"><h2>Mi semana</h2></div><div class="tarjeta sin-relleno"><div class="lista">' + [1, 2, 3, 4, 5, 6, 0].map(function (dd) {
      var rs = d.asig.filter(function (a) { return (a.dias || []).indexOf(dd) >= 0; }), ok = hechoEl(dd);
      return '<div class="item dia-sem' + (ok ? " hecho" : "") + '"><span class="ico" style="' + (ok ? "" : dd === hoyDow ? "background:var(--sec);color:#fff" : "") + '">' + (ok ? ico("check", ' stroke-width="3"') : UI.DIAS[dd]) + '</span><span class="txt"><div class="t1">' +
        (rs.length ? esc(rs.map(function (a) { return a.rutina.nombre; }).join(" + ")) : '<span style="color:var(--suave)">' + (ok ? "Entreno extra" : "Descanso") + "</span>") +
        '</div><div class="t2">' + (dd === hoyDow ? "Hoy" : UI.DIAS_L[dd].charAt(0).toUpperCase() + UI.DIAS_L[dd].slice(1)) + (ok ? " · hecho ✓" : "") + "</div></span>" +
        (rs.length ? '<a class="btn chico' + (dd === hoyDow && !ok ? "" : " vidrio") + '" href="#/entrenar/' + rs[0].id + '">' + (dd === hoyDow ? (ok ? "Repetir" : "Empezar") : "Abrir") + "</a>" : "") + "</div>";
    }).join("") + "</div></div>";
    html += '<div class="titulo-sec"><h2>Mis rutinas</h2></div><div class="tarjeta sin-relleno"><div class="lista">' + (d.asig.length ? d.asig.map(function (a) {
      return '<a class="item" href="#/entrenar/' + a.id + '"><span class="ico cuadro">' + ico("rutinas") + '</span><span class="txt"><div class="t1">' + esc(a.rutina.nombre) +
        '</div><div class="t2">' + esc(UI.diasTxt(a.dias)) + " · " + resumenRutina(a.rutina) + '</div></span><span class="chev">' + ico("der") + "</span></a>";
    }).join("") : '<div class="vacio">' + ico("rutinas") + "Cuando tu entrenador te asigne rutinas, aparecerán aquí.</div>") + "</div></div>";
    html += '<div class="titulo-sec"><h2>Historial</h2></div><div class="tarjeta sin-relleno"><div class="lista">' +
      (d.ses.length ? d.ses.slice(0, 30).map(filaSesion).join("") : '<div class="vacio">Aquí verás tus entrenamientos terminados.</div>') + "</div></div></div>";
    app().innerHTML = html;
    UI.cargarFotos(app());
    enlazarSesiones(d.ses);
  };

  // Lunes a domingo: qué días toca entrenar y cuáles ya entrenó
  function tiraSemana(d, lunes) {
    var L = ["L", "M", "M", "J", "V", "S", "D"], hoyISO = DB.hoyISO(), html = '<div class="semana-tira">';
    for (var i = 0; i < 7; i++) {
      var f = new Date(lunes); f.setDate(f.getDate() + i); var iso = DB.hoyISO(f), dow = f.getDay();
      var hecho = d.ses.some(function (s) { return s.fecha === iso; });
      var toca = d.asig.some(function (a) { return (a.dias || []).indexOf(dow) >= 0; });
      html += '<div class="' + [hecho ? "hecho" : "", toca ? "toca" : "", iso === hoyISO ? "hoy" : "", toca && !hecho && iso < hoyISO ? "paso" : ""].join(" ") + '"><span>' + (hecho ? "✓" : f.getDate()) + "</span>" + L[i] + "</div>";
    }
    return html + "</div>";
  }
  function filaSesion(s) {
    var vol = (s.series || []).reduce(function (t, x) { return t + (Number(x.peso) || 0) * (Number(x.reps) || 0); }, 0);
    return '<div class="item" data-ses="' + s.id + '"><span class="ico">' + ico("check") + '</span><span class="txt"><div class="t1">' + esc(s.rutina_nombre || "Rutina") +
      '</div><div class="t2">' + esc(UI.fecha(s.fecha)) + " · " + (s.series || []).length + ' series</div></span><span class="der">' +
      (vol ? Math.round(vol).toLocaleString("es-MX") + " kg" : "") + (s.calificacion ? "<small>★ " + s.calificacion + "</small>" : "") + '</span><span class="chev">' + ico("der") + "</span></div>";
  }
  function enlazarSesiones(ses) {
    UI.$$("[data-ses]").forEach(function (el) { el.onclick = function () { VIS.entrenador.hojaSesion(ses.find(function (s) { return s.id === el.dataset.ses; })); }; });
  }
  function hojaSemana(asig) {
    var hoy = new Date().getDay();
    UI.hoja("Mi semana", '<div class="lista" style="margin:0 -18px">' + [1, 2, 3, 4, 5, 6, 0].map(function (d) {
      var rs = asig.filter(function (a) { return (a.dias || []).indexOf(d) >= 0; });
      return '<div class="item"><span class="ico" style="' + (d === hoy ? "background:var(--brand)" : "") + '">' + UI.DIAS[d] + '</span><span class="txt"><div class="t1">' +
        (rs.length ? esc(rs.map(function (a) { return a.rutina.nombre; }).join(" + ")) : '<span style="color:var(--suave)">Descanso</span>') +
        '</div><div class="t2">' + UI.DIAS_L[d] + (d === hoy ? " · hoy" : "") + "</div></span>" +
        (rs.length ? '<a class="btn chico vidrio" href="#/entrenar/' + rs[0].id + '">Abrir</a>' : "") + "</div>";
    }).join("") + "</div>", function (h, cerrar) { UI.$$("a", h).forEach(function (a) { a.addEventListener("click", cerrar); }); });
  }

  /* ───────── Entrenar ───────── */
  V.entrenar = async function (asigId) {
    UI.tabbar(null);
    app().innerHTML = UI.cargando();
    var a = await DB.uno("asignaciones", { id: asigId });
    if (!a) return A().ir("");
    var r = await DB.uno("rutinas", { id: a.rutina_id });
    if (!r) return A().ir("");
    var ses = await DB.sel("sesiones", { cliente_id: cli().id, terminada: true }, { orden: "fecha", desc: true, limite: 60 });
    var LL = "pulso_en_curso_" + asigId;
    var est;
    try { est = JSON.parse(localStorage.getItem(LL)); } catch (e) { est = null; }
    // Un entreno empezado hace más de 36 h ya no se retoma (igual que en «Hoy»): se empieza de cero
    if (!est || !est.v || est.rutina_id !== r.id || Date.now() - est.inicio > 36 * 3600000) est = { rutina_id: r.id, inicio: Date.now(), v: {} };
    function guardarLocal() { try { localStorage.setItem(LL, JSON.stringify(est)); } catch (e) {} }

    function anterior(ref) {
      for (var i = 0; i < ses.length; i++) {
        var xs = (ses[i].series || []).filter(function (x) { return x.ref === ref; });
        if (xs.length) return { fecha: ses[i].fecha, series: xs };
      }
      return null;
    }
    var todos = [];
    r.bloques.forEach(function (b) { b.items.forEach(function (it) { todos.push(it); }); });
    var total = todos.reduce(function (t, it) { return t + (Number(it.series) || 1); }, 0);
    function hechas() { var n = 0; Object.keys(est.v).forEach(function (k) { est.v[k].forEach(function (s) { if (s && s.ok) n++; }); }); return n; }

    function durDesc(s) { return s >= 60 ? (s % 60 ? Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") + " min" : s / 60 + " min") : s + " s"; }
    // "4 × 62.5 kg × 8" si todas las series fueron iguales
    function resumenPrev(xs) {
      var t = xs.map(function (x) { return (x.peso ? UI.num(x.peso) + " kg × " : "") + (x.reps || "–"); });
      return t.every(function (v) { return v === t[0]; }) && t.length > 1 ? t.length + " series de " + t[0] : t.join(", ");
    }
    function tarjeta(it, bi) {
      var prev = anterior(it.ref);
      var vals = est.v[it.id] || (est.v[it.id] = []);
      var n = Number(it.series) || 1;
      var yt = UI.youtube(it.video) || UI.esVideoArchivo(it.video);
      var html = '<div class="tarjeta" data-it="' + it.id + '"><div class="ej-cab"><span class="ico" style="width:52px;height:52px">' + UI.miniEj(it) + '</span><div class="nom" style="font-size:17px">' +
        esc(it.nombre) + "<small>" + esc([n + " series", it.reps && it.reps + " reps", it.tiempo, it.intTipo && it.int && it.intTipo + " " + it.int, it.descanso && durDesc(Number(it.descanso)) + " de descanso"].filter(Boolean).join(" · ")) +
        '</small></div><button class="mini" data-ver aria-label="Ver cómo se hace">' + ico(yt ? "video" : "info") + "</button></div>" +
        (it.grupo ? '<div class="liga-super">' + ico("liga", ' width="15" height="15"') + "Superserie " + esc(it.grupo) + " · alterna con el ejercicio unido</div>" : "") +
        (it.nota ? '<div class="antes" style="color:#fff">📝 ' + esc(it.nota) + "</div>" : "") +
        (prev ? '<div class="antes">La vez pasada (' + esc(UI.fecha(prev.fecha)) + "): " + esc(resumenPrev(prev.series)) + "</div>" : "") +
        '<div class="serie-cab"><span>#</span><span>kg</span><span>Reps</span><span>' + (it.intTipo === "RPE" ? "RPE" : "RIR") + "</span><span></span></div>";
      for (var i = 0; i < n; i++) {
        var v = vals[i] || {}, p = prev && prev.series[i];
        html += '<div class="serie' + (v.ok ? " ok" : "") + '" data-s="' + i + '"><span class="n">' + (i + 1) + "</span>" +
          '<input class="entrada" data-c="peso" inputmode="decimal" value="' + esc(v.peso == null ? "" : v.peso) + '" placeholder="' + esc(p && p.peso ? UI.num(p.peso) : (it.peso || "–")) + '">' +
          '<input class="entrada" data-c="reps" inputmode="numeric" value="' + esc(v.reps == null ? "" : v.reps) + '" placeholder="' + esc((p && p.reps) || String(it.reps || "").split("-")[0] || "–") + '">' +
          '<input class="entrada" data-c="rir" inputmode="decimal" value="' + esc(v.rir == null ? "" : v.rir) + '" placeholder="' + esc(it.int || "–") + '">' +
          '<button class="hecho" data-ok aria-label="Serie hecha">' + ico("check", ' stroke-width="3"') + "</button></div>";
      }
      return html + "</div>";
    }
    var t0;
    function dibujar() {
      app().innerHTML = A().bandaDemo() + '<section class="hero compacto entreno-cab"><div class="barra-sup" style="justify-content:space-between"><a class="atras" href="#/">' + ico("izq", ' width="22" height="22"') + "Salir</a>" +
        '<div class="crono-pill">' + ico("reloj", ' width="16" height="16"') + '<span id="crono">0:00</span></div></div>' +
        '<h1 class="titulo-pag" style="margin-top:14px">' + esc(r.nombre) + '</h1><div class="ent-barra"><div id="barra"></div></div>' +
        '<div class="ent-cuenta" id="cuenta"></div></section><div class="contenido">' +
        r.bloques.map(function (b, bi) {
          return b.items.length ? '<div class="titulo-sec"><h2>' + esc(b.nombre) + "</h2></div>" + b.items.map(function (it) { return tarjeta(it, bi); }).join("") : "";
        }).join("") + '<button class="btn" id="terminar">' + ico("check") + "Terminar entrenamiento</button></div>";
      progreso();
      enlazar();
    }
    function marcarCompletas() {
      UI.$$("[data-it]").forEach(function (card) {
        var it = todos.find(function (x) { return x.id === card.dataset.it; }), n = Number(it.series) || 1, v = est.v[it.id] || [];
        var listas = 0; for (var i = 0; i < n; i++) if (v[i] && v[i].ok) listas++;
        card.classList.toggle("completo", listas >= n);
      });
    }
    function progreso() {
      marcarCompletas();
      var h = hechas();
      UI.$("#barra").style.width = Math.round(h / total * 100) + "%";
      UI.$("#cuenta").textContent = h + " de " + total + " series";
    }
    function crono() {
      var s = Math.floor((Date.now() - est.inicio) / 1000);
      var el = UI.$("#crono"); if (el) el.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    }
    t0 = setInterval(crono, 1000); crono();
    var tDesc = null;
    // Que la pantalla no se apague mientras entrena (si el celular lo permite)
    var wl = null;
    function pedirPantalla() { try { if (navigator.wakeLock && document.visibilityState === "visible") navigator.wakeLock.request("screen").then(function (x) { wl = x; }).catch(function () {}); } catch (e) {} }
    function alVolver() { if (document.visibilityState === "visible") pedirPantalla(); }
    pedirPantalla(); document.addEventListener("visibilitychange", alVolver);
    A().alSalirVista = function () { clearInterval(t0); clearInterval(tDesc); var d = UI.$(".descanso"); if (d) d.remove(); document.removeEventListener("visibilitychange", alVolver); try { if (wl) wl.release(); } catch (e) {} };
    // La siguiente serie que falta (para mostrarla durante el descanso)
    function siguiente() {
      for (var k = 0; k < todos.length; k++) {
        var it = todos[k], n = Number(it.series) || 1, v = est.v[it.id] || [];
        for (var i = 0; i < n; i++) if (!(v[i] && v[i].ok)) return { it: it, i: i, n: n };
      }
      return null;
    }
    function descanso(seg) {
      clearInterval(tDesc);
      var vieja = UI.$(".descanso"); if (vieja) vieja.remove();
      if (!seg) return;
      var fin = Date.now() + seg * 1000, totalD = seg * 1000, CIR = 2 * Math.PI * 21;
      var el = document.createElement("div"); el.className = "descanso";
      el.innerHTML = '<div class="d-anillo"><svg viewBox="0 0 50 50"><circle cx="25" cy="25" r="21" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="4"/><circle id="dc" cx="25" cy="25" r="21" fill="none" stroke="var(--sec)" stroke-width="4" stroke-linecap="round" stroke-dasharray="' + CIR.toFixed(1) + '"/></svg>' + ico("reloj", ' width="16" height="16"') + '</div>' +
        '<div class="txt"><small>Descanso</small><div class="reloj" id="dr"></div>' + (function () { var s = siguiente(); return s ? '<div class="d-sig">Sigue: ' + esc(s.it.nombre) + " · " + (s.i + 1) + "/" + s.n + "</div>" : ""; })() + '</div><button class="btn chico vidrio" id="d15">+15 s</button><button class="btn chico" id="dx">Saltar</button>';
      document.body.appendChild(el);
      function tick() {
        var resta = Math.max(0, fin - Date.now()), q = Math.round(resta / 1000);
        el.querySelector("#dr").textContent = Math.floor(q / 60) + ":" + String(q % 60).padStart(2, "0");
        el.querySelector("#dc").style.strokeDashoffset = (CIR * (1 - resta / totalD)).toFixed(1);
        if (q <= 0) { clearInterval(tDesc); el.remove(); if (navigator.vibrate) navigator.vibrate([200, 100, 200]); UI.aviso("¡A la siguiente serie!"); }
      }
      el.querySelector("#d15").onclick = function () { fin += 15000; totalD += 15000; tick(); };
      el.querySelector("#dx").onclick = function () { clearInterval(tDesc); el.remove(); };
      tick(); tDesc = setInterval(tick, 250);
    }
    function enlazar() {
      UI.$$("[data-it]").forEach(function (card) {
        var it = todos.find(function (x) { return x.id === card.dataset.it; });
        var vals = est.v[it.id];
        UI.$$(".serie", card).forEach(function (fila) {
          var i = Number(fila.dataset.s);
          UI.$$("input", fila).forEach(function (inp) {
            inp.oninput = function () { vals[i] = vals[i] || {}; vals[i][inp.dataset.c] = inp.value.replace(",", "."); guardarLocal(); };
          });
          fila.querySelector("[data-ok]").onclick = function () {
            vals[i] = vals[i] || {};
            UI.$$("input", fila).forEach(function (inp) { if (inp.value === "" && inp.placeholder && inp.placeholder !== "–") { inp.value = inp.placeholder; vals[i][inp.dataset.c] = inp.placeholder; } });
            vals[i].ok = !vals[i].ok; fila.classList.toggle("ok", vals[i].ok); guardarLocal(); progreso();
            if (vals[i].ok) {
              var sigEnSuper = it.grupo && (function () { var bl = r.bloques.find(function (b) { return b.items.indexOf(it) >= 0; }); var j = bl.items.indexOf(it); return bl.items[j + 1] && bl.items[j + 1].grupo === it.grupo; })();
              descanso(sigEnSuper ? 0 : Number(it.descanso) || 0);
              if (card.classList.contains("completo")) {
                var cards = UI.$$("[data-it]"), sig = cards.slice(cards.indexOf(card) + 1).find(function (x) { return !x.classList.contains("completo"); });
                if (sig) setTimeout(function () { sig.scrollIntoView({ behavior: "smooth", block: "start" }); }, 450);
              }
            }
          };
        });
        card.querySelector("[data-ver]").onclick = function () {
          var yt = UI.youtube(it.video);
          UI.hoja(it.nombre, (yt ? '<iframe class="video-ej" src="' + esc(yt) + '" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe>' :
              UI.esVideoArchivo(it.video) ? '<video class="video-ej" src="' + esc(it.video) + '" controls playsinline autoplay muted loop preload="metadata"></video>' : "") +
            (it.img ? '<img class="foto-ej" src="' + esc(UI.imgEj(it.img)) + '" alt="">' + (/^[\w-]+\/0\.jpg$/.test(it.img) ? '<img class="foto-ej" src="' + esc(UI.imgEj(it.img.replace("/0.jpg", "/1.jpg"))) + '" alt="">' : "") : "") +
            (it.nota ? '<div class="tarjeta" style="margin-top:12px"><p style="color:#fff">' + esc(it.nota) + "</p></div>" : "") +
            (!yt && !UI.esVideoArchivo(it.video) && !it.img ? '<div class="vacio">Tu entrenador no agregó video para este ejercicio.</div>' : ""));
        };
      });
      UI.$("#terminar").onclick = terminar;
      UI.$(".entreno-cab .atras").addEventListener("click", function () { if (hechas()) UI.aviso("Tu avance queda guardado. Puedes seguir después"); });
    }
    function terminar() {
      var series = [];
      todos.forEach(function (it) {
        (est.v[it.id] || []).forEach(function (s, i) {
          if (!s || (!s.ok && !s.peso && !s.reps)) return;
          series.push({ ref: it.ref, nombre: it.nombre, serie: i + 1, peso: s.peso === "" || s.peso == null ? null : Number(s.peso), reps: s.reps === "" || s.reps == null ? null : Number(s.reps), rir: s.rir == null ? "" : s.rir, tipo: it.intTipo === "RPE" ? "RPE" : "RIR" });
        });
      });
      var calif = 0, minT = Math.max(1, Math.round((Date.now() - est.inicio) / 60000));
      var volT = series.reduce(function (t, x) { return t + (x.peso || 0) * (x.reps || 0); }, 0);
      // Récords: más peso que cualquier vez anterior en ese ejercicio
      var recs = [];
      todos.forEach(function (it) {
        var hoyMax = Math.max.apply(null, [0].concat(series.filter(function (x) { return x.ref === it.ref; }).map(function (x) { return x.peso || 0; })));
        if (!hoyMax) return;
        var antes = 0; ses.forEach(function (s) { (s.series || []).forEach(function (x) { if (x.ref === it.ref) antes = Math.max(antes, Number(x.peso) || 0); }); });
        if (antes && hoyMax > antes && !recs.some(function (r0) { return r0.n === it.nombre; })) recs.push({ n: it.nombre, kg: hoyMax, mas: hoyMax - antes });
      });
      var faltan = total - hechas();
      UI.hoja(series.length ? "¡Buen trabajo! 💪" : "¿Terminar sin registrar?", (series.length ? "" : '<p class="ayuda" style="margin:-8px 0 12px;color:var(--ambar)">Aún no marcas ninguna serie. Toca ✓ en cada serie que hagas para que tu entrenador vea tu avance.</p>') +
        '<div class="fin-nums"><div><b>' + minT + "</b><small>minutos</small></div><div><b>" + series.length + "</b><small>series</small></div><div><b>" + (volT >= 10000 ? UI.num(volT / 1000) + "t" : Math.round(volT).toLocaleString("es-MX")) + "</b><small>kg levantados</small></div></div>" +
        (recs.length ? '<div class="fin-recs"><div class="lbl">🏆 ' + (recs.length === 1 ? "Nuevo récord" : recs.length + " nuevos récords") + "</div>" + recs.map(function (r0) {
          return "<div><span>" + esc(r0.n) + "</span><b>" + UI.num(r0.kg) + " kg <small>+" + UI.num(r0.mas) + "</small></b></div>"; }).join("") + "</div>" : "") +
        (series.length && faltan > 0 ? '<p class="ayuda" style="text-align:center;margin-top:10px">Te faltaron ' + faltan + (faltan === 1 ? " serie" : " series") + ". No pasa nada, lo importante es venir.</p>" : "") +
        '<div class="lbl" style="text-align:center;margin-top:10px">¿Cómo te sentiste?</div><div class="estrellas">' + [1, 2, 3, 4, 5].map(function (n) { return '<button data-n="' + n + '" aria-label="' + n + ' estrellas">' + ico("estrella") + "</button>"; }).join("") +
        '</div><div class="form"><textarea class="entrada" id="coment" placeholder="Comentario para tu entrenador (opcional)"></textarea><button class="btn" id="enviar">Guardar entrenamiento</button>' +
        '<button class="btn vidrio" data-cerrar>Seguir entrenando</button></div>', function (h, cerrar) {
        UI.$$(".estrellas button", h).forEach(function (b) {
          b.onclick = function () { calif = Number(b.dataset.n); UI.$$(".estrellas button", h).forEach(function (x) { x.classList.toggle("on", Number(x.dataset.n) <= calif); }); };
        });
        h.querySelector("#enviar").onclick = async function () {
          this.disabled = true;
          try {
            var fila = { entrenador_id: cli().entrenador_id, cliente_id: cli().id, rutina_id: r.id, rutina_nombre: r.nombre, fecha: DB.hoyISO(), terminada: true,
              comentario: h.querySelector("#coment").value.trim() || null, calificacion: calif || null, series: series,
              duracion_min: Math.max(1, Math.min(300, Math.round((Date.now() - est.inicio) / 60000))) };
            try { await DB.ins("sesiones", fila); }
            catch (e1) { if (!/duracion_min/.test(e1.message || "")) throw e1; delete fila.duracion_min; await DB.ins("sesiones", fila); }
            localStorage.removeItem(LL); cerrar(); if (UI.confeti) UI.confeti(); UI.aviso("Entrenamiento guardado ✓"); A().ir("");
          } catch (e) { UI.error(e); this.disabled = false; }
        };
      });
    }
    dibujar();
  };

  /* ───────── Progreso (Resumen · Fuerza · Cuerpo · Comida) ───────── */
  V.progreso = async function (panel) {
    UI.tabbar(TABS, "progreso");
    app().innerHTML = UI.cargando();
    var c = cli();
    var r = await Promise.all([DB.sel("sesiones", { cliente_id: c.id, terminada: true }, { orden: "fecha", desc: true }), DB.sel("medidas", { cliente_id: c.id }, { orden: "fecha" }),
      DB.sel("asignaciones", { cliente_id: c.id })]);
    var ses = r[0], med = r[1], asigC = r[2];
    var mes = DB.hoyISO().slice(0, 7);
    var delMes = ses.filter(function (s) { return s.fecha.slice(0, 7) === mes; }).length;
    var vol = ses.reduce(function (t, s) { return t + (s.series || []).reduce(function (u, x) { return u + (Number(x.peso) || 0) * (Number(x.reps) || 0); }, 0); }, 0);
    var ult = med.length ? med[med.length - 1] : null;
    var ejs = UI.ejerciciosRegistrados(ses);
    // Paneles según las secciones que dejó encendidas su profe (Cuerpo siempre)
    var conRut = sec("rutinas");
    var P = [conRut && { id: "resumen", t: "Resumen" }, conRut && { id: "fuerza", t: "Fuerza" }, { id: "cuerpo", t: "Cuerpo" }, sec("nutricion") && { id: "comida", t: "Comida" }].filter(Boolean);
    app().innerHTML = A().bandaDemo() + cabPag("Progreso", conRut ? ses.length + (ses.length === 1 ? " entrenamiento" : " entrenamientos") + " · " + delMes + " este mes" : "Medidas y fotos") + "</section>" +
      '<div class="contenido">' + (conRut ? '<div class="datos"><div class="dato"><div class="v">' + ses.length + '</div><div class="l">Entrenos</div></div><div class="dato"><div class="v">' +
      (vol >= 10000 ? UI.num(vol / 1000) + "t" : Math.round(vol).toLocaleString("es-MX")) + '</div><div class="l">kg levantados</div></div><div class="dato"><div class="v">' + (ult && ult.peso ? UI.num(ult.peso) : "–") +
      '</div><div class="l">Peso (kg)</div></div></div>' : "") +
      '<div class="segmento pegado" id="segP">' + P.map(function (p) { return '<button data-p="' + p.id + '">' + p.t + "</button>"; }).join("") + "</div>" +
      '<div data-pan="resumen"><div class="tarjeta" id="resumenYo"></div>' + logrosHTML(ses, med, vol) + "</div>" +
      '<div data-pan="fuerza"><div class="tarjeta">' +
      (ejs.length ? recordsHTML(ses) + '<div class="lbl" style="margin-bottom:8px">Elige un ejercicio</div><div class="chips scroll" id="chipsEj">' + ejs.map(function (e, i) { return '<button class="chip' + (i ? "" : " on") + '" data-ref="' + esc(e.ref) + '">' + esc(e.nombre) + "</button>"; }).join("") +
        '</div><div id="graf" style="margin-top:12px"></div>' : '<div class="vacio" style="padding:10px">Registra tus pesos al entrenar y aquí verás cómo subes.</div>') + "</div></div>" +
      '<div data-pan="cuerpo"><div class="titulo-sec"><h2>Medidas y fotos</h2><button id="medir">+ Agregar</button></div><div class="tarjeta">' + VIS.entrenador.resumenMedidas(med) + "</div></div>" +
      '<div data-pan="comida"><div class="titulo-sec"><h2>Mi alimentación</h2><a href="#/comida">Ver hoy</a></div><div class="tarjeta" id="alimYo"></div></div></div>';
    VIS.entrenador.pintarFotos(med);
    UI.cargarFotos(app());
    UI.montarResumen(UI.$("#resumenYo"), { ses: ses, med: med, asig: asigC });
    if (V.cargarResumenAlim && sec("nutricion")) V.cargarResumenAlim(UI.$("#alimYo"), c.id);
    function graf(ref) { UI.$("#graf").innerHTML = UI.grafica(UI.serieFuerza(ses, ref), "kg"); }
    if (ejs.length) {
      graf(ejs[0].ref);
      UI.$$("#chipsEj .chip").forEach(function (b) { b.onclick = function () { UI.$$("#chipsEj .chip").forEach(function (x) { x.classList.toggle("on", x === b); }); graf(b.dataset.ref); }; });
    }
    UI.$("#medir").onclick = function () { VIS.entrenador.hojaMedida(c); };
    function ver(pn) {
      UI.$$("#segP button").forEach(function (b) { b.classList.toggle("on", b.dataset.p === pn); });
      UI.$$("[data-pan]").forEach(function (el) { el.hidden = el.dataset.pan !== pn; });
      try { history.replaceState(null, "", "#/progreso" + (pn === P[0].id ? "" : "/" + pn)); } catch (e) {}
    }
    ver(P.some(function (p) { return p.id === panel; }) ? panel : P[0].id);
    UI.$$("#segP button").forEach(function (b) { b.onclick = function () { ver(b.dataset.p); }; });
  };

  /* Mejor peso de cada ejercicio y cuándo lo lograste */
  function recordsHTML(ses) {
    var m = {};
    ses.slice().sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; }).forEach(function (s) {
      (s.series || []).forEach(function (x) {
        var p = Number(x.peso) || 0; if (!p) return;
        var r = m[x.ref] || (m[x.ref] = { n: x.nombre, kg: 0, f: "", ini: p, reps: 0 });
        if (p > r.kg) { r.kg = p; r.f = s.fecha; r.reps = Number(x.reps) || 0; }
      });
    });
    var L = Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return a.f < b.f ? 1 : -1; });
    if (!L.length) return "";
    return '<div class="lbl" style="margin-bottom:8px">🏆 Mis récords</div><div class="recs-lista">' + L.slice(0, 6).map(function (r) {
      var sube = r.kg - r.ini;
      return '<div class="rec"><span class="txt"><b>' + esc(r.n) + "</b><small>" + esc(UI.fecha(r.f)) + (r.reps ? " · " + r.reps + " reps" : "") + '</small></span><span class="kg">' + UI.num(r.kg) + " kg" + (sube > 0 ? "<small>+" + UI.num(sube) + " desde el inicio</small>" : "") + "</span></div>";
    }).join("") + "</div>" + (L.length > 6 ? '<p class="ayuda" style="margin:6px 0 12px">Y ' + (L.length - 6) + " ejercicios más en la gráfica.</p>" : '<div style="height:12px"></div>');
  }
  /* Logros: metas que se van desbloqueando */
  function logrosHTML(ses, med, vol) {
    var racha = rachaSemanas(ses), recs = 0, mejor = {};
    ses.slice().sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; }).forEach(function (s) {
      var vistos = {};
      (s.series || []).forEach(function (x) { var p = Number(x.peso) || 0; if (!p) return; if (mejor[x.ref] && p > mejor[x.ref] && !vistos[x.ref]) { recs++; vistos[x.ref] = 1; } mejor[x.ref] = Math.max(mejor[x.ref] || 0, p); });
    });
    var maxRacha = (function () {
      var sem = {}; ses.forEach(function (s) { var d = new Date(s.fecha + "T12:00:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); sem[DB.hoyISO(d)] = 1; });
      var ks = Object.keys(sem).sort(), mx = 0, cur = 0, prev = null;
      ks.forEach(function (k) { var d = new Date(k + "T12:00:00"); cur = prev && (d - prev) / 864e5 === 7 ? cur + 1 : 1; mx = Math.max(mx, cur); prev = d; });
      return Math.max(mx, racha);
    })();
    var G = [
      ["👟", "Primer paso", "Tu primer entrenamiento", ses.length, 1],
      ["💪", "Constante", "10 entrenamientos", ses.length, 10],
      ["🏅", "Disciplina", "25 entrenamientos", ses.length, 25],
      ["👑", "Imparable", "50 entrenamientos", ses.length, 50],
      ["🔥", "En racha", "4 semanas seguidas", maxRacha, 4],
      ["⚡", "Hábito de hierro", "12 semanas seguidas", maxRacha, 12],
      ["🏆", "Rompe marcas", "Tu primer récord", recs, 1],
      ["🚀", "Imparable en fuerza", "10 récords", recs, 10],
      ["🏋️", "10 toneladas", "Levantadas en total", Math.round(vol / 1000), 10],
      ["📏", "Me mido", "Registra tus medidas", med.length, 1]
    ];
    var hechos = G.filter(function (g) { return g[3] >= g[4]; }).length;
    return '<div class="titulo-sec"><h2>Logros</h2><span class="ayuda">' + hechos + " de " + G.length + '</span></div><div class="logros">' + G.map(function (g) {
      var ok = g[3] >= g[4], p = Math.min(1, g[3] / g[4]);
      return '<div class="logro' + (ok ? " ok" : "") + '"><span class="lg-ico">' + g[0] + "</span><b>" + esc(g[1]) + "</b><small>" + esc(g[2]) + "</small>" +
        (ok ? '<i class="lg-ok">✓</i>' : '<span class="lg-barra"><i style="width:' + Math.round(p * 100) + '%"></i></span><small class="lg-n">' + Math.min(g[3], g[4]) + " / " + g[4] + "</small>") + "</div>";
    }).join("") + "</div>";
  }

  /* ───────── Perfil (agrupado como Ajustes de iPhone) ───────── */
  V.perfil = async function () {
    UI.tabbar(TABS, "perfil");
    var c = cli(), e = ent(), ecP = window.COBROS.estadoCobro(c, DB.hoyISO()), conRut = sec("rutinas");
    function fila(id, icono, t1, t2, extra) {
      return '<' + (extra && extra.href ? 'a href="' + extra.href + '"' + (extra.fuera ? ' target="_blank" rel="noopener"' : "") : 'div') + ' class="item"' + (id ? ' id="' + id + '"' : "") + '><span class="ico">' + icono + '</span><span class="txt"><div class="t1">' + t1 + "</div>" +
        (t2 ? '<div class="t2">' + t2 + "</div>" : "") + "</span>" + (extra && extra.sinFlecha ? "" : '<span class="chev">' + ico("der") + "</span>") + "</" + (extra && extra.href ? "a" : "div") + ">";
    }
    app().innerHTML = A().bandaDemo() + '<section class="hero compacto"><div class="perfil-cab"><label class="foto-perfil" title="Cambiar foto">' + UI.avatarCli(c, "avatar grande") +
      '<span class="foto-cam">' + ico("camara") + '</span><input type="file" accept="image/*" id="fotoCli" class="oculto-vista"></label>' +
      "<div><h1>" + esc(c.nombre) + "</h1><small>" + esc(c.email || A().correo() || "Sin correo registrado") + "</small></div></div></section>" +
      '<div class="contenido">' + (conRut ? '<div class="kpi4 kpi3" id="perfNums"><div><b>–</b><small>Entrenos</small></div><div><b>–</b><small>Semanas seguidas</small></div><div><b>–</b><small>Este mes</small></div></div>' : "") +
      '<div class="lbl grupo">Mi entrenador</div><div class="tarjeta sin-relleno"><div class="lista">' +
      '<div class="item"><span class="ico cuadro" style="overflow:hidden">' + (e.logo_url ? '<img src="' + esc(e.logo_url) + '" alt="">' : esc(UI.iniciales(e.marca || "P"))) + '</span><span class="txt"><div class="t1">' + esc(e.marca || "Tu entrenador") +
      '</div><div class="t2">' + esc(e.nombre || "") + "</div></span></div>" +
      fila("objetivo", ico("estrella"), "Mi objetivo", c.objetivo ? esc(c.objetivo) : "Aún sin definir") +
      (ecP.proximo ? fila("mensualidad", ico("calendario"), "Mi mensualidad", esc(ecP.estado === "vencido" ? "Venció el " + window.COBROS.fechaCorta(ecP.proximo, DB.hoyISO()) : ecP.estado === "por_confirmar" ? "Pago avisado · por confirmar" : "Próximo pago: " + window.COBROS.fechaCorta(ecP.proximo, DB.hoyISO()))) : "") + "</div></div>" +
      '<div class="lbl grupo">Mi actividad</div><div class="tarjeta sin-relleno"><div class="lista">' +
      (conRut ? fila("", ico("pesa"), "Entrenamientos e historial", "", { href: "#/entrenos" }) : "") +
      (sec("nutricion") ? fila("", '<span style="font-size:18px">🥗</span>', "Alimentación", "", { href: "#/comida" }) : "") +
      fila("", ico("regla"), "Medidas y fotos", "", { href: "#/progreso/cuerpo" }) + "</div></div>" +
      '<div class="lbl grupo">App</div><div class="tarjeta sin-relleno"><div class="lista">' +
      fila("instalar", ico("compartir"), "Instalar en mi celular", "Para abrirla como app, sin navegador") + "</div></div>" +
      '<div class="tarjeta sin-relleno"><div class="lista">' + (A().suplanta ? fila("salir", ico("salir"), "Salir de la cuenta", "Regresas al panel de administrador", { sinFlecha: true }) :
        fila("salir", ico("salir"), '<span style="color:var(--malo)">Cerrar sesión</span>', "", { sinFlecha: true })) + "</div></div></div>";
    // El admin dentro de la cuenta de un alumno regresa a su panel; no cierra su propia sesión
    UI.$("#salir").onclick = function () { if (A().suplanta) A().verComoEntrenador(false); else A().salir(); };
    if (conRut) DB.sel("sesiones", { cliente_id: c.id, terminada: true }, { orden: "fecha", desc: true }).then(function (ses) {
      var sem = {}; ses.forEach(function (s) { var d = new Date(s.fecha + "T12:00:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); sem[DB.hoyISO(d)] = 1; });
      var lun = new Date(); lun.setDate(lun.getDate() - ((lun.getDay() + 6) % 7)); var cur = new Date(lun), racha = 0;
      if (!sem[DB.hoyISO(cur)]) cur.setDate(cur.getDate() - 7);
      while (sem[DB.hoyISO(cur)]) { racha++; cur.setDate(cur.getDate() - 7); }
      var mes = DB.hoyISO().slice(0, 7), delMes = ses.filter(function (s) { return s.fecha.slice(0, 7) === mes; }).length;
      var el = UI.$("#perfNums"); if (!el) return;
      el.innerHTML = "<div><b>" + ses.length + "</b><small>Entrenos</small></div><div><b>" + (racha ? "🔥 " + racha : "0") + "</b><small>" + (racha === 1 ? "Semana seguida" : "Semanas seguidas") + "</small></div><div><b>" + delMes + "</b><small>Este mes</small></div>";
    }).catch(function () {});
    UI.$("#objetivo").onclick = function () {
      var puede = false; // lo define el entrenador; el admin lo ve igual que el alumno
      UI.hoja("Mi objetivo", '<div class="objetivo-hoja"><span class="rut-ico">' + ico("estrella") + "</span>" +
        (puede ? '<textarea class="entrada" id="objTxt" rows="4" placeholder="Ej. Bajar 5 kg y correr 5 km">' + esc(c.objetivo || "") + "</textarea>" :
          '<p class="obj-txt">' + (c.objetivo ? esc(c.objetivo) : "Tu entrenador todavía no define tu objetivo.") + "</p>") + "</div>" +
        (puede ? '<button class="btn" id="objGuardar" style="margin-top:14px">' + ico("check") + "Guardar objetivo</button>" :
          '<p class="ayuda" style="margin-top:14px">Tu entrenador define tu objetivo para armar tus rutinas y tu plan. Si quieres cambiarlo, platícalo con ' + esc((e.nombre || "tu entrenador").split(" ")[0]) + ".</p>"), function (h, cerrar) {
        var g = h.querySelector("#objGuardar");
        if (g) g.onclick = async function () {
          this.disabled = true;
          try { var v = h.querySelector("#objTxt").value.trim(); await DB.upd("clientes", c.id, { objetivo: v || null }); A().cli.objetivo = v; cerrar(); UI.aviso("Objetivo guardado"); V.perfil(); }
          catch (er) { UI.error(er); this.disabled = false; }
        };
      });
    };
    var bm = UI.$("#mensualidad"); if (bm) bm.onclick = hojaMensualidad;
    UI.$("#instalar").onclick = function () {
      UI.hoja("Instalar la app", '<div class="lista" style="margin:0 -18px"><div class="item"><span class="ico">' + ico("compartir") + '</span><span class="txt"><div class="t1">iPhone</div><div class="t2" style="white-space:normal">En Safari, toca Compartir y luego «Agregar a pantalla de inicio».</div></span></div>' +
        '<div class="item"><span class="ico">' + ico("puntos") + '</span><span class="txt"><div class="t1">Android</div><div class="t2" style="white-space:normal">En Chrome, abre el menú ⋮ y toca «Instalar app».</div></span></div></div>');
    };
    UI.cargarFotos(app());
    UI.$("#fotoCli").onchange = async function () {
      var f = this.files[0]; if (!f) return;
      // cambiar_mi_foto guarda la foto de la cuenta que entra; como admin no tendría efecto
      if (A().suplanta) { this.value = ""; return UI.aviso("Estás en la cuenta del alumno como admin: cambia su foto desde la ficha del alumno en la cuenta de su profe.", true); }
      try {
        var ruta = c.entrenador_id + "/" + c.id + "/perfil-" + DB.uuid() + ".jpg";
        await DB.subir("fotos", ruta, await UI.comprimir(f, 600));
        await DB.cambiarMiFoto(ruta);
        A().cli.foto_path = ruta; UI.aviso("Foto actualizada ✓"); A().recargar();
      } catch (er) { UI.error(er); }
    };
  };
})();

