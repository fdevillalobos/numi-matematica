// Funciona sin internet: guarda todos los archivos de la app.
const VERSION = 'numi-v7';
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/styles.css', './css/repaso.css', './css/panel.css',
  './js/app.js', './js/engine.js', './js/store.js', './js/game.js', './js/visuals.js',
  './js/ui.js', './js/fx.js', './js/sound.js', './js/voice.js', './js/data.js', './js/ink.js', './js/balloons.js',
  './js/camino.js', './js/cuentas.js', './js/diagnose.js', './js/log.js', './js/migrar.js', './js/model.js', './js/pistas.js', './js/informe.js', './js/repaso.js', './js/pasaporte.js', './js/premio.js', './js/panel.js', './js/panel-datos.js',
  './icons/icon.svg', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && !k.startsWith('numi-voz-')).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Voz grabada: la app manda la lista de clips y se guardan de a poco para usarlos sin internet.
// Cada versión de la voz va en su propio cache; al cambiar, se borra la anterior.
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'voz') return;
  const name = `numi-voz-${e.data.version}`;
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('numi-voz-') && k !== name) await caches.delete(k);
    const cache = await caches.open(name);
    const have = new Set((await cache.keys()).map((r) => r.url));
    const todo = e.data.files.map((f) => new URL(f, self.registration.scope).href).filter((u) => !have.has(u));
    for (let i = 0; i < todo.length; i += 20) await cache.addAll(todo.slice(i, i + 20)).catch(() => {});
  })());
});

const isClip = (url) => url.pathname.includes('/audio/voz/') && url.searchParams.has('v');

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  // Clips: guardado primero (no cambian: la versión va en la URL).
  if (isClip(url)) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(`numi-voz-${url.searchParams.get('v')}`).then((c) => c.put(e.request, copy)); }
      return res;
    })));
    return;
  }
  // Lo demás: red primero (para recibir mejoras), y si no hay internet, lo guardado.
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
