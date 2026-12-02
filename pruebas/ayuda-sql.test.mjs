// Prueba OPCIONAL de supabase/ayuda.sql y plan/PRUEBA-AYUDA.sql en un Postgres local (PGlite), sin tocar la base real.
// No es parte de las pruebas obligatorias (esas no usan dependencias). Para correrla:
//   1) en una carpeta fuera del repo:  npm install @electric-sql/pglite@0.2.17
//   2) desde la raíz del repo:          PGLITE=<esa carpeta> node pruebas/ayuda-sql.test.mjs
// Imita lo básico de Supabase: roles anon/authenticated, auth.users + auth.uid() (igual que el de Supabase:
// lee request.jwt.claim.sub o request.jwt.claims), storage.objects + storage.foldername().
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
const { PGlite } = await import(process.env.PGLITE ? pathToFileURL(path.join(process.env.PGLITE, "node_modules/@electric-sql/pglite/dist/index.js")).href : "@electric-sql/pglite");
const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), "utf8").replace(/create extension if not exists pgcrypto;/gi, "");
const db = new PGlite();
let ok = 0, mal = 0;
function prueba(nombre, cond, info) { if (cond) { ok++; console.log("  ✓ " + nombre); } else { mal++; console.log("  ✗ " + nombre + (info !== undefined ? "  → " + JSON.stringify(info) : "")); } }

await db.exec(`
create role anon nologin; create role authenticated nologin;
create function public.gen_random_bytes(n int) returns bytea language sql volatile as $$ select substring(decode(md5(random()::text) || md5(random()::text), 'hex') from 1 for n) $$;
create schema auth;
create table auth.users (id uuid primary key, email text, created_at timestamptz default now(), last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated; grant select, insert, update, delete on storage.objects to authenticated;
grant execute on function storage.foldername(text) to authenticated;
`);
for (const f of ["esquema.sql", "admin.sql", "admin-v7.sql", "alimentacion.sql", "pagos.sql", "recordatorios.sql"]) await db.exec(leer("supabase/" + f));

console.log("Orden y repetición");
let err = null;
try { await db.exec(leer("supabase/ayuda.sql")); } catch (e) { err = e.message; }
prueba("Sin equipo.sql falla con mensaje claro", /equipo\.sql/.test(err || ""), err);
await db.exec("rollback").catch(() => {});
prueba("…y no dejó nada a medias", (await db.query(`select to_regclass('public.solicitudes_ayuda') t`)).rows[0].t === null);
await db.exec(leer("supabase/equipo.sql"));
const polAntes = (await db.query(`select tablename, policyname, qual, with_check from pg_policies where tablename <> 'solicitudes_ayuda' order by 1,2`)).rows;
await db.exec(leer("supabase/ayuda.sql"));
await db.exec(leer("supabase/ayuda.sql")); // segunda vez: debe ser repetible
prueba("ayuda.sql corre dos veces seguidas sin error", true);
const polDespues = (await db.query(`select tablename, policyname, qual, with_check from pg_policies where tablename <> 'solicitudes_ayuda' order by 1,2`)).rows;
prueba("Ninguna regla de otras tablas cambió", JSON.stringify(polAntes) === JSON.stringify(polDespues));
const pols = (await db.query(`select policyname from pg_policies where tablename = 'solicitudes_ayuda' order by 1`)).rows.map((r) => r.policyname);
prueba("Solo las 4 reglas p_ayuda_* y ninguna de admin", pols.join() === "p_ayuda_cli_crear,p_ayuda_cli_ver,p_ayuda_ent_atender,p_ayuda_ent_ver", pols);
prueba("ayuda_activa apagado por defecto", (await db.query(`select column_default d from information_schema.columns where table_name='entrenadores' and column_name='ayuda_activa'`)).rows[0].d === "false");

// Volver a correr admin-v7.sql (por mantenimiento) no debe agregar regla de admin a esta tabla
await db.exec(leer("supabase/admin-v7.sql"));
prueba("admin-v7.sql no le pone regla de admin a solicitudes_ayuda", (await db.query(`select count(*)::int n from pg_policies where tablename='solicitudes_ayuda' and policyname like 'p_admin%'`)).rows[0].n === 0);

console.log("Sin sesión (anon)");
await db.exec(`begin; set local role anon;`);
err = null; try { await db.query(`select * from solicitudes_ayuda`); } catch (e) { err = e.message; }
await db.exec("rollback;").catch(() => {});
prueba("anon no puede leer la tabla", /permission denied/.test(err || ""), err);

console.log("plan/PRUEBA-AYUDA.sql (la que corre Miguel)");
const usuariosAntes = (await db.query(`select count(*)::int n from auth.users`)).rows[0].n;
const r = await db.exec(leer("plan/PRUEBA-AYUDA.sql"));
const filas = r[r.length - 1].rows;
filas.forEach((f) => console.log("     " + f.n + ". " + f.caso + " → " + f.resultado));
prueba("Cubre los 5 casos del prompt y 7 extra (12 filas)", filas.length === 12, filas.length);
prueba("Todas las filas dicen «sí» o «no (bien)»", filas.every((f) => f.resultado === "sí" || f.resultado === "no (bien)"));
prueba("No dejó datos de prueba", (await db.query(`select count(*)::int n from solicitudes_ayuda`)).rows[0].n === 0 &&
  (await db.query(`select count(*)::int n from auth.users`)).rows[0].n === usuariosAntes &&
  (await db.query(`select count(*)::int n from entrenadores where nombre like 'Prueba %'`)).rows[0].n === 0);
prueba("Se puede correr dos veces", (await db.exec(leer("plan/PRUEBA-AYUDA.sql"))).pop().rows.every((f) => f.resultado === "sí" || f.resultado === "no (bien)"));

// Contraprueba: si una regla se afloja, la prueba de Miguel lo detecta
await db.exec(`create policy p_floja on solicitudes_ayuda for select to authenticated using (true)`);
const flojas = (await db.exec(leer("plan/PRUEBA-AYUDA.sql"))).pop().rows.filter((f) => /MAL/.test(f.resultado));
prueba("Con una regla floja, la prueba marca «MAL»", flojas.length >= 2, flojas);
await db.exec(`drop policy p_floja on solicitudes_ayuda`);

console.log(`\n${ok} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
