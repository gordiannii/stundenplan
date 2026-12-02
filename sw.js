// Service Worker: erst das Netz (mit Nachfrage am Cache vorbei), offline der gespeicherte Stand.
// Relative Pfade: läuft unter gordiannii.github.io/stundenplan/ genauso wie unter einer eigenen Domain.

const CACHE = 'stundenplan-v1';
const SHELL = ['./', 'index.html', 'app.js', 'plan.js', 'share.js', 'styles.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // Alle Seitenaufrufe (auch mit #p=…) sind dieselbe Seite
  const key = req.mode === 'navigate' ? 'index.html' : req;
  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(key, copy));
        }
        return res;
      })
      .catch(() => caches.match(key).then((hit) => hit ?? caches.match('index.html'))),
  );
});
