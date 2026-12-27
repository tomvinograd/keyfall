// The real game in a browser. PW=<folder of playwright-core> node tests/browser.js [play | late | link | offline | safari]; with nothing: all, side by side
const http = require('http'), fs = require('fs'), path = require('path'), only = process.argv[2], OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
if (!only) { for (const a of ['play', 'late', 'link', 'offline', 'safari']) require('child_process').execFile(process.execPath, [__filename, a], { timeout: 100000 }, (e, out, err) => { console.log('== ' + a + '\n' + out + err); if (e) process.exitCode = 1; }); return; }
const { chromium, webkit } = require(process.env.PW || 'playwright-core'), SITE = path.join(__dirname, '..', 'docs');
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const serve = () => new Promise((ok) => { const s = http.createServer((q, r) => { let p = q.url.split('?')[0]; if (p.endsWith('/')) p += 'index.html'; fs.readFile(path.join(SITE, p), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(p)] || 'text/plain' }); r.end(e ? '' : d); }); }).listen(0, () => ok({ url: `http://localhost:${s.address().port}/`, close: () => { s.closeAllConnections(); s.close(); } })); });
let bad = 0; const check = (t, ok, x = '') => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + t + '  ' + x); };
const phone = { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const LINK = 'https://open.spotify.com/intl-he/track/4uLU6hMCjMI75M1A2tKUQC?si=abc';
function wav(sec) {   // the game's own tune, cut short, as a music file
  const { demoTune } = require('../docs/demo.js'), d = demoTune(), n = sec * d.rate, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(d.rate, 24); b.writeUInt32LE(d.rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(d.x[i] * 32000), 44 + i * 2); return b;
}
// a robot: real touch events on the canvas, each tile `late` seconds after its time
const robot = (late, skip = 0) => { window.bot = (() => { const did = new Set(), ups = []; let id = 10; const ev = (k, c, i) => document.getElementById('board').dispatchEvent(new PointerEvent(k, { bubbles: true, cancelable: true, pointerId: i, clientX: (c + 0.5) * innerWidth / 4, clientY: 500 })); return setInterval(() => { if (!G.run) return; const t = timeAt(performance.now()); G.notes.forEach((n, i) => { if (!did.has(i) && t >= n.t + late) { did.add(i); if (skip && i % skip === 0) return; const p = id++; ev('pointerdown', n.c, p); ups.push([n.t + (n.len || 0.05) + late, n.c, p]); } }); for (let i = ups.length; i--;) if (t >= ups[i][0]) { ev('pointerup', ups[i][1], ups[i][2]); ups.splice(i, 1); } }, 4); })(); };
const ready = (p) => p.waitForFunction(() => !document.getElementById('play').disabled || (!document.getElementById('songMsg').hidden && !/…$/.test(document.getElementById('songMsg').textContent)), null, { timeout: 30000 });
const fits = (p) => p.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth);

(async () => {
  const srv = await serve(), b = only === 'safari' ? await webkit.launch(process.env.WEBKIT ? { executablePath: process.env.WEBKIT } : {}) : await chromium.launch({ channel: 'chrome', headless: true }), c = await b.newContext(phone), p = await c.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (/Content Security|Refused/.test(m.text()) && !(only === 'safari' && /apply a stylesheet/.test(m.text()))) errs.push(m.text()); });
  const shot = (n) => p.screenshot({ path: path.join(OUT, `${only}-${n}.png`) }), $ = (f, a) => p.evaluate(f, a), end = () => p.waitForFunction(() => document.body.dataset.screen === 'end', null, { timeout: 40000 });
  p.on('console', (m) => { if (/^covers/.test(m.text())) console.log('     ' + m.text()); });
  if (only === 'safari') await p.addInitScript(() => {   // Playwright's WebKit on Windows has no Web Audio: a silent stand-in with a clock, giving the game's own tune
    if (window.AudioContext) return; const buf = (d) => ({ duration: d.x.length / d.rate, getChannelData: () => d.x }), node = () => ({ connect() {}, disconnect() {}, start() {}, stop() {} });
    window.AudioContext = class { constructor() { this.t = 0; this.r = null; } get currentTime() { return this.t + (this.r ? (performance.now() - this.r) / 1000 : 0); } async resume() { this.r ??= performance.now(); } async suspend() { this.t = this.currentTime; this.r = null; } createBufferSource() { return node(); } async decodeAudioData(b) { if (b.byteLength < 100000) throw new Error('no clip'); return buf(demoTune()); } };
    window.OfflineAudioContext = class { createBufferSource() { const n = node(); Object.defineProperty(n, 'buffer', { set: (b) => (this.b = b) }); return n; } async startRendering() { return this.b; } };
  });
  await p.goto(srv.url);
  if (only === 'play') {
    await shot('home'); check('home fits the phone', await fits(p));
    await p.setInputFiles('#file', { name: 'My_tune.wav', mimeType: 'audio/wav', buffer: wav(12) }); await ready(p); await shot('song'); check('a music file becomes tiles; Play is on screen', await fits(p) && !(await $(() => document.getElementById('play').disabled)));
    await p.click('[data-l=normal]'); await p.click('#play'); await $(robot, 0); await p.waitForTimeout(5200); await shot('game');
    await p.click('#pause'); const t1 = await $(() => ctx.currentTime); await p.waitForTimeout(400); check('pause stops the sound', Math.abs((await $(() => ctx.currentTime)) - t1) < 0.05); await shot('paused'); await p.click('#resume'); await end();
    const r = await $(() => ({ tally: G.tally, score: G.score, share: G.base / G.max, n: G.notes.length })); await shot('end'); check('taps on time: all Perfect, 3 stars', r.tally[0] >= r.n - 2 && r.tally[3] === 0 && r.share > 0.95, JSON.stringify(r)); check('the result fits the phone', await fits(p)); await p.click('#done'); await p.waitForTimeout(300);
    await p.reload(); check('the song and its best score are kept', await $((n) => document.querySelector('#songs li').innerText.includes(n), r.score.toLocaleString('en'))); await p.click('#songs li button'); await ready(p); check('the kept file opens again', !(await $(() => document.getElementById('play').disabled)));
  }
  if (only === 'late') {
    await p.setInputFiles('#file', { name: 'My_tune.wav', mimeType: 'audio/wav', buffer: wav(12) }); await ready(p); await p.click('[data-l=normal]'); await p.click('#play'); await $(robot, 0.06); await end(); const s = await $(() => ({ tally: G.tally, score: G.score, n: G.notes.length, share: G.base / G.max, offer: !document.getElementById('late').hidden, text: document.getElementById('late').innerText })); await shot('late');
    check('60 ms late: Great, fewer points, offers to fix the timing', s.tally[1] >= s.n - 3 && s.share < 0.8 && s.offer, JSON.stringify(s));
    await p.click('#late button'); check('the fix is about 60 ms', await $(() => Math.abs(S.offset - 60) < 15), await $(() => S.offset + ''));
    await $(() => { clearInterval(bot); S.offset = 0; }); await p.click('#again'); await end();
    check('no taps: 0 points, all missed', await $(() => G.score === 0 && G.tally[3] === G.notes.length));
  }
  if (only === 'link' || only === 'safari') {
    await p.fill('#q', LINK); await p.click('#find button'); await p.waitForFunction(() => document.body.dataset.screen === 'found' || !/…$/.test(document.getElementById('homeMsg').textContent), null, { timeout: 30000 }); await p.waitForTimeout(600); await shot('found');
    const top = await $(() => document.querySelector('#hits li')?.innerText.replace(/\n/g, ' | ')); check('the Spotify link finds the song', /Never Gonna Give You Up/.test(top) && /Rick Astley/.test(top) && /Your link/.test(top), top + ' ' + await $(() => document.getElementById('homeMsg').textContent));
    await p.click('#hits li button'); await ready(p); await p.waitForTimeout(500); await shot('song'); const m = await $(() => cur.maps && { bpm: 0, n: Object.values(cur.maps).map((x) => x.length), dur: cur.buf.duration }); check('its clip becomes tiles', m && m.n[0] > 20 && m.n[2] > m.n[0], JSON.stringify(m) + await $(() => document.getElementById('songMsg').textContent));
    if (m) { await p.click('#play'); await $(robot, 0); await p.waitForTimeout(6000); await shot('game'); const g = await $(() => ({ t: G.tally, s: G.score })); check('it plays', g.s > 300 && g.t[3] === 0, JSON.stringify(g)); }
  }
  if (only === 'link') {
    await p.goBack(); check('back during a game pauses it', await $(() => at() === 'game' && !document.getElementById('paused').hidden)); await p.click('#quit'); await p.waitForFunction(() => at() === 'home');
    await p.goto(srv.url + '?text=' + encodeURIComponent('עומר אדם')); await p.waitForFunction(() => at() === 'found', null, { timeout: 30000 }); check('Hebrew search, and text shared to the app', await $(() => document.querySelectorAll('#hits li').length > 5), await $(() => document.querySelector('#hits li').innerText.replace(/\n/g, ' | '))); await p.waitForTimeout(500); await shot('hebrew');
    await p.click('#found .back'); await p.waitForFunction(() => at() === 'home'); await p.fill('#q', 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M'); await p.click('#find button'); check('a playlist link is explained', await $(() => /playlist/.test(document.getElementById('homeMsg').textContent)));
    await p.fill('#q', 'https://open.spotify.com/track/0000000000000000000000'); await p.click('#find button'); await p.waitForFunction(() => /did not recognise/.test(document.getElementById('homeMsg').textContent), null, { timeout: 15000 }).then(() => check('an unknown link is explained', true), () => check('an unknown link is explained', false));
  }
  if (only === 'offline') {
    await $(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller); const cdp = await c.newCDPSession(p), inst = await cdp.send('Page.getInstallabilityErrors'); check('can be installed', inst.installabilityErrors.every((e) => e.errorId === 'in-incognito'), JSON.stringify(inst.installabilityErrors));
    srv.close(); await c.setOffline(true); await p.reload(); await p.click('#songs li button'); await ready(p); check('offline: opens, and First Keys can be played', !(await $(() => document.getElementById('play').disabled))); await p.click('#play'); await $(robot, 0); await p.waitForTimeout(5000); check('offline: it plays', await $(() => G.score > 0)); await shot('game');
    await p.click('#pause'); await p.click('#quit'); await p.waitForFunction(() => at() === 'home'); await p.fill('#q', 'hello'); await p.click('#find button'); await p.waitForTimeout(500); check('offline search says so', await $(() => /offline|Check the connection/.test(document.getElementById('homeMsg').textContent)), await $(() => navigator.onLine + ' ' + document.getElementById('homeMsg').textContent));
  }
  check('no page errors', !errs.length, errs.join(' ; ')); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL ' + e.message.slice(0, 600)); process.exit(1); });
