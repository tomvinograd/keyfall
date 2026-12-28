// Keeps the game's own files on the device, so it opens at once and with no network. Downloaded songs are kept by app.js, not here.
// A change to the game = a new number here and in app.js (VERSION).
const CACHE = 'keyfall-21', FILES = ['./', 'style.css', 'demo.js', 'game.js', 'rubik-latin.woff2', 'rubik-hebrew.woff2', 'app.js', 'edit.js', 'analyze.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' }))))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('keyfall-') && k !== CACHE) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', (e) => { const u = new URL(e.request.url); if (e.request.method === 'POST' && u.origin === location.origin && u.pathname.endsWith('/share')) { e.respondWith(shared(e.request)); return; } if (e.request.method !== 'GET' || u.origin !== location.origin) return; e.respondWith(caches.open(CACHE).then((c) => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(async (r) => r || fetch(e.request))); });
// The phone's Share menu sends a music file or a link here. The file waits in a cache until the page takes it (app.js).
async function shared(request) {
  let q = '';
  try {
    const f = await request.formData(), file = f.getAll('file').find((x) => x && x.size);
    if (file) { const c = await caches.open('share-in'); await c.put('song', new Response(file, { headers: { 'x-name': encodeURIComponent(file.name || 'Song') } })); q = '?shared=1'; }
    else q = '?' + new URLSearchParams(['title', 'text', 'url'].map((k) => [k, f.get(k) || '']));
  } catch { q = '?shared=1'; }
  return Response.redirect(new URL('./' + q, self.registration.scope), 303);
}
