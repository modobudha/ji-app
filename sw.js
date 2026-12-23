// Primero la red (así llegan las mejoras) y, sin conexión, la copia guardada.
const CACHE = 'aita-v28';
const FILES = ['./', 'index.html', 'app.css', 'font.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/logo.svg', ...['semana', 'calendario', 'bici', 'compra', 'cocina', 'baile', 'casa'].map((n) => `icons/s/${n}.svg`),
  'js/app.js', 'js/core.js', 'js/logic.js', 'js/view-bici.js', 'js/view-casa.js', 'js/strava.js', 'js/salsa.js', 'js/compra.js', 'js/view-compra.js', 'js/cocina.js', 'js/view-cocina.js', 'js/view-inicio.js', 'js/view-sesiones.js', 'js/view-grabar.js', 'js/view-carnet.js', 'js/view-pide.js', 'js/guide.js', 'js/dictate.js', 'js/view-apunta.js', 'js/profile.js',
  ...['bici', 'tiempo', 'calendario', 'cesta', 'casa', 'baile', 'cielo-sol', 'cielo-nubes', 'cielo-lluvia', 'cielo-guardia'].map((n) => `art/${n}.svg`), 'icons/s/tiempo.svg', 'icons/s/ajustes.svg', 'icons/s/pide.svg', 'art/salir.svg', 'art/cocina.svg', 'icons/maskable-192.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  // Solo las nuestras: en github.io el origen se comparte con otros proyectos.
  .then((keys) => Promise.all(keys.filter((k) => k.startsWith('aita-') && k !== CACHE).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
// Lo compartido desde WhatsApp se aparta y la app lo recoge al abrirse.
async function receive(request) {
  try {
    const form = await request.formData();
    const file = form.get('audio');
    const text = [form.get('text'), form.get('title')].find((t) => typeof t === 'string' && t.trim());
    const box = await caches.open('compartido');
    if (file?.size) {
      const ext = file.name.split('.').pop().toLowerCase();
      const type = file.type.startsWith('audio/') ? file.type : (['opus', 'ogg'].includes(ext) ? 'audio/ogg' : ext === 'm4a' ? 'audio/m4a' : 'application/octet-stream');
      await box.put('./pendiente', new Response(file, { headers: { 'content-type': type } }));
    } else if (text) {
      await box.put('./pendiente', new Response(text, { headers: { 'content-type': 'text/plain;charset=utf-8' } }));
    }
  } catch { /* la app se abre igual y se puede elegir el archivo a mano */ }
  return Response.redirect('./?compartido', 303);
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.origin === location.origin && url.pathname.endsWith('/compartir')) return e.respondWith(receive(e.request));
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // no-cache: GitHub Pages deja reutilizar 10 minutos; así se pregunta siempre si ha cambiado.
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then((r) => {
    if (r.ok && !url.search) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true }))));
});
