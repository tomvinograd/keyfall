// The site for the app's tests, with a stand-in for a Newgrounds song page. node serve.js  (adb reverse tcp:8123 tcp:8123, and 8124)
const http = require('http'), fs = require('fs'), path = require('path'), D = path.join(__dirname, '../../docs'), { demoTune } = require('../../docs/demo.js');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const d = demoTune(), n = 30 * d.rate, w = Buffer.alloc(44 + n * 2); w.write('RIFF', 0); w.writeUInt32LE(36 + n * 2, 4); w.write('WAVEfmt ', 8); w.writeUInt32LE(16, 16); w.writeUInt16LE(1, 20); w.writeUInt16LE(1, 22); w.writeUInt32LE(d.rate, 24); w.writeUInt32LE(d.rate * 2, 28); w.writeUInt16LE(2, 32); w.writeUInt16LE(16, 34); w.write('data', 36); w.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) w.writeInt16LE(Math.round((d.x[i % d.x.length] || 0) * 32000), 44 + i * 2);
const answer = (q, r) => {
  const p = q.url.split('?')[0];
  if (p.startsWith('/stand-in/')) {
    if (p.endsWith('/page')) { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<meta name=viewport content="width=device-width"><h1>Aqua Regia</h1><a id=ok href=get>Download</a> <a id=html href=wall>Wall</a> <a id=zip href=zip>Zip</a>'); }
    if (p.endsWith('/get')) { r.writeHead(302, { location: '/stand-in/899197_Aqua-Regia.mp3?f1' }); return r.end(); }
    if (p.endsWith('.mp3')) { r.writeHead(200, { 'content-type': 'audio/mpeg', 'content-disposition': 'attachment; filename="899197_Aqua-Regia.mp3"', 'content-length': w.length }); let i = 0; const go = () => { if (i >= w.length) return r.end(); r.write(w.subarray(i, i += 1 << 16)); setTimeout(go, 100); }; return go(); }   // slow, to see it work in the background
    if (p.endsWith('/zip')) { r.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': 'attachment; filename="a.zip"' }); return r.end('x'); }
  }
  fs.readFile(path.join(D, p === '/' ? 'index.html' : p), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(p === '/' ? '.html' : p)] || (p === '/' ? 'text/html' : 'text/plain') }); r.end(b || ''); });
};
for (const port of [8123, 8124]) http.createServer(answer).listen(port, '127.0.0.1');   // 8124 = the stand-in, an address of its own
