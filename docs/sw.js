// Keeps the game's own files on the device, so it opens at once and with no network. Downloaded songs are kept by app.js, not here.
// A change to the game = a new number here and in app.js (VERSION).
const CACHE = 'keyfall-38', FILES = ['./', 'style.css', 'demo.js', 'game.js', 'scene.js', 'unbounded.woff2', 'rubik-latin.woff2', 'rubik-hebrew.woff2', 'app.js', 'edit.js', 'practice.js', 'goals.js', 'dare.js', 'analyze.js', 'manifest.webmanifest', 'icon2-192.png'];
// Made for a bad connection: a file that arrived stays, so the next try goes on from there; each file is tried a few times;
// pictures and fonts are taken from the version before. So a changed picture or font needs a new file name.
const SAME = /\.(woff2|png)$/;
async function get(c, f) {
  if (await c.match(f)) return;
  if (SAME.test(f)) { const old = await caches.match(f); if (old) return c.put(f, old); }
  for (let n = 1; ; n++) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 45000);
    try {
      const r = await fetch(new Request(f, { cache: 'reload' }), { signal: stop.signal }); if (!r.ok) throw new Error(f + ' ' + r.status); const body = await r.blob();
      if (f === 'app.js' && !(await body.text()).includes('VERSION = ' + CACHE.slice(8) + ',')) throw new Error('app.js is still the old one');
      return await c.put(f, new Response(body, { headers: { 'content-type': r.headers.get('content-type') || '' } }));
    } catch (e) { if (n > 3) throw e; await new Promise((z) => setTimeout(z, n * 1500)); } finally { clearTimeout(t); }
  }
}
self.addEventListener('install', (e) => e.waitUntil((async () => { const c = await caches.open(CACHE); let done = 0;
  const tell = async () => { for (const w of await self.clients.matchAll({ includeUncontrolled: true })) w.postMessage({ update: done / FILES.length }); };   // for the loading bar in app.js
  const all = await Promise.allSettled(FILES.map(async (f) => { await get(c, f); done++; await tell(); })), no = all.find((x) => x.status === 'rejected'); if (no) throw no.reason; await self.skipWaiting(); })()));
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
