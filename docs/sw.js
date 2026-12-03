/* Pulso · funciona como app instalada. Red primero; si no hay conexión, usa la copia guardada. */
var VERSION = "pulso-20261203k";
var BASE = ["./", "index.html", "css/estilos.css?v=20261203k", "js/config.js?v=20261203k", "js/db.js?v=20261203k", "js/ui.js?v=20261203k", "js/cobros.js?v=20261203k",
  "js/entrenador.js?v=20261203k", "js/cliente.js?v=20261203k", "js/alimentacion.js?v=20261203k", "js/app.js?v=20261203k", "js/pulido.js?v=20261203k", "datos/ejercicios.json", "datos/plantillas-alimentacion.json", "datos/recetario.json", "datos/plantillas-rutinas.json", "manifest.webmanifest", "iconos/icono-192.png", "iconos/icono-180.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(BASE); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return; // Supabase y CDNs van directo
  if (u.searchParams.has("_")) return; // revisión de versión nueva (index.html?_=…): no se guarda una copia por cada revisión
  e.respondWith(fetch(e.request).then(function (r) {
    if (r.ok) { var copia = r.clone(); caches.open(VERSION).then(function (c) { c.put(e.request, copia); }); }
    return r;
  }).catch(function () { return caches.match(e.request).then(function (m) { return m || caches.match("index.html"); }); }));
});
