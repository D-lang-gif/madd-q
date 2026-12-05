/* MADD-Q · service worker: guarda la pantalla de acceso y la app cifrada para abrir sin red. */
const CACHE = 'maddq-v8.0.0';
const ASSETS = ['./', 'index.html', 'css/app.css', 'css/futuro.css', 'css/login.css', 'js/nodes.js', 'js/login.js', 'app.enc', 'manifest.webmanifest',
  'assets/img/sello_160.png', 'assets/img/sello_septimo_angel.png', 'assets/icons/icon-192.png', 'assets/icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('maddq-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return r; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(h => h || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
