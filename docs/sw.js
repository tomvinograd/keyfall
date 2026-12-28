// Keeps the game's own files on the device, so it opens at once and with no network. Downloaded songs are kept by app.js, not here.
// A change to the game = a new number here and in app.js (VERSION).
const CACHE = 'keyfall-6', FILES = ['./', 'style.css', 'demo.js', 'game.js', 'rubik-latin.woff2', 'rubik-hebrew.woff2', 'app.js', 'analyze.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' }))))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('keyfall-') && k !== CACHE) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', (e) => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return; e.respondWith(caches.open(CACHE).then((c) => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(async (r) => r || fetch(e.request))); });
