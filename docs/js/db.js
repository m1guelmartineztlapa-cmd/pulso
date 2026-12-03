/* Pulso · capa de datos. Dos motores con la misma forma:
   - Supabase (real, con cuentas)
   - Demo (localStorage, para probar sin cuenta) */
(function () {
  "use strict";
  var C = window.PULSO_CONFIG || {};
  // ?demo en la dirección fuerza el modo demo (para enseñar la app sin tocar datos reales)
  var real = !!(C.SUPABASE_URL && C.SUPABASE_ANON_KEY && window.supabase) && !/[?&]demo\b/.test(location.search);

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16);
    });
  }
  function hoyISO(d) { d = d || new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
  function ordenar(filas, o) {
    if (!o || !o.orden) return filas;
    var k = o.orden, s = o.desc ? -1 : 1;
    return filas.slice().sort(function (a, b) { return (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * s; });
  }

  // Tablas cuyas filas llevan entrenador_id (las que el profe crea)
  var TABLAS_ENT = ["clientes", "ejercicios", "rutinas", "asignaciones", "sesiones", "medidas", "planes_alim", "asig_alim", "registro_alim", "pagos"];

  /* ───────────── Supabase ───────────── */
  function motorSupabase() {
    var sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    function r(res) { if (res.error) throw new Error(res.error.message); return res.data; }
    return {
      modo: "supabase",
      usuario: async function () { var s = await sb.auth.getSession(); return s.data.session ? s.data.session.user : null; },
      registrar: async function (email, clave) {
        var d = r(await sb.auth.signUp({ email: email, password: clave, options: { emailRedirectTo: location.href.split("#")[0] } }));
        return { usuario: d.user, sesion: !!d.session };
      },
      entrar: async function (email, clave) { return r(await sb.auth.signInWithPassword({ email: email, password: clave })).user; },
      salir: async function () { await sb.auth.signOut(); },
      recuperar: async function (email) { r(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split("#")[0] })); },
      cambiarClave: async function (clave) { r(await sb.auth.updateUser({ password: clave })); },
      alCambiar: function (fn) { sb.auth.onAuthStateChange(function (ev) { fn(ev); }); },
      sel: async function (tabla, filtro, o) {
        o = o || {};
        var q = sb.from(tabla).select(o.campos || "*");
        Object.keys(filtro || {}).forEach(function (k) {
          var v = filtro[k];
          if (Array.isArray(v)) q = q.in(k, v); else if (v === null) q = q.is(k, null); else q = q.eq(k, v);
        });
        if (o.desde) q = q.gte(o.desde[0], o.desde[1]);
        if (o.orden) q = q.order(o.orden, { ascending: !o.desc });
        if (o.saltar != null && o.limite) q = q.range(o.saltar, o.saltar + o.limite - 1); // por páginas
        else if (o.limite) q = q.limit(o.limite);
        return r(await q) || [];
      },
      uno: async function (tabla, filtro) { var f = await this.sel(tabla, filtro, { limite: 1 }); return f[0] || null; },
      ins: async function (tabla, fila) {
        // Admin dentro de otra cuenta o profe de un equipo: lo nuevo se guarda bajo el entrenador que se está viendo
        if (window.__suplanta && TABLAS_ENT.indexOf(tabla) >= 0 && !fila.entrenador_id) fila = Object.assign({ entrenador_id: window.__suplanta }, fila);
        return r(await sb.from(tabla).insert(fila).select().single());
      },
      upd: async function (tabla, id, cambios) { return r(await sb.from(tabla).update(cambios).eq("id", id).select().single()); },
      del: async function (tabla, id) { r(await sb.from(tabla).delete().eq("id", id)); },
      rpc: async function (nombre, args) { return r(await sb.rpc(nombre, args)); },
      cambiarMiFoto: async function (ruta) { return await this.rpc("cambiar_mi_foto", { p_path: ruta }); },
      // El alumno lee su ficha con una función segura (sin las notas privadas del entrenador).
      miCliente: async function (uid) {
        var res = await sb.rpc("mi_cliente");
        if (!res.error) { var d = Array.isArray(res.data) ? res.data[0] : res.data; return d || null; }
        return await this.uno("clientes", { user_id: uid }); // por si aún no existe la función
      },
      subir: async function (cubeta, ruta, archivo) {
        r(await sb.storage.from(cubeta).upload(ruta, archivo, { upsert: false, contentType: archivo.type || "image/jpeg" }));
        return ruta;
      },
      urlPublica: function (cubeta, ruta) { return sb.storage.from(cubeta).getPublicUrl(ruta).data.publicUrl; },
      urlsFirmadas: async function (cubeta, rutas) {
        if (!rutas.length) return {};
        var d = r(await sb.storage.from(cubeta).createSignedUrls(rutas, 3600)), m = {};
        (d || []).forEach(function (x) { if (x.signedUrl) m[x.path] = x.signedUrl; });
        return m;
      },
      urlFirmada: async function (cubeta, ruta) {
        var d = r(await sb.storage.from(cubeta).createSignedUrl(ruta, 3600)); return d.signedUrl;
      },
      borrarArchivo: async function (cubeta, ruta) { await sb.storage.from(cubeta).remove([ruta]); },
      ia: async function (cuerpo) {
        var res = await sb.functions.invoke("ia", { body: cuerpo });
        if (res.error) {
          var msg = "La IA no está disponible ahora.";
          try { var j = await res.error.context.json(); if (j && j.error) msg = j.error; } catch (e) {}
          throw new Error(msg);
        }
        return res.data;
      }
    };
  }

  /* ───────────── Demo (localStorage) ───────────── */
  var LLAVE = "pulso_demo_v1";
  var ENT = "00000000-0000-4000-8000-000000000001";
  var USR_CLI = "00000000-0000-4000-8000-000000000002";
  var ENT2 = "00000000-0000-4000-8000-000000000003"; // segundo profe de demo (cuenta vacía, para probar Equipo)
  var ADM = "00000000-0000-4000-8000-000000000009";  // administrador de demo
  var TABLAS = ["entrenadores", "clientes", "ejercicios", "rutinas", "asignaciones", "sesiones", "medidas", "planes_alim", "asig_alim", "registro_alim", "pagos", "equipo_miembros", "solicitudes_ayuda"];
  function semillaEquipo(t) {
    var e = t.entrenadores.find(function (x) { return x.id === ENT; });
    if (e && e.correos_auto === undefined) e.correos_auto = true;
    if (!t.entrenadores.some(function (x) { return x.id === ENT2; }))
      t.entrenadores.push({ id: ENT2, nombre: "Profe Dos", marca: "Pulso", logo_url: null, color: "#3B7BFF", correos_auto: true, creado: new Date().toISOString() });
  }
  // «Apoyo psicológico» (supabase/ayuda.sql): encendido para el profe demo, apagado para el segundo; sin solicitudes de ejemplo
  function semillaAyuda(t) {
    t.entrenadores.forEach(function (x) { if (x.ayuda_activa === undefined) x.ayuda_activa = x.id === ENT; });
  }
  // Secciones visibles (supabase/ajustes-equipo.sql): {} = todo encendido
  function semillaSecciones(t) {
    t.entrenadores.forEach(function (x) { if (!x.secciones || typeof x.secciones !== "object") x.secciones = {}; });
  }

  /* Mensualidades de ejemplo: Ana vence en 3 días ($600, con 2 pagos anteriores),
     Carlos venció hace 4 días (sin monto) y Sofía no tiene fecha. */
  function mesAntes(iso, n) { var p = iso.split("-").map(Number), t = p[1] - 1 - n, a = p[0] + Math.floor(t / 12), m = (t % 12 + 12) % 12; return a + "-" + String(m + 1).padStart(2, "0") + "-" + String(Math.min(p[2], new Date(a, m + 1, 0).getDate())).padStart(2, "0"); }
  function semillaCobros(t) {
    var ana = t.clientes.find(function (c) { return c.codigo === "demo01"; }), car = t.clientes.find(function (c) { return c.codigo === "demo02"; });
    var ahora = new Date().toISOString();
    if (ana && ana.cobro_inicio === undefined) {
      var pA = hoyISO(new Date(Date.now() + 3 * 864e5));
      Object.assign(ana, { cobro_inicio: mesAntes(pA, 3), cobro_monto: 600, cobro_proximo: pA, pago_avisado: null });
      [2, 1].forEach(function (n) { var per = mesAntes(pA, n); t.pagos.push({ id: uuid(), entrenador_id: ENT, cliente_id: ana.id, periodo: per, monto: 600, pagado_el: per, creado: ahora }); });
    }
    if (car && car.cobro_inicio === undefined) {
      var pC = hoyISO(new Date(Date.now() - 4 * 864e5));
      Object.assign(car, { cobro_inicio: mesAntes(pC, 1), cobro_monto: null, cobro_proximo: pC, pago_avisado: null });
    }
    var e = t.entrenadores.find(function (x) { return x.id === ENT; });
    if (e && e.datos_pago === undefined) e.datos_pago = "Transferencia a la cuenta 1234 5678 9012 3456 (Banco Ejemplo) o efectivo en el gimnasio.";
  }

  function semilla() {
    var t = {}; TABLAS.forEach(function (k) { t[k] = []; });
    var ahora = new Date().toISOString();
    t.entrenadores.push({ id: ENT, nombre: "Profe Demo", marca: "Pulso", logo_url: null, color: "#3B7BFF", creado: ahora });
    var c1 = { id: uuid(), entrenador_id: ENT, user_id: USR_CLI, nombre: "Ana López", email: "ana@ejemplo.com", telefono: "", objetivo: "Ganar fuerza", notas: "", activo: true, codigo: "demo01", creado: ahora };
    var c2 = { id: uuid(), entrenador_id: ENT, user_id: null, nombre: "Carlos Ruiz", email: "", telefono: "", objetivo: "Bajar de peso", notas: "", activo: true, codigo: "demo02", creado: ahora };
    var c3 = { id: uuid(), entrenador_id: ENT, user_id: null, nombre: "Sofía Méndez", email: "", telefono: "", objetivo: "Tonificar", notas: "", activo: true, codigo: "demo03", creado: ahora };
    t.clientes.push(c1, c2, c3);
    function it(ref, nombre, img, series, reps, desc, intTipo, int, grupo) {
      return { id: uuid(), ref: ref, nombre: nombre, img: img, series: series, reps: reps, tiempo: "", descanso: desc, peso: "", intTipo: intTipo || "", int: int || "", nota: "", grupo: grupo || "" };
    }
    var IMG = function (id) { return id + "/0.jpg"; };
    var r1 = { id: uuid(), entrenador_id: ENT, nombre: "Pierna y glúteo", descripcion: "Fuerza tren inferior", creado: ahora, actualizado: ahora, bloques: [
      { id: uuid(), nombre: "Calentamiento", items: [it("lib:Bodyweight_Squat", "Sentadilla libre", IMG("Bodyweight_Squat"), 2, "15", 45)] },
      { id: uuid(), nombre: "Fuerza", items: [
        it("lib:Barbell_Squat", "Sentadilla con barra", IMG("Barbell_Squat"), 4, "8", 120, "RIR", "2"),
        it("lib:Romanian_Deadlift", "Peso muerto rumano", IMG("Romanian_Deadlift"), 3, "10", 90, "RIR", "2"),
        it("lib:Barbell_Hip_Thrust", "Hip thrust con barra", IMG("Barbell_Hip_Thrust"), 3, "12", 60, "", "", "A"),
        it("lib:Leg_Extensions", "Extensión de pierna", IMG("Leg_Extensions"), 3, "15", 60, "", "", "A")] }
    ] };
    var r2 = { id: uuid(), entrenador_id: ENT, nombre: "Torso", descripcion: "Pecho, espalda y brazos", creado: ahora, actualizado: ahora, bloques: [
      { id: uuid(), nombre: "Fuerza", items: [
        it("lib:Barbell_Bench_Press_-_Medium_Grip", "Press de banca con barra", IMG("Barbell_Bench_Press_-_Medium_Grip"), 4, "8", 120, "RPE", "8"),
        it("lib:Wide-Grip_Lat_Pulldown", "Jalón al pecho agarre abierto", IMG("Wide-Grip_Lat_Pulldown"), 4, "10", 90),
        it("lib:Dumbbell_Shoulder_Press", "Press de hombro con mancuernas", IMG("Dumbbell_Shoulder_Press"), 3, "10", 90),
        it("lib:Hammer_Curls", "Curl martillo", IMG("Hammer_Curls"), 3, "12", 45, "", "", "B"),
        it("lib:Triceps_Pushdown_-_Rope_Attachment", "Jalón de tríceps con cuerda", IMG("Triceps_Pushdown_-_Rope_Attachment"), 3, "12", 45, "", "", "B")] }
    ] };
    t.rutinas.push(r1, r2);
    t.asignaciones.push(
      { id: uuid(), entrenador_id: ENT, cliente_id: c1.id, rutina_id: r1.id, dias: [1, 4], activa: true, creado: ahora },
      { id: uuid(), entrenador_id: ENT, cliente_id: c1.id, rutina_id: r2.id, dias: [2, 5], activa: true, creado: ahora },
      { id: uuid(), entrenador_id: ENT, cliente_id: c2.id, rutina_id: r2.id, dias: [1, 3, 5], activa: true, creado: ahora });
    // historial de Ana: 6 sesiones de pierna con progreso
    for (var i = 6; i >= 1; i--) {
      var f = new Date(); f.setDate(f.getDate() - i * 4);
      var p = 50 + (6 - i) * 2.5;
      t.sesiones.push({ id: uuid(), entrenador_id: ENT, cliente_id: c1.id, rutina_id: r1.id, rutina_nombre: r1.nombre, fecha: hoyISO(f), terminada: true,
        comentario: i === 1 ? "Me sentí fuerte hoy 💪" : "", calificacion: 4 + (i % 2), creado: f.toISOString(),
        series: [1, 2, 3, 4].map(function (n) { return { ref: "lib:Barbell_Squat", nombre: "Sentadilla con barra", serie: n, peso: p, reps: 8, rir: 2 }; })
          .concat([1, 2, 3].map(function (n) { return { ref: "lib:Romanian_Deadlift", nombre: "Peso muerto rumano", serie: n, peso: p - 10, reps: 10, rir: 2 }; })) });
    }
    t.medidas.push({ id: uuid(), entrenador_id: ENT, cliente_id: c1.id, fecha: hoyISO(new Date(Date.now() - 20 * 864e5)), peso: 64, cintura: 74, cadera: 98, pecho: 88, brazo: 28, pierna: 55, grasa: 26, foto_path: null, nota: "", creado: ahora },
      { id: uuid(), entrenador_id: ENT, cliente_id: c1.id, fecha: hoyISO(), peso: 62.5, cintura: 71, cadera: 97, pecho: 88, brazo: 28.5, pierna: 55.5, grasa: 24, foto_path: null, nota: "", creado: ahora });
    semillaCobros(t);
    semillaEquipo(t);
    semillaAyuda(t);
    semillaSecciones(t);
    return { tablas: t, usuario: null, archivos: {} };
  }

  function motorDemo() {
    var est;
    try { est = JSON.parse(localStorage.getItem(LLAVE)); } catch (e) { est = null; }
    if (!est || !est.tablas) est = semilla();
    var sinPagos = !est.tablas.pagos;
    TABLAS.forEach(function (t) { if (!est.tablas[t]) est.tablas[t] = []; });
    if (sinPagos) semillaCobros(est.tablas); // demo guardado de una versión anterior: le agrega los cobros de ejemplo
    semillaEquipo(est.tablas);                 // y el segundo profe de demo
    semillaAyuda(est.tablas);
    semillaSecciones(est.tablas);
    function guardar() { try { localStorage.setItem(LLAVE, JSON.stringify(est)); } catch (e) { /* sin espacio: seguimos en memoria */ } }
    guardar();
    function coincide(f, filtro) {
      return Object.keys(filtro || {}).every(function (k) {
        var v = filtro[k];
        if (Array.isArray(v)) return v.indexOf(f[k]) >= 0;
        return f[k] === v;
      });
    }
    // Prueba: localStorage "pulso_simular_sin_pagos" = "1" hace que el demo se comporte como una base
    // donde todavía no se corrió supabase/pagos.sql (la tabla pagos y las columnas de cobro no existen).
    var CAMPOS_COBRO = ["cobro_inicio", "cobro_monto", "cobro_proximo", "pago_avisado", "datos_pago"];
    function sinSQL() { try { return localStorage.getItem("pulso_simular_sin_pagos") === "1"; } catch (e) { return false; } }
    function revisarSQL(tabla, cambios) {
      if (!sinSQL()) return;
      if (tabla === "pagos") throw new Error('relation "public.pagos" does not exist');
      var k = Object.keys(cambios || {}).find(function (x) { return CAMPOS_COBRO.indexOf(x) >= 0; });
      if (k) throw new Error("Could not find the '" + k + "' column of '" + tabla + "' in the schema cache");
    }
    // Prueba: "pulso_simular_sin_equipo" = "1" (o la de pagos) = todavía no se corrió supabase/equipo.sql
    var CAMPOS_EQUIPO = ["correos_auto", "codigo_equipo"];
    function sinEquipo() { try { return sinSQL() || localStorage.getItem("pulso_simular_sin_equipo") === "1"; } catch (e) { return false; } }
    function revisarEquipo(tabla, cambios) {
      if (!sinEquipo()) return;
      if (tabla === "equipo_miembros") throw new Error('relation "public.equipo_miembros" does not exist');
      var k = Object.keys(cambios || {}).find(function (x) { return CAMPOS_EQUIPO.indexOf(x) >= 0; });
      if (k) throw new Error("Could not find the '" + k + "' column of '" + tabla + "' in the schema cache");
    }
    // Prueba: "pulso_simular_sin_ayuda" = "1" = todavía no se corrió supabase/ayuda.sql
    function sinAyuda() { try { return localStorage.getItem("pulso_simular_sin_ayuda") === "1"; } catch (e) { return false; } }
    function revisarAyuda(tabla, cambios) {
      if (!sinAyuda()) return;
      if (tabla === "solicitudes_ayuda") throw new Error('relation "public.solicitudes_ayuda" does not exist');
      if (cambios && "ayuda_activa" in cambios) throw new Error("Could not find the 'ayuda_activa' column of '" + tabla + "' in the schema cache");
    }
    // Prueba: "pulso_simular_sin_secciones" = "1" = todavía no se corrió supabase/ajustes-equipo.sql
    // (no existe la columna secciones y el miembro del equipo no puede cambiar la fila del dueño)
    function sinSecciones() { try { return localStorage.getItem("pulso_simular_sin_secciones") === "1"; } catch (e) { return false; } }
    function revisarSecciones(tabla, cambios) {
      if (sinSecciones() && cambios && "secciones" in cambios) throw new Error("Could not find the 'secciones' column of '" + tabla + "' in the schema cache");
    }
    function quitarCobro(filas) {
      if (sinSecciones()) filas.forEach(function (f) { delete f.secciones; });
      if (sinAyuda()) filas.forEach(function (f) { delete f.ayuda_activa; });
      if (sinSQL()) filas.forEach(function (f) { CAMPOS_COBRO.forEach(function (k) { delete f[k]; }); });
      if (sinEquipo()) filas.forEach(function (f) { CAMPOS_EQUIPO.forEach(function (k) { delete f[k]; }); });
      return filas;
    }
    var USUARIOS = { "entrenador@demo": { id: ENT, email: "entrenador@demo" }, "cliente@demo": { id: USR_CLI, email: "cliente@demo" }, "profe2@demo": { id: ENT2, email: "profe2@demo" }, "admin@demo": { id: ADM, email: "admin@demo" } };
    // La cuenta «admin@demo» es el administrador del demo (como Miguel en la app real)
    if (est.usuario && est.usuario.id === ADM) window.__adminDemo = true;
    function correoDe(id) { var u = Object.values(USUARIOS).find(function (x) { return x.id === id; }); return u ? u.email : ""; }
    function codigoNuevo() { return Math.random().toString(16).slice(2, 8) + Math.random().toString(16).slice(2, 8); }
    // Lo mismo que hacen las funciones de supabase/equipo.sql, con los mismos mensajes
    var EQUIPO = {
      mi_equipo: function () {
        var yo = est.usuario && est.usuario.id; if (!yo) return null;
        var m = est.tablas.equipo_miembros.find(function (x) { return x.user_id === yo; });
        if (m) { var d = est.tablas.entrenadores.find(function (x) { return x.id === m.entrenador_id; }) || {}; return { rol: "miembro", entrenador_id: d.id, nombre: d.nombre, marca: d.marca }; }
        var e = est.tablas.entrenadores.find(function (x) { return x.id === yo; }); if (!e) return null;
        if (!e.codigo_equipo) { e.codigo_equipo = codigoNuevo(); guardar(); }
        return { rol: "dueno", codigo: e.codigo_equipo, miembros: est.tablas.equipo_miembros.filter(function (x) { return x.entrenador_id === yo; }).map(function (x) {
          var me = est.tablas.entrenadores.find(function (y) { return y.id === x.user_id; }) || {}; return { user_id: x.user_id, nombre: me.nombre || "", email: correoDe(x.user_id) }; }) };
      },
      equipo_por_codigo: function (a) {
        var e = a.p_codigo && String(a.p_codigo).length >= 8 && est.tablas.entrenadores.find(function (x) { return x.codigo_equipo === a.p_codigo; });
        if (!e || est.tablas.equipo_miembros.some(function (x) { return x.user_id === e.id; })) return [];
        return [{ nombre: e.nombre, marca: e.marca, logo_url: e.logo_url, color: e.color }];
      },
      unirme_al_equipo: function (a) {
        var yo = est.usuario && est.usuario.id; if (!yo) throw new Error("Inicia sesión para unirte al equipo");
        var d = a.p_codigo && String(a.p_codigo).length >= 8 && est.tablas.entrenadores.find(function (x) { return x.codigo_equipo === a.p_codigo; });
        if (!d || est.tablas.equipo_miembros.some(function (x) { return x.user_id === d.id; })) throw new Error("Este enlace ya no sirve. Pide uno nuevo a quien te invitó.");
        if (d.id === yo) throw new Error("Este es el enlace de tu propio equipo. Mándaselo al otro profe.");
        var act = est.tablas.equipo_miembros.find(function (x) { return x.user_id === yo; });
        if (act && act.entrenador_id === d.id) return EQUIPO.mi_equipo();
        if (act) throw new Error("Ya eres parte de otro equipo. Sal de ese equipo primero (Ajustes › Equipo).");
        if (est.tablas.clientes.some(function (x) { return x.user_id === yo; })) throw new Error("Esta cuenta es de alumno. Para unirte al equipo usa una cuenta de entrenador.");
        if (est.tablas.clientes.some(function (x) { return x.entrenador_id === yo; })) throw new Error("Tu cuenta ya tiene alumnos propios y no se puede unir a otro equipo. Usa una cuenta sin alumnos.");
        if (est.tablas.equipo_miembros.some(function (x) { return x.entrenador_id === yo; })) throw new Error("Tu cuenta ya tiene otros profes en su equipo, así que no se puede unir a otro.");
        if (!est.tablas.entrenadores.some(function (x) { return x.id === yo; })) est.tablas.entrenadores.push({ id: yo, nombre: "", marca: "Pulso", logo_url: null, color: "#2F6BFF", correos_auto: true, creado: new Date().toISOString() });
        est.tablas.equipo_miembros.push({ user_id: yo, entrenador_id: d.id, creado: new Date().toISOString() }); guardar();
        return EQUIPO.mi_equipo();
      },
      admin_equipo_de: function (a) {
        if (!window.__adminDemo) return null;
        var m = est.tablas.equipo_miembros.find(function (x) { return x.user_id === a.p_user; });
        return m ? m.entrenador_id : null;
      },
      admin_mi_equipo: function (a) {
        if (!window.__adminDemo) return null;
        var e = est.tablas.entrenadores.find(function (x) { return x.id === a.p_ent; }); if (!e) return null;
        if (!e.codigo_equipo) { e.codigo_equipo = codigoNuevo(); guardar(); }
        return { rol: "dueno", codigo: e.codigo_equipo, miembros: est.tablas.equipo_miembros.filter(function (x) { return x.entrenador_id === e.id; }).map(function (x) {
          var me = est.tablas.entrenadores.find(function (y) { return y.id === x.user_id; }) || {}; return { user_id: x.user_id, nombre: me.nombre || "", email: correoDe(x.user_id) }; }) };
      },
      salir_del_equipo: function () { var yo = est.usuario && est.usuario.id; est.tablas.equipo_miembros = est.tablas.equipo_miembros.filter(function (x) { return x.user_id !== yo; }); guardar(); return null; },
      quitar_del_equipo: function (a) { var yo = est.usuario && est.usuario.id; est.tablas.equipo_miembros = est.tablas.equipo_miembros.filter(function (x) { return !(x.entrenador_id === yo && x.user_id === a.p_user); }); guardar(); return null; },
      nuevo_codigo_equipo: function () {
        var yo = est.usuario && est.usuario.id, e = est.tablas.entrenadores.find(function (x) { return x.id === yo; });
        if (!e || est.tablas.equipo_miembros.some(function (x) { return x.user_id === yo; })) throw new Error("Solo el dueño de la cuenta puede cambiar el enlace");
        e.codigo_equipo = codigoNuevo(); guardar(); return e.codigo_equipo;
      }
    };
    /* Panel de administrador en el demo: lo mismo que arma admin_resumen() (supabase/admin-v6.sql)
       con los datos del demo. Las visitas a la app son de ejemplo, fijas (no al azar), de los últimos 14 días;
       el profe demo sale «en línea». El administrador no cuenta, igual que en la app real. */
    function resumenAdmin() {
      var T = est.tablas, ahora = Date.now(), MIN = 60000, DIA = 864e5;
      var ents = T.entrenadores.filter(function (e) { return e.id !== ADM; });
      var entDe = function (id) { return T.entrenadores.find(function (e) { return e.id === id; }) || {}; };
      var accesos = [];
      function visitas(uid, ent, rol, quien, de, cada, base) {
        for (var d = 0; d < 14; d++) {
          if (d % cada) continue;
          var enLinea = d === 0 && rol === "entrenador" && ent === ENT;
          var dur = enLinea ? 12 : base + (d * 7) % 15;
          var ini = enLinea ? ahora - dur * MIN : ahora - d * DIA - (2 + (d * 5) % 9) * 3600000;
          accesos.push({ uid: uid, cuando: new Date(ini).toISOString(), fin: new Date(ini + dur * MIN).toISOString(), tipo: "acceso", ent: ent, rol: rol,
            min: dur, en_linea: enLinea, quien: quien, de: de, detalle: (enLinea ? "En línea ahora · " : "") + "Usó la app " + dur + " min" });
        }
      }
      ents.forEach(function (e) {
        var tieneAlumnos = T.clientes.some(function (c) { return c.entrenador_id === e.id; });
        visitas(e.id, e.id, "entrenador", e.nombre, e.marca || "", tieneAlumnos ? 1 : 5, tieneAlumnos ? 8 : 3);
      });
      T.clientes.forEach(function (c) { if (c.user_id) visitas(c.user_id, c.entrenador_id, "alumno", c.nombre, entDe(c.entrenador_id).marca || "", 2, 10); });
      function deUid(uid) { return accesos.filter(function (a) { return a.uid === uid; }); }
      function ultimo(uid) { return deUid(uid).reduce(function (m, a) { return a.fin > m ? a.fin : m; }, "") || null; }
      function enLinea(uid) { return deUid(uid).some(function (a) { return a.en_linea; }); }
      function min7(uid) { return deUid(uid).filter(function (a) { return ahora - new Date(a.cuando).getTime() < 7 * DIA; }).reduce(function (s, a) { return s + a.min; }, 0); }
      var act = accesos.map(function (a) { var x = Object.assign({}, a); delete x.uid; return x; });
      T.sesiones.forEach(function (s) {
        if (!s.terminada) return; var c = T.clientes.find(function (x) { return x.id === s.cliente_id; }) || {};
        act.push({ cuando: s.creado || s.fecha + "T12:00:00", tipo: "entreno", ent: s.entrenador_id, quien: c.nombre, de: entDe(s.entrenador_id).marca || "",
          detalle: "Entrenó " + (s.rutina_nombre || "Rutina") + (s.calificacion ? " · ★" + s.calificacion : "") + (s.comentario ? " · “" + s.comentario + "”" : "") });
      });
      T.clientes.forEach(function (c) { var e = entDe(c.entrenador_id); act.push({ cuando: c.creado, tipo: "alumno", ent: e.id, quien: e.nombre, de: e.marca || "", detalle: "Agregó a " + c.nombre }); });
      T.rutinas.forEach(function (r) { var e = entDe(r.entrenador_id); act.push({ cuando: r.actualizado || r.creado, tipo: "rutina", ent: e.id, quien: e.nombre, de: e.marca || "", detalle: "Creó la rutina " + r.nombre }); });
      T.medidas.forEach(function (m) { var c = T.clientes.find(function (x) { return x.id === m.cliente_id; }) || {}; act.push({ cuando: m.creado, tipo: "medida", ent: m.entrenador_id, quien: c.nombre, de: entDe(m.entrenador_id).marca || "", detalle: "Medidas registradas" + (m.foto_path ? " (con foto)" : "") }); });
      ents.forEach(function (e) { act.push({ cuando: e.creado, tipo: "registro", ent: e.id, quien: e.nombre, de: e.marca || "", detalle: "Creó su cuenta de entrenador" }); });
      act.sort(function (a, b) { return String(b.cuando).localeCompare(String(a.cuando)); });
      var alumnos = T.clientes.map(function (c) {
        var e = entDe(c.entrenador_id);
        return { id: c.id, ent: c.entrenador_id, nombre: c.nombre, entrenador: e.nombre, marca: e.marca, email: c.user_id ? correoDe(c.user_id) : null, foto_path: c.foto_path || null,
          tiene_cuenta: !!c.user_id, activo: c.activo !== false, alta: c.creado, ultimo_acceso: c.user_id ? ultimo(c.user_id) : null, en_linea: c.user_id ? enLinea(c.user_id) : false,
          min_7d: c.user_id ? min7(c.user_id) : 0, sesiones: T.sesiones.filter(function (s) { return s.cliente_id === c.id && s.terminada; }).length };
      });
      var entrenadores = ents.map(function (e) {
        return { id: e.id, nombre: e.nombre, marca: e.marca, email: correoDe(e.id), logo_url: e.logo_url, color: e.color, alta: e.creado, ultimo_acceso: ultimo(e.id), en_linea: enLinea(e.id), min_7d: min7(e.id),
          alumnos: T.clientes.filter(function (c) { return c.entrenador_id === e.id; }).length,
          alumnos_con_cuenta: T.clientes.filter(function (c) { return c.entrenador_id === e.id && c.user_id; }).length,
          rutinas: T.rutinas.filter(function (r) { return r.entrenador_id === e.id; }).length };
      });
      return {
        totales: { entrenadores: ents.length, alumnos: T.clientes.length, alumnos_con_cuenta: T.clientes.filter(function (c) { return c.user_id; }).length,
          rutinas: T.rutinas.length, sesiones: T.sesiones.filter(function (s) { return s.terminada; }).length,
          en_linea: entrenadores.filter(function (e) { return e.en_linea; }).length + alumnos.filter(function (c) { return c.en_linea; }).length },
        entrenadores: entrenadores, alumnos: alumnos, actividad: act
      };
    }

    var oyentes = [];
    function avisar(ev) { oyentes.forEach(function (fn) { fn(ev); }); }
    return {
      modo: "demo",
      usuario: async function () { return est.usuario; },
      entrarComo: async function (quien) { est.usuario = USUARIOS[quien]; window.__adminDemo = quien === "admin@demo"; guardar(); avisar("SIGNED_IN"); return est.usuario; },
      registrar: async function (email) {
        var u = { id: uuid(), email: email }; USUARIOS[email] = u; est.usuario = u; guardar(); return { usuario: u, sesion: true };
      },
      entrar: async function (email) {
        var u = USUARIOS[email] || Object.values(USUARIOS).find(function (x) { return x.email === email; });
        if (!u) throw new Error("En el modo demo usa los botones de demo.");
        est.usuario = u; guardar(); return u;
      },
      salir: async function () { est.usuario = null; window.__adminDemo = false; guardar(); avisar("SIGNED_OUT"); },
      recuperar: async function () { throw new Error("No disponible en el modo demo."); },
      cambiarClave: async function () {},
      alCambiar: function (fn) { oyentes.push(fn); },
      reiniciar: function () { est = semilla(); guardar(); },
      sel: async function (tabla, filtro, o) {
        o = o || {};
        revisarSQL(tabla, filtro); revisarEquipo(tabla, filtro); revisarAyuda(tabla, filtro); revisarSecciones(tabla, filtro);
        var filas = est.tablas[tabla].filter(function (f) { return coincide(f, filtro); });
        if (o.desde) filas = filas.filter(function (f) { return f[o.desde[0]] >= o.desde[1]; });
        filas = ordenar(filas, o);
        if (o.limite) filas = filas.slice(o.saltar || 0, (o.saltar || 0) + o.limite);
        return quitarCobro(JSON.parse(JSON.stringify(filas)));
      },
      uno: async function (tabla, filtro) { var f = await this.sel(tabla, filtro, { limite: 1 }); return f[0] || null; },
      miCliente: async function (uid) { return await this.uno("clientes", { user_id: uid }); },
      cambiarMiFoto: async function (ruta) { var c = await this.uno("clientes", { user_id: est.usuario.id }); if (c) await this.upd("clientes", c.id, { foto_path: ruta }); },
      ins: async function (tabla, fila) {
        revisarSQL(tabla, fila); revisarEquipo(tabla, fila); revisarAyuda(tabla, fila);
        var ahora = new Date().toISOString();
        var n = Object.assign({ id: uuid(), creado: ahora }, fila);
        var uid = est.usuario && est.usuario.id;
        if (tabla === "entrenadores") { n.id = fila.id || uid; if (n.correos_auto === undefined) n.correos_auto = true; }
        if (TABLAS_ENT.indexOf(tabla) >= 0 && !n.entrenador_id) n.entrenador_id = window.__suplanta || uid;
        if (tabla === "pagos" && !n.pagado_el) n.pagado_el = hoyISO();
        if (tabla === "planes_alim") n.actualizado = ahora;
        if (tabla === "clientes") { if (!n.codigo) n.codigo = Math.random().toString(16).slice(2, 14); if (n.activo === undefined) n.activo = true; if (n.user_id === undefined) n.user_id = null; }
        if (tabla === "rutinas") { n.actualizado = ahora; if (!n.bloques) n.bloques = []; }
        if (tabla === "sesiones" && !n.fecha) n.fecha = hoyISO();
        if (tabla === "solicitudes_ayuda") {
          // Igual que las reglas de supabase/ayuda.sql: solo el propio alumno, para su profe y con «Apoyo psicológico» encendido
          var yoCli = est.tablas.clientes.find(function (x) { return x.user_id === uid; });
          var suProfe = yoCli && est.tablas.entrenadores.find(function (x) { return x.id === yoCli.entrenador_id; });
          if (!yoCli || n.cliente_id !== yoCli.id || n.entrenador_id !== yoCli.entrenador_id || !suProfe || !suProfe.ayuda_activa)
            throw new Error('new row violates row-level security policy for table "solicitudes_ayuda"');
          n.mensaje = n.mensaje || null; n.atendida = false; n.atendida_el = null;
        }
        if (tabla === "medidas" && !n.fecha) n.fecha = hoyISO();
        est.tablas[tabla].push(n); guardar(); return JSON.parse(JSON.stringify(n));
      },
      upd: async function (tabla, id, cambios) {
        revisarSQL(tabla, cambios); revisarEquipo(tabla, cambios); revisarAyuda(tabla, cambios); revisarSecciones(tabla, cambios);
        var f = est.tablas[tabla].find(function (x) { return x.id === id; });
        if (!f) throw new Error("No encontrado");
        // Igual que las reglas de la base: la fila de un entrenador la cambia él mismo, el admin
        // o un miembro de su equipo (con supabase/ajustes-equipo.sql); el id y el enlace, solo él o el admin
        if (tabla === "entrenadores") {
          var yoU = est.usuario && est.usuario.id;
          var esMiEquipo = !sinSecciones() && est.tablas.equipo_miembros.some(function (x) { return x.user_id === yoU && x.entrenador_id === id; });
          if (id !== yoU && !window.__adminDemo && !esMiEquipo) throw new Error("No tienes permiso para cambiar estos datos");
          if (id !== yoU && !window.__adminDemo && (("id" in cambios && cambios.id !== f.id) || ("codigo_equipo" in cambios && cambios.codigo_equipo !== f.codigo_equipo)))
            throw new Error("Solo el dueño de la cuenta puede cambiar el enlace de invitación");
        }
        Object.assign(f, cambios); guardar(); return quitarCobro([JSON.parse(JSON.stringify(f))])[0];
      },
      del: async function (tabla, id) {
        revisarSQL(tabla);
        est.tablas[tabla] = est.tablas[tabla].filter(function (x) { return x.id !== id; });
        if (tabla === "clientes") ["asignaciones", "sesiones", "medidas", "pagos", "solicitudes_ayuda"].forEach(function (t) { est.tablas[t] = est.tablas[t].filter(function (x) { return x.cliente_id !== id; }); });
        if (tabla === "rutinas") est.tablas.asignaciones = est.tablas.asignaciones.filter(function (x) { return x.rutina_id !== id; });
        guardar();
      },
      rpc: async function (nombre, args) {
        if (nombre === "invitacion") {
          var c = est.tablas.clientes.find(function (x) { return x.codigo === args.p_codigo; });
          if (!c) return [];
          var e = est.tablas.entrenadores.find(function (x) { return x.id === c.entrenador_id; });
          return [{ cliente_nombre: c.nombre, marca: e.marca, logo_url: e.logo_url, color: e.color, entrenador: e.nombre, usada: !!c.user_id }];
        }
        if (nombre === "reclamar_invitacion") {
          var cl = est.tablas.clientes.find(function (x) { return x.codigo === args.p_codigo; });
          if (!cl || (cl.user_id && cl.user_id !== est.usuario.id)) throw new Error("Invitación no válida o ya usada");
          cl.user_id = est.usuario.id; guardar(); return cl.id;
        }
        if (nombre === "avisar_pago") {
          if (sinSQL()) throw new Error("Could not find the function public.avisar_pago without parameters in the schema cache");
          var yo = est.usuario && est.tablas.clientes.find(function (x) { return x.user_id === est.usuario.id; });
          if (yo && yo.cobro_proximo) { yo.pago_avisado = new Date().toISOString(); guardar(); }
          return null;
        }
        if (nombre === "admin_resumen") {
          if (!window.__adminDemo) throw new Error("permission denied for function admin_resumen");
          return resumenAdmin();
        }
        if (EQUIPO[nombre]) {
          if (sinEquipo()) throw new Error("Could not find the function public." + nombre + " in the schema cache");
          return EQUIPO[nombre](args || {});
        }
        throw new Error("Función desconocida: " + nombre);
      },
      subir: async function (cubeta, ruta, archivo) {
        var url = await new Promise(function (ok, mal) { var l = new FileReader(); l.onload = function () { ok(l.result); }; l.onerror = mal; l.readAsDataURL(archivo); });
        est.archivos[cubeta + "/" + ruta] = url; guardar(); return ruta;
      },
      urlPublica: function (cubeta, ruta) { return est.archivos[cubeta + "/" + ruta] || ""; },
      urlFirmada: async function (cubeta, ruta) { return est.archivos[cubeta + "/" + ruta] || ""; },
      urlsFirmadas: async function (cubeta, rutas) { var m = {}; rutas.forEach(function (x) { if (est.archivos[cubeta + "/" + x]) m[x] = est.archivos[cubeta + "/" + x]; }); return m; },
      borrarArchivo: async function (cubeta, ruta) { delete est.archivos[cubeta + "/" + ruta]; guardar(); },
      ia: async function () { throw new Error("La IA no está disponible en el modo demo."); }
    };
  }

  window.DB = real ? motorSupabase() : motorDemo();
  window.DB.uuid = uuid;
  window.DB.hoyISO = hoyISO;
  // ¿Ya existe lo de supabase/pagos.sql? Si no, las secciones de cobro se esconden (sin errores).
  var cobrosOk = null;
  window.DB.cobrosListos = async function () {
    if (cobrosOk !== null) return cobrosOk;
    try { await window.DB.sel("pagos", {}, { limite: 1, campos: "id" }); cobrosOk = true; } catch (e) { cobrosOk = false; }
    return cobrosOk;
  };
  // ¿Ya existe lo de supabase/ayuda.sql? Si no, «Pedir ayuda» y las solicitudes se esconden (sin errores).
  var ayudaOk = null;
  window.DB.ayudaLista = async function () {
    if (ayudaOk !== null) return ayudaOk;
    try { await window.DB.sel("solicitudes_ayuda", {}, { limite: 1, campos: "id" }); ayudaOk = true; } catch (e) { ayudaOk = false; }
    return ayudaOk;
  };
})();
