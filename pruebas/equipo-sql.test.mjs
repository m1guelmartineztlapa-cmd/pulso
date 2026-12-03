// Prueba OPCIONAL de supabase/equipo.sql y supabase/ajustes-equipo.sql en un Postgres local (PGlite), sin tocar la base real.
// No es parte de las pruebas obligatorias (esas no usan dependencias). Para correrla:
//   1) en una carpeta fuera del repo:  npm install @electric-sql/pglite@0.2.17
//   2) desde la raíz del repo:          PGLITE=<esa carpeta> node pruebas/equipo-sql.test.mjs
// Imita lo básico de Supabase: roles anon/authenticated, auth.users + auth.uid(), storage.objects + storage.foldername().
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";
const { PGlite } = await import(process.env.PGLITE ? pathToFileURL(path.join(process.env.PGLITE, "node_modules/@electric-sql/pglite/dist/index.js")).href : "@electric-sql/pglite");
import fs from "node:fs";
const SQL = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), "../supabase");
// PGlite no trae pgcrypto: se quita la línea y se usa un gen_random_bytes() equivalente (definido abajo)
const leer = (f) => fs.readFileSync(SQL + "/" + f, "utf8").replace(/create extension if not exists pgcrypto;/gi, "");
const db = new PGlite();
let ok = 0, mal = 0;
function prueba(nombre, cond, info) { if (cond) { ok++; console.log("  ✓ " + nombre); } else { mal++; console.log("  ✗ " + nombre + (info !== undefined ? "  → " + JSON.stringify(info) : "")); } }

await db.exec(`
create role anon nologin; create role authenticated nologin;
create function public.gen_random_bytes(n int) returns bytea language sql volatile as $$ select substring(decode(md5(random()::text) || md5(random()::text), 'hex') from 1 for n) $$;
create schema auth;
create table auth.users (id uuid primary key, email text, created_at timestamptz default now(), last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated; grant select, insert, update, delete on storage.objects to authenticated;
grant execute on function storage.foldername(text) to authenticated;
`);
for (const f of ["esquema.sql", "admin.sql", "admin-v7.sql", "alimentacion.sql", "pagos.sql", "recordatorios.sql"]) await db.exec(leer(f));

console.log("Orden y repetición");
let err = null;
try { await db.exec(`drop function recordatorios_del_dia(text);`); await db.exec(leer("equipo.sql")); } catch (e) { err = e.message; }
prueba("Sin recordatorios.sql falla con mensaje claro", /recordatorios\.sql/.test(err || ""), err);
await db.exec("rollback").catch(() => {});
await db.exec(leer("recordatorios.sql"));
err = null;
try { await db.exec(leer("ajustes-equipo.sql")); } catch (e) { err = e.message; }
prueba("ajustes-equipo.sql sin equipo.sql falla con mensaje claro", /equipo\.sql/.test(err || ""), err);
await db.exec("rollback").catch(() => {});
const polAntes = (await db.query(`select tablename, policyname, qual, with_check from pg_policies where policyname not like 'p_equipo%' order by 1,2`)).rows;
await db.exec(leer("equipo.sql"));
await db.exec(leer("equipo.sql")); // segunda vez: debe ser repetible
prueba("equipo.sql corre dos veces seguidas sin error", true);
const polDespues = (await db.query(`select tablename, policyname, qual, with_check from pg_policies where policyname not like 'p_equipo%' order by 1,2`)).rows;
prueba("Ninguna regla existente cambió", JSON.stringify(polAntes) === JSON.stringify(polDespues));
const nEq = (await db.query(`select count(*)::int n from pg_policies where policyname like 'p_equipo%'`)).rows[0].n;
prueba("Reglas p_equipo_* creadas (11 tablas + 6 de archivos)", nEq === 17, nEq);
const polAntesAj = (await db.query(`select tablename, policyname, qual, with_check from pg_policies where policyname <> 'p_equipo_ent_editar' order by 1,2`)).rows;
await db.exec(leer("ajustes-equipo.sql"));
await db.exec(leer("ajustes-equipo.sql")); // segunda vez: debe ser repetible
prueba("ajustes-equipo.sql corre dos veces seguidas sin error", true);
const polDespuesAj = (await db.query(`select tablename, policyname, qual, with_check from pg_policies where policyname <> 'p_equipo_ent_editar' order by 1,2`)).rows;
prueba("ajustes-equipo.sql no cambia ninguna regla existente", JSON.stringify(polAntesAj) === JSON.stringify(polDespuesAj));
prueba("…y agrega solo p_equipo_ent_editar", (await db.query(`select count(*)::int n from pg_policies where policyname = 'p_equipo_ent_editar'`)).rows[0].n === 1);

// Datos: O = dueño (2 alumnos), M = miembro (cuenta de entrenador vacía), X = otro profe con 1 alumno, A = alumno de O
const O = "11111111-1111-4111-8111-111111111111", M = "22222222-2222-4222-8222-222222222222", X = "33333333-3333-4333-8333-333333333333", A = "44444444-4444-4444-8444-444444444444";
await db.exec(`
insert into auth.users (id, email) values ('${O}','dueno@ejemplo.com'),('${M}','miembro@ejemplo.com'),('${X}','otro@ejemplo.com'),('${A}','alumno@ejemplo.com');
insert into entrenadores (id, nombre, marca, datos_pago) values ('${O}','Dueño','Judo Club','Cuenta 123'),('${M}','Novia',''||'Pulso',null),('${X}','Otro','Otro Gym',null);
insert into clientes (id, entrenador_id, user_id, nombre, email, cobro_inicio, cobro_proximo, cobro_monto) values
  ('a0000000-0000-4000-8000-000000000001','${O}','${A}','Ana','ana@ejemplo.com', current_date - 60, current_date + 3, 600),
  ('a0000000-0000-4000-8000-000000000002','${O}',null,'Beto','beto@ejemplo.com', current_date - 60, current_date - 2, 500),
  ('b0000000-0000-4000-8000-000000000001','${X}',null,'Xavi',null, null, null, null);
`);
const token = (await db.query(`select valor from config_privada where clave='recordatorios_token'`)).rows[0].valor;

async function como(uid, fn) {
  await db.exec(`begin; set local role ${uid ? "authenticated" : "anon"}; select set_config('request.jwt.claim.sub', '${uid || ""}', true);`);
  try { return await fn(); } finally { await db.exec("rollback;").catch(() => {}); }
}
// Igual que como() pero guarda los cambios
async function comoC(uid, fn) {
  await db.exec(`begin; set local role ${uid ? "authenticated" : "anon"}; select set_config('request.jwt.claim.sub', '${uid || ""}', true);`);
  try { const r = await fn(); await db.exec("commit;"); return r; } catch (e) { await db.exec("rollback;").catch(() => {}); throw e; }
}
const q1 = async (s, p) => (await db.query(s, p)).rows;
const falla = async (fn) => { try { await fn(); return null; } catch (e) { return e.message; } };

console.log("Valores por defecto");
prueba("correos_auto = true para los profes que ya existían", (await q1(`select bool_and(correos_auto) b from entrenadores`))[0].b === true);
prueba("codigo_equipo vacío hasta abrir Equipo", (await q1(`select count(*)::int n from entrenadores where codigo_equipo is not null`))[0].n === 0);
prueba("secciones = {} (todo encendido) para los profes que ya existían", (await q1(`select bool_and(secciones = '{}'::jsonb) b from entrenadores`))[0].b === true);
prueba("secciones solo acepta un objeto", /secciones_objeto/.test((await falla(() => q1(`update entrenadores set secciones = '[]'::jsonb where id = '${O}'`))) || ""));

console.log("Antes de unirse");
prueba("M no ve los alumnos de O", (await como(M, () => q1(`select * from clientes where entrenador_id = '${O}'`))).length === 0);
const eqO = await comoC(O, () => q1(`select mi_equipo() r`));
const cod = eqO[0].r.codigo;
prueba("mi_equipo() del dueño crea el código y no tiene miembros", cod && cod.length === 12 && eqO[0].r.rol === "dueno" && eqO[0].r.miembros.length === 0, eqO[0].r);
prueba("equipo_por_codigo() funciona sin sesión (anon) y no da correos", await como(null, async () => { const r = await q1(`select * from equipo_por_codigo($1)`, [cod]); return r.length === 1 && r[0].nombre === "Dueño" && !("email" in r[0]); }));
let e1 = await como(X, () => falla(() => q1(`select unirme_al_equipo($1)`, [cod])));
prueba("X (con alumnos propios) no se puede unir: mensaje claro", /alumnos propios/.test(e1 || ""), e1);
e1 = await como(A, () => falla(() => q1(`select unirme_al_equipo($1)`, [cod])));
prueba("Un alumno no se puede unir", /cuenta es de alumno/.test(e1 || ""), e1);
e1 = await como(O, () => falla(() => q1(`select unirme_al_equipo($1)`, [cod])));
prueba("El dueño no se une a su propio equipo", /propio equipo/.test(e1 || ""), e1);
e1 = await como(M, () => falla(() => q1(`select unirme_al_equipo('abc')`)));
prueba("Código inventado: no sirve", /ya no sirve/.test(e1 || ""), e1);

console.log("Unirse y trabajar");
const un = await comoC(M, () => q1(`select unirme_al_equipo($1) r`, [cod]));
prueba("M se une; mi_equipo() dice miembro, sin correos", un[0].r.rol === "miembro" && un[0].r.entrenador_id === O && !JSON.stringify(un[0].r).includes("@"), un[0].r);
prueba("M ve los 2 alumnos de O", (await como(M, () => q1(`select * from clientes where entrenador_id = '${O}'`))).length === 2);
prueba("M NO ve los alumnos de X", (await como(M, () => q1(`select * from clientes where entrenador_id = '${X}'`))).length === 0);
prueba("M lee la fila de O (marca)", (await como(M, () => q1(`select marca from entrenadores where id = '${O}'`)))[0]?.marca === "Judo Club");
await como(M, async () => {
  const c = await q1(`insert into clientes (entrenador_id, nombre) values ('${O}','Nuevo de M') returning id`);
  prueba("M crea un alumno bajo O", c.length === 1);
  const r = await q1(`insert into rutinas (entrenador_id, nombre) values ('${O}','Rutina de M') returning id`);
  prueba("M crea una rutina bajo O", r.length === 1);
  const p = await q1(`insert into pagos (entrenador_id, cliente_id, periodo, monto) values ('${O}','a0000000-0000-4000-8000-000000000002', current_date - 2, 500) returning id`);
  prueba("M registra un pago de un alumno de O", p.length === 1);
  const u = await q1(`update clientes set cobro_proximo = current_date + 28 where id = 'a0000000-0000-4000-8000-000000000002' returning id`);
  prueba("M cambia la fecha de cobro de un alumno de O", u.length === 1);
  for (const t of ["ejercicios", "asignaciones", "sesiones", "medidas", "planes_alim", "asig_alim", "registro_alim"]) {
    const n = (await q1(`select count(*)::int n from ${t}`))[0].n; // basta con que la consulta no falle
    prueba("M puede consultar " + t, n >= 0);
  }
});
e1 = await como(M, () => falla(() => q1(`insert into pagos (entrenador_id, cliente_id, periodo) values ('${O}','b0000000-0000-4000-8000-000000000001', current_date)`)));
prueba("M no puede registrar un pago de O para un alumno de X", /row-level security/.test(e1 || ""), e1);
e1 = await como(M, () => falla(() => q1(`insert into clientes (entrenador_id, nombre) values ('${X}','intruso')`)));
prueba("M no puede crear alumnos para X", /row-level security/.test(e1 || ""), e1);

console.log("Ajustes: el miembro puede lo mismo que el dueño, menos el enlace");
await como(M, async () => {
  const u = await q1(`update entrenadores set marca = 'Judo Club 2', color = '#123456', logo_url = 'https://x/logo.jpg', datos_pago = 'Cuenta 999', correos_auto = false, secciones = '{"nutricion": false}'::jsonb where id = '${O}' returning marca, datos_pago, correos_auto, secciones`);
  prueba("M cambia marca, logo, color, datos de pago, correos, apoyo y secciones de O", u.length === 1 && u[0].marca === "Judo Club 2" && u[0].datos_pago === "Cuenta 999" && u[0].correos_auto === false && u[0].secciones.nutricion === false, u);
});
prueba("…(como() deshace: la fila de O sigue igual afuera)", (await q1(`select marca from entrenadores where id='${O}'`))[0].marca === "Judo Club");
e1 = await como(M, () => falla(() => q1(`update entrenadores set codigo_equipo = 'robado123' where id = '${O}'`)));
prueba("M no puede cambiar codigo_equipo de O (candado)", /enlace de invitación/.test(e1 || ""), e1);
e1 = await como(M, () => falla(() => q1(`update entrenadores set marca = 'Y', codigo_equipo = null where id = '${O}'`)));
prueba("M no puede borrar codigo_equipo aunque cambie otra cosa a la vez", /enlace de invitación/.test(e1 || ""), e1);
e1 = await como(M, () => falla(() => q1(`update entrenadores set id = '${M}' where id = '${O}'`)));
prueba("M no puede cambiar el id de la fila de O", !!e1, e1);
prueba("X (otro equipo) no cambia nada de O", (await como(X, () => q1(`update entrenadores set marca = 'X', datos_pago = 'x', secciones = '{"rutinas": false}'::jsonb, codigo_equipo = 'robado456' where id = '${O}' returning id`))).length === 0);
prueba("Un alumno de O no cambia nada de O", (await como(A, () => q1(`update entrenadores set marca = 'A' where id = '${O}' returning id`))).length === 0);
prueba("El dueño cambia sus secciones", (await como(O, () => q1(`update entrenadores set secciones = '{"rutinas": false}'::jsonb where id = '${O}' returning secciones`)))[0]?.secciones.rutinas === false);
prueba("El alumno lee las secciones de su profe", (await como(A, () => q1(`select secciones from entrenadores where id = '${O}'`)))[0]?.secciones !== undefined);
prueba("La fila de O sigue igual", JSON.stringify(await q1(`select datos_pago, correos_auto, codigo_equipo, marca, secciones from entrenadores where id='${O}'`)) === JSON.stringify([{ datos_pago: "Cuenta 123", correos_auto: true, codigo_equipo: cod, marca: "Judo Club", secciones: {} }]));

console.log("Lo que el miembro NO puede");
prueba("M no borra la fila de O", (await como(M, () => q1(`delete from entrenadores where id = '${O}' returning id`))).length === 0);
e1 = await como(M, () => falla(() => q1(`select * from equipo_miembros`)));
prueba("Nadie lee equipo_miembros directo por la API", /permission denied/.test(e1 || ""), e1);
e1 = await como(M, () => falla(() => q1(`delete from equipo_miembros`)));
prueba("Nadie borra equipo_miembros directo por la API", /permission denied/.test(e1 || ""), e1);
e1 = await como(M, () => falla(() => q1(`select nuevo_codigo_equipo()`)));
prueba("M no puede cambiar el código", /Solo el dueño/.test(e1 || ""), e1);
await comoC(M, () => q1(`select quitar_del_equipo('${M}')`));
prueba("M no puede quitar a nadie (quitar_del_equipo solo sirve al dueño)", (await q1(`select count(*)::int n from equipo_miembros`))[0].n === 1);
e1 = await como(X, () => falla(() => q1(`select unirme_al_equipo($1)`, [cod])));
const eqM = await como(M, () => q1(`select mi_equipo() r`));
prueba("El miembro solo ve nombre y marca del dueño", Object.keys(eqM[0].r).sort().join() === "entrenador_id,marca,nombre,rol");
const eqO2 = await como(O, () => q1(`select mi_equipo() r`));
prueba("El dueño ve nombre y correo de sus miembros", eqO2[0].r.miembros.length === 1 && eqO2[0].r.miembros[0].email === "miembro@ejemplo.com" && eqO2[0].r.miembros[0].nombre === "Novia", eqO2[0].r);
prueba("X no ve los alumnos de O", (await como(X, () => q1(`select * from clientes where entrenador_id = '${O}'`))).length === 0);
e1 = await como(X, () => falla(() => q1(`select mi_equipo_id()`)));
prueba("anon no puede usar mi_equipo()", /permission denied/.test((await como(null, () => falla(() => q1(`select mi_equipo()`)))) || ""));

console.log("Archivos");
await como(M, async () => {
  prueba("M sube una foto en la carpeta de O", (await q1(`insert into storage.objects (bucket_id, name) values ('fotos', '${O}/a0000000-0000-4000-8000-000000000001/x.jpg') returning id`)).length === 1);
  // logos y videos son públicos y no tienen regla de lectura (igual que para el dueño): se inserta sin «returning»
  prueba("M sube imagen de ejercicio en logos/O", (await db.query(`insert into storage.objects (bucket_id, name) values ('logos', '${O}/ej-1.jpg')`)).affectedRows === 1);
  prueba("M sube un video en videos/O", (await db.query(`insert into storage.objects (bucket_id, name) values ('videos', '${O}/v.mp4')`)).affectedRows === 1);
});
e1 = await como(M, () => falla(() => q1(`insert into storage.objects (bucket_id, name) values ('fotos', '${X}/b/x.jpg')`)));
prueba("M no sube fotos en la carpeta de X", /row-level security/.test(e1 || ""), e1);
e1 = await como(M, () => falla(() => q1(`insert into storage.objects (bucket_id, name) values ('fotos', 'no-es-uuid/x.jpg')`)));
prueba("Ruta rara: se rechaza sin romper", /row-level security/.test(e1 || ""), e1);

console.log("Correos (recordatorios_del_dia)");
await db.exec(`update clientes set cobro_proximo = current_date - 2 where id = 'a0000000-0000-4000-8000-000000000002'`);
let rd = (await como(null, () => q1(`select recordatorios_del_dia($1) r`, [token])))[0].r;
prueba("Encendido: Ana en alumnos y O en profes", rd.alumnos.some((a) => a.nombre === "Ana") && rd.profes.some((p) => p.entrenador_id === O), rd);
prueba("Misma forma de salida (llaves)", Object.keys(rd).sort().join() === "alumnos,hoy,profes" && Object.keys(rd.alumnos[0]).sort().join() === "cliente_id,cobro_monto,cobro_proximo,datos_pago,email,marca,nombre,profe,profe_email");
await comoC(O, () => q1(`update entrenadores set correos_auto = false where id = '${O}' returning id`));
prueba("El dueño sí puede apagar sus correos", (await q1(`select correos_auto from entrenadores where id='${O}'`))[0].correos_auto === false);
rd = (await como(null, () => q1(`select recordatorios_del_dia($1) r`, [token])))[0].r;
prueba("Apagado: nadie de O en alumnos ni en profes", !rd.alumnos.some((a) => a.marca === "Judo Club") && !rd.profes.some((p) => p.entrenador_id === O), rd);
e1 = await como(null, () => falla(() => q1(`select recordatorios_del_dia('mala')`)));
prueba("Clave equivocada sigue rechazada", /Clave no válida/.test(e1 || ""), e1);
await db.exec(`update entrenadores set correos_auto = true where id='${O}'`);

console.log("Código nuevo, salir y quitar");
const cod2 = (await comoC(O, () => q1(`select nuevo_codigo_equipo() c`)))[0].c;
prueba("Código nuevo distinto", cod2 && cod2 !== cod);
prueba("El código viejo ya no muestra el equipo", (await como(null, () => q1(`select * from equipo_por_codigo($1)`, [cod]))).length === 0);
await comoC(M, () => q1(`select salir_del_equipo()`));
prueba("M sale: ya no ve los alumnos de O", (await como(M, () => q1(`select * from clientes where entrenador_id = '${O}'`))).length === 0);
e1 = await como(M, () => falla(() => q1(`select unirme_al_equipo($1)`, [cod])));
prueba("M no vuelve a entrar con el enlace viejo", /ya no sirve/.test(e1 || ""), e1);
await comoC(M, () => q1(`select unirme_al_equipo($1)`, [cod2]));
prueba("M vuelve a entrar con el enlace nuevo", (await como(M, () => q1(`select * from clientes where entrenador_id = '${O}'`))).length === 2); // los cambios de «Unirse y trabajar» se deshicieron (como() revierte)
await comoC(X, () => q1(`select quitar_del_equipo('${M}')`));
prueba("X no puede quitar a M del equipo de O", (await q1(`select count(*)::int n from equipo_miembros`))[0].n === 1);
await comoC(O, () => q1(`select quitar_del_equipo('${M}')`));
prueba("O quita a M", (await q1(`select count(*)::int n from equipo_miembros`))[0].n === 0);
prueba("…y M ya no ve los alumnos de O", (await como(M, () => q1(`select * from clientes where entrenador_id = '${O}'`))).length === 0);
prueba("Los alumnos siguen leyendo su ficha (mi_cliente)", (await como(A, () => q1(`select * from mi_cliente()`)))[0]?.nombre === "Ana");

console.log(`\n${ok} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
