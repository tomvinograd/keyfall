// What a game looks like: a dark stage that the song lights. Its cover and colour are the room, its sound moves the line,
// and every tile is glass with a light inside. The light is the place for a Perfect, and it fits the slot on the line.
'use strict';
const FACE = 'Unbounded, Rubik, system-ui, sans-serif', PAD = 22, CAP = 96, LANE = [-22, -7, 8, 23];   // each column is a little warmer than the one before
const hsl = (h, s, l, a = 1) => `hsl(${h} ${s}% ${l}% / ${a})`, light = (h) => 58 + 8 * Math.cos((h - 250) * Math.PI / 180);   // blue needs more light than yellow to look as bright
const dusk = (h) => { h = ((h % 360) + 360) % 360; return h - 62 * Math.max(0, 1 - Math.abs(h - 42) / 62); };   // the dark behind a warm colour is plum: dark orange would be brown
const shade = (h, k) => { h = ((h % 360) + 360) % 360; return h + (dusk(h) - h) * k; };
const past = (at, ms, now) => Math.min(1, (now - at) / ms), soft = (p) => 1 - (1 - p) ** 3;
let art = null, words = new Map();   // pictures that are drawn once and then only copied: glow is slow to draw
if (document.fonts) document.fonts.load('700 30px Unbounded').then(() => words.clear(), () => {});

function plate(w, h, paint, d = Math.min(2, devicePixelRatio || 1)) {
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w * d)); c.height = Math.max(1, Math.ceil(h * d)); const g = c.getContext('2d'); g.scale(d, d); paint(g, d); return Object.assign(c, { w, h, d });
}
const round = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, Math.max(0, h), Math.max(0, Math.min(r, w / 2, h / 2))); };
const halo = (g, d, color, blur) => { g.shadowColor = color; g.shadowBlur = blur * d; };

function tilePlate(h, how) {   // how: 'glass', 'lit' (a swipe has it, or it was just hit), 'gone' (missed)
  const ww = W / 4 * 0.7, th = tileH(), bh = band(), l = light(h), r = 13;
  return plate(ww + 2 * PAD, th + 2 * PAD, (g, d) => {
    const body = g.createLinearGradient(0, PAD, 0, PAD + th);
    if (how === 'gone') { g.fillStyle = 'rgba(255,90,90,.13)'; round(g, PAD, PAD, ww, th, r); g.fill(); g.strokeStyle = 'rgba(255,120,115,.5)'; g.lineWidth = 1.5; g.stroke(); return; }
    if (how === 'lit') { body.addColorStop(0, hsl(h, 95, l + 12)); body.addColorStop(0.5, hsl(h, 100, 90)); body.addColorStop(1, hsl(h, 95, l + 12)); }
    else { body.addColorStop(0, hsl(shade(h, 0.7), 62, l - 29)); body.addColorStop(0.5, hsl(h + 4, 86, l)); body.addColorStop(1, hsl(shade(h, 0.7), 66, l - 31)); }
    halo(g, d, hsl(h, 95, l, how === 'lit' ? 0.95 : 0.5), how === 'lit' ? 20 : 15); g.fillStyle = body; round(g, PAD, PAD, ww, th, r); g.fill(); g.shadowBlur = 0;
    const rim = g.createLinearGradient(0, PAD, 0, PAD + th); rim.addColorStop(0, hsl(h, 100, 86, 0.75)); rim.addColorStop(0.5, hsl(h, 100, 84, 0.25)); rim.addColorStop(1, hsl(h, 100, 80, 0.3)); g.strokeStyle = rim; g.lineWidth = 1.5; round(g, PAD + 0.75, PAD + 0.75, ww - 1.5, th - 1.5, r); g.stroke();
    const y = PAD + (th - bh) / 2, lamp = g.createLinearGradient(0, y, 0, y + bh); lamp.addColorStop(0, hsl(h + 4, 100, 84)); lamp.addColorStop(0.5, '#fff'); lamp.addColorStop(1, hsl(h + 4, 100, 84));   // the light: a lamp behind the glass, with a clear edge
    halo(g, d, hsl(h + 4, 100, 78, 0.9), 12); g.fillStyle = lamp; round(g, PAD + 7, y, ww - 14, bh, 11); g.fill();
  });
}
function arrowPlate(h, way) {   // a flick tile: its side is the tip of an arrow
  const ww = W / 4 * 0.7, th = tileH(), bh = band(), l = light(h), tip = W / 4 * 0.24, r = Math.min(12, th / 3), m = PAD + th / 2, reach = Math.min(th / 2, 46);
  return plate(ww + 2 * PAD, th + 2 * PAD, (g, d) => {
    if (way < 0) { g.translate(ww + 2 * PAD, 0); g.scale(-1, 1); } const L = PAD - 2, R = PAD + ww - 6;
    const path = () => { g.beginPath(); g.moveTo(L + r, PAD); g.lineTo(R - r, PAD); g.quadraticCurveTo(R, PAD, R, PAD + r); g.lineTo(R, m - reach + Math.min(r, reach / 2)); g.lineTo(R + tip - 2, m - 3); g.quadraticCurveTo(R + tip + 1, m, R + tip - 2, m + 3); g.lineTo(R, m + reach - Math.min(r, reach / 2)); g.lineTo(R, PAD + th - r); g.quadraticCurveTo(R, PAD + th, R - r, PAD + th); g.lineTo(L + r, PAD + th); g.quadraticCurveTo(L, PAD + th, L, PAD + th - r); g.lineTo(L, PAD + r); g.quadraticCurveTo(L, PAD, L + r, PAD); g.closePath(); };
    const body = g.createLinearGradient(L, 0, R + tip, 0); body.addColorStop(0, hsl(shade(h, 0.7), 70, l - 26)); body.addColorStop(1, hsl(h + 14, 96, l + 14));
    halo(g, d, hsl(h + 8, 95, l + 6, 0.75), 15); g.fillStyle = body; path(); g.fill(); g.shadowBlur = 0; g.strokeStyle = hsl(h, 100, 90, 0.9); g.lineWidth = 2; g.stroke();
    const y = m - bh / 2, lamp = g.createLinearGradient(0, y, 0, y + bh); lamp.addColorStop(0, hsl(h + 4, 100, 84)); lamp.addColorStop(0.5, '#fff'); lamp.addColorStop(1, hsl(h + 4, 100, 84)); halo(g, d, hsl(h + 4, 100, 78, 0.9), 12); g.fillStyle = lamp; round(g, PAD + 7, y, ww - 14, bh, 11); g.fill(); g.shadowBlur = 0;
    const q = Math.min(8, bh / 2 - 2.5); if (q > 3) { g.strokeStyle = hsl(h, 80, 26); g.lineWidth = 3.5; g.lineCap = g.lineJoin = 'round'; for (const k of [-1, 1]) { const x = PAD + ww / 2 + k * q * 0.75; g.beginPath(); g.moveTo(x - q / 2, m - q); g.lineTo(x + q / 2, m); g.lineTo(x - q / 2, m + q); g.stroke(); } }
  });
}
function ribbonPlate(h, held) {   // the tail of a long tile: ends of 20, the middle is stretched
  const ww = W / 4 * 0.7, l = light(h);
  return plate(ww + 2 * PAD, 60 + 2 * PAD, (g, d) => {
    if (held) halo(g, d, hsl(h, 95, l, 0.8), 16); g.fillStyle = hsl(h, held ? 90 : 72, held ? l + 6 : l - 10, held ? 0.72 : 0.42); round(g, PAD, PAD, ww, 60, 13); g.fill(); g.shadowBlur = 0;
    g.strokeStyle = hsl(h, 100, 84, held ? 0.9 : 0.42); g.lineWidth = 1.5; round(g, PAD + 0.75, PAD + 0.75, ww - 1.5, 58.5, 13); g.stroke();
    halo(g, d, hsl(h, 100, 80, 0.9), 6); g.fillStyle = hsl(h, 100, held ? 97 : 88, held ? 1 : 0.8); round(g, PAD + ww / 2 - 1.75, PAD + 13, 3.5, 47, 2); g.fill();
  });
}
const dotPlate = (h, size = 24) => plate(size, size, (g) => { g.scale(size / 24, size / 24); const b = g.createRadialGradient(12, 12, 0, 12, 12, 12); b.addColorStop(0, '#fff'); b.addColorStop(0.25, hsl(h, 100, 84, 0.95)); b.addColorStop(0.5, hsl(h, 100, 66, 0.3)); b.addColorStop(1, hsl(h, 100, 60, 0)); g.fillStyle = b; g.fillRect(0, 0, 24, 24); });

const SMALL = 0.25;   // soft light is mixed on a canvas a quarter of the size and enlarged once: layer after layer over the whole screen is slow
let dim = null;
function room(h) {
  h = dusk(h);
  return plate(W, H, (g) => {
    const b = g.createLinearGradient(0, 0, 0, H); b.addColorStop(0, hsl(h - 14, 52, 7)); b.addColorStop(0.6, hsl(h + 6, 56, 13)); b.addColorStop(1, hsl(h + 26, 62, 17)); g.fillStyle = b; g.fillRect(0, 0, W, H);
    if (G.cover) { const s = Math.max(W, H) * 1.05; g.globalAlpha = 0.5; g.imageSmoothingQuality = 'high'; g.drawImage(G.cover, (W - s) / 2, (H - s) / 2, s, s); g.globalAlpha = 1; const k = g.createLinearGradient(0, 0, 0, H); k.addColorStop(0, hsl(h - 14, 52, 6, 0.8)); k.addColorStop(0.5, hsl(h, 55, 9, 0.52)); k.addColorStop(1, hsl(h + 26, 60, 12, 0.62)); g.fillStyle = k; g.fillRect(0, 0, W, H); }
  }, SMALL);
}
function* painting(h, key) {   // one picture at a time
  const A = { key, cover: G.cover, h, sky: room(h), glass: [], lit: [], tail: [], held: [], arrow: { 1: [], [-1]: [] }, dot: [], dust: [dotPlate(h, 5), dotPlate(h + 10, 9)] }; yield;
  for (const x of LANE) { A.glass.push(tilePlate(h + x, 'glass')); yield; A.lit.push(tilePlate(h + x, 'lit')); yield; A.tail.push(ribbonPlate(h + x)); A.held.push(ribbonPlate(h + x, true)); A.dot.push(dotPlate(h + x)); const c = A.dot.length - 1; if (c < 3) A.arrow[1][c] = arrowPlate(h + x, 1); if (c) A.arrow[-1][c] = arrowPlate(h + x, -1); yield; }
  A.gone = tilePlate(h, 'gone'); A.gold = dotPlate(46);
  A.top = plate(W, CAP, (g) => { g.drawImage(A.sky, 0, 0, W, H); g.globalCompositeOperation = 'destination-in'; const m = g.createLinearGradient(0, 0, 0, CAP); m.addColorStop(0.62, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = m; g.fillRect(0, 0, W, CAP); });   // tiles come out from under the score
  A.sun = plate(128, 128, (g) => { const b = g.createRadialGradient(64, 64, 0, 64, 64, 64); b.addColorStop(0, hsl(shade(h + 22, 0.55), 95, 62, 0.75)); b.addColorStop(0.35, hsl(shade(h + 14, 0.7), 90, 52, 0.34)); b.addColorStop(1, hsl(shade(h, 0.8), 90, 45, 0)); g.fillStyle = b; g.fillRect(0, 0, 128, 128); }, 1);
  return A;
}
let next = null;
function pictures(h) {   // a new size: all at once. A new colour or cover: one picture in each frame, and the old ones until all are ready
  h = Math.round(h / 3) * 3; const size = [W, H, tileH().toFixed(1), band().toFixed(1)].join(), key = size + '/' + h; if (art && art.key === key && art.cover === G.cover) return art;
  if (!art || !G.run || !art.key.startsWith(size + '/')) { const p = painting(h, key); let r; while (!(r = p.next()).done); next = null; return (art = r.value); }
  if (!next || next.key !== key || next.cover !== G.cover) next = { key, cover: G.cover, p: painting(h, key) }; const r = next.p.next(); if (r.done) { art = r.value; next = null; } return art;
}
function dress(url) {   // the song's cover becomes the room: made very small and then large again, so it is only light and colour
  G.cover = null; for (const k in SAID) SAID[k](); ['25', '50', '100'].forEach(number); ['in a row', 'Double points', 'Every tile!'].forEach(praise);   // the words are drawn before the song starts
  if (!url) return; const me = G.mine, i = new Image(); i.crossOrigin = 'anonymous';
  i.onload = () => { if (G.mine !== me) return; let c = i; for (const s of [96, 24, 8, 16, 32, 64]) { const from = c; c = plate(s, s, (g) => { g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, s, s); }, 1); } G.cover = c; }; i.src = url;
}

// ---- the sound right now: its low notes, straight from the song, at the moment the player hears
const LOW = new Float32Array(256);
function listen(t, dt) {
  let e = 0; const x = G.wave, at = Math.floor(t * G.rate) - 1024;
  if (!x || at < 0 || at + 2048 >= x.length || !G.run) LOW.fill(0); else { const k = 1 - Math.exp(-2 * Math.PI * 160 * 8 / G.rate); let s = x[at]; for (let i = 0; i < 256; i++) { s += (x[at + i * 8] - s) * k; LOW[i] = s; e += s * s; } e = Math.sqrt(e / 256); }
  G.loud = Math.max(0.02, e, (G.loud || 0) * Math.exp(-dt / 12)); G.beat = Math.max(e / G.loud, (G.beat || 0) * Math.exp(-dt * 7));
}

// ---- what a hit sets off
function burst(i, n, c, e) {
  const at = performance.now(); G.fx = G.fx.filter((f) => f.c !== c); G.fx.push({ c, i, e, at, y: H * LINE + Math.max(-0.2, Math.min(0.2, e)) * speed() });
  if (i === 3) { G.hurt = at; return; } G.pluck = 1; G.pop = at; buzz([14, 10, 8][i]); if (G.combo === 25 || G.combo === 50 || (G.combo && G.combo % 100 === 0)) G.mark = { at, big: String(G.combo), text: G.combo === 50 ? 'Double points' : 'in a row' };
  if (!calm) sparks(c, i ? 6 : 13, i === 0, G.fx.at(-1).y);
}
function sparks(c, n, gold, y, wide = 0.55) {
  const w = W / 4; for (let k = 0; k < n && G.bits.length < 170; k++) { const a = -Math.PI * (0.08 + 0.84 * Math.random()), v = 90 + 330 * Math.random() ** 1.6; G.bits.push({ x: (c + 0.5 + (Math.random() - 0.5) * wide) * w, y, vx: Math.cos(a) * v * 0.75, vy: Math.sin(a) * v, r: 7 + Math.random() * 15, life: 0.35 + Math.random() * 0.4, age: 0, c: gold && k % 2 ? 4 : Math.round(c) }); }
}
function turned(n, t) {   // a slide went over to the next column, and the finger with it
  const at = performance.now(), x = wayOf(n, t); G.pluck = 1; G.pop = at; buzz(12); G.rings = [...G.rings.filter((q) => at - q.at < 400), { x, at }]; if (!calm) sparks(x, 11, true, H * LINE, 0.4);
}
function flew(n) {   // the tile flies off the way the finger went
  const at = performance.now(); G.pluck = 1; G.pop = at; buzz(16); G.fly = [...G.fly.filter((q) => at - q.at < 400), { c: n.c, way: n.flick, at }]; if (calm) return;
  const w = W / 4; for (let k = 0; k < 14 && G.bits.length < 170; k++) G.bits.push({ x: (n.c + 0.5 + Math.random() * 0.4 * n.flick) * w, y: H * LINE + (Math.random() - 0.5) * 40, vx: n.flick * (160 + 420 * Math.random()), vy: -140 * Math.random(), r: 8 + Math.random() * 13, life: 0.3 + Math.random() * 0.35, age: 0, c: k % 2 ? 4 : n.c });
}
const buzz = (ms) => { if (G.buzz && navigator.vibrate) try { navigator.vibrate(ms); } catch {} };
const DUST = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random() }));

function word(text, size, color, glow) {
  const key = text + size + color; let p = words.get(key); if (p) return p; if (words.size > 60) words.clear();
  const font = `700 ${size}px ${FACE}`, m = document.createElement('canvas').getContext('2d'); m.font = font; const w = m.measureText(text).width + 60;
  p = plate(w, size + 50, (g, d) => { g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; halo(g, d, 'rgba(4,6,14,.9)', 14); g.fillText(text, w / 2, size / 2 + 25); g.fillText(text, w / 2, size / 2 + 25); if (glow) { halo(g, d, glow, 16); g.fillText(text, w / 2, size / 2 + 25); } }); words.set(key, p); return p;
}

const SAID = { Perfect: () => word('Perfect', 25, '#fff3cf', 'rgba(255,190,80,.8)'), Great: () => word('Great', 22, '#fff'), Good: () => word('Good', 22, '#fff'), Miss: () => word('Miss', 22, '#ff9d94'), Early: () => word('Early', 13, '#dfe6f2'), Late: () => word('Late', 13, '#dfe6f2') };
const number = (n) => word(n, 58, '#fff', 'rgba(255,255,255,.6)'), praise = (t) => word(t, 19, '#fff3cf', 'rgba(255,190,80,.7)');

// the light in a column: on while a finger is there (a swipe takes it along), then it fades
const glow = (c, now) => (G.held[c] || touched(c) ? 0.8 : Math.max(0, 1 - (now - G.flash[c]) / 220));
let drawn = 0;
function slide(g, A, n, t, y, line, th, put) {   // a ribbon that bends into other columns; at each bend a light shows where to
  const w = W / 4, ww = w * 0.7, on = n.hit === 1, end = n.t + n.len, from = on ? Math.max(t, n.t) : n.t, X = (s) => (wayOf(n, s) + 0.5) * w, top = y(end) - Math.max(0, th / 2 - ww / 2), stops = [[y(n.t), A.h + LANE[n.c]], ...n.path.map(([d, c]) => [y(n.t + d), A.h + LANE[c]])];
  if (from >= end) return; const line2 = () => { g.beginPath(); g.moveTo(X(from), y(from)); n.path.forEach(([d], k) => { const h = half(n, k); for (let i = 0; i <= 16; i++) { const s = n.t + d - h + 2 * h * i / 16; if (s > from) g.lineTo(X(s), y(s)); } }); g.lineTo(X(end), y(end)); g.lineTo(X(end), top); };
  const low = stops[0][0], high = Math.min(top, low - 1), paint = (f) => { const b = g.createLinearGradient(0, low, 0, high); let was = stops[0][1]; for (const [yy, hue] of stops) { const p = (low - yy) / (low - high); b.addColorStop(Math.max(0, Math.min(1, p - 0.03)), f(was)); b.addColorStop(Math.max(0, Math.min(1, p + 0.03)), f(hue)); was = hue; } return b; };
  g.save(); if (on) { g.beginPath(); g.rect(0, 0, W, line); g.clip(); } g.lineCap = g.lineJoin = 'round'; g.globalAlpha = n.hit >= 2 ? 0.3 : on && n.off ? 0.55 : 1;
  line2(); if (on && !n.off) { g.globalAlpha = 0.25; g.lineWidth = ww + 16; g.strokeStyle = paint((h) => hsl(h, 95, light(h))); g.stroke(); g.globalAlpha = 1; }
  g.lineWidth = ww; g.strokeStyle = paint((h) => hsl(h, on ? 100 : 78, light(h) + (on ? 22 : 4))); g.stroke(); g.lineWidth = ww - 3; g.strokeStyle = paint((h) => hsl(h, on ? 86 : 64, light(h) - (on ? 4 : 32))); g.stroke();
  g.lineWidth = 3.5; g.strokeStyle = on ? '#fff' : paint((h) => hsl(h, 100, 88)); g.stroke();
  if (n.hit < 2) n.path.forEach(([d, c], k) => { if (on && k < n.turn) return; const s = n.t + d, x = X(s), yy = y(s), way = Math.sign(c - (k ? n.path[k - 1][1] : n.c)); if (yy < -30) return; g.globalAlpha = 1; put(A.dot[c], x, yy, 2.6); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, yy, 14, 0, 7); g.fill(); g.strokeStyle = hsl(A.h + LANE[c], 80, 24); g.lineWidth = 3.5; g.beginPath(); g.moveTo(x - 3 * way, yy - 6); g.lineTo(x + 3.5 * way, yy); g.lineTo(x - 3 * way, yy + 6); g.stroke(); });
  g.restore();
}
function draw(t) {
  const g = g2, now = performance.now(), dt = Math.min(0.05, Math.max(0, (now - drawn) / 1000)), line = H * LINE, w = W / 4, v = speed(), th = tileH(), bh = band(), ww = w * 0.7, y = (s) => line - (s - t) * v; drawn = now; listen(t, dt);
  const A = pictures((G.hue ?? 200) + 55 * Math.max(0, Math.min(1, t / G.dur))), put = (p, x, yy, k = 1, kx = k) => (k === 1 && kx === 1 ? g.drawImage(p, Math.round((x - p.w / 2) * p.d) / p.d, Math.round((yy - p.h / 2) * p.d) / p.d, p.width / p.d, p.height / p.d) : g.drawImage(p, x - p.w * kx / 2, yy - p.h * k / 2, p.w * kx, p.h * k)), beat = calm ? 0.3 : G.beat, add = (on) => (g.globalCompositeOperation = on ? 'lighter' : 'source-over');
  G.heat += (Math.min(G.combo, 50) / 50 - G.heat) * Math.min(1, dt * 2.5); G.pluck *= Math.exp(-dt * 6);
  // the light behind the line breathes with the song, and grows while you hit tile after tile
  if (!dim || dim.w !== W || dim.h !== H) dim = plate(W, H, () => {}, SMALL);
  const m2 = dim.getContext('2d'); m2.globalCompositeOperation = 'source-over'; m2.globalAlpha = 1; m2.drawImage(A.sky, 0, 0, W, H); m2.globalCompositeOperation = 'lighter';
  m2.globalAlpha = Math.min(1, 0.32 + 0.3 * beat + 0.38 * G.heat); const sw = W * (1.9 + 0.25 * beat), sh = H * (0.62 + 0.1 * beat + 0.3 * G.heat); m2.drawImage(A.sun, (W - sw) / 2, line - sh / 2, sw, sh);
  for (let c = 0; c < 4; c++) { const f = glow(c, now); if (f > 0) { const k = A.h + LANE[c], b = m2.createLinearGradient(0, H * 0.12, 0, H); b.addColorStop(0, hsl(k, 95, 60, 0)); b.addColorStop(0.42, hsl(k, 95, 62, 0.12)); b.addColorStop((LINE - 0.12) / 0.88, hsl(k, 95, 68, 0.5)); b.addColorStop(1, hsl(k, 95, 60, 0)); m2.globalAlpha = f; m2.fillStyle = b; m2.fillRect(c * w, H * 0.12, w, H * 0.88); } }
  add(false); g.globalAlpha = 1; g.drawImage(dim, 0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,.075)'; for (let c = 1; c < 4; c++) g.fillRect(c * w - 0.5, CAP, 1, H - CAP); add(true);
  for (const p of DUST) { if (!calm && G.run) { p.y += dt * (0.03 + 0.11 * p.z) * (0.5 + 1.2 * beat + G.heat); if (p.y > 1.02) { p.y = -0.02; p.x = Math.random(); } } g.globalAlpha = (0.1 + 0.3 * p.z) * (0.5 + 0.5 * beat); put(A.dust[p.z > 0.6 ? 1 : 0], p.x * W, p.y * H); }
  add(false);
  // tiles in a row: a large number at the back, under the tiles
  if (G.combo < G.seen && G.seen > 9) G.lost = { n: G.seen, at: now }; G.seen = G.combo; g.textAlign = 'center'; g.textBaseline = 'middle';
  const back = (n, size, a, yy, color) => { g.font = `700 ${size}px ${FACE}`; g.globalAlpha = a; g.fillStyle = color; g.fillText(n, W / 2, yy); }, big = Math.min(118, W * 0.29), pop = calm ? 0 : 1 - past(G.pop, 200, now);
  const marked = G.mark && G.mark.big && now - G.mark.at < 1100; if (G.combo > 4) { if (!marked) back(String(G.combo), big * (1 + 0.09 * pop) * (G.combo > 999 ? 0.75 : 1), 0.17 + 0.22 * pop + 0.08 * G.heat, H * 0.31, hsl(A.h + 10, 90, 86)); } else if (G.lost && now - G.lost.at < 480) { const p = past(G.lost.at, 480, now); back(String(G.lost.n), big, 0.3 * (1 - p), H * 0.31 + (calm ? 0 : 46 * p * p), '#ff9d94'); }
  g.textBaseline = 'alphabetic';
  // the line: a string that swings with the song's low notes, and more when a tile is hit
  const hurt = 1 - past(G.hurt, 380, now), swing = calm || !G.run ? 0 : (2.5 + 8 * beat + 13 * G.pluck) * (1 - 0.9 * hurt); let z = 0; while (z < 64 && !(LOW[z] <= 0 && LOW[z + 1] > 0)) z++; if (z === 64) z = 0;
  const string = (width, color, k) => { g.beginPath(); let px = 0, py = line; g.moveTo(0, line); for (let i = 1; i <= 49; i++) { const s = LOW[z + i * 3] / G.loud || Math.sin(i * 0.7 + now / 40) * G.pluck * 0.5, a = Math.max(0, Math.sin(Math.PI * i / 48)) ** 0.6 * swing * k * Math.max(-1.3, Math.min(1.3, s)) || 0, x = i / 48 * W; g.quadraticCurveTo(px, py, (px + x) / 2, (py + line + a) / 2); px = x; py = line + a; } g.lineWidth = width; g.strokeStyle = color; g.stroke(); };
  add(true); g.globalAlpha = 1; g.lineJoin = 'round'; if (swing) { string(2.5, hsl(A.h + 16, 100, 80, 0.75), 1); string(1.5, hsl(A.h - 30, 100, 76, 0.4), -0.6); }
  g.fillStyle = hsl(A.h + 14, 95, 70, 0.22); g.fillRect(0, line - 5, W, 10); add(false); g.fillStyle = hurt > 0 ? `rgba(255,${255 - 110 * hurt},${255 - 115 * hurt},.95)` : 'rgba(255,255,255,.95)'; g.fillRect(0, line - 1.25, W, 2.5);

  for (let i = Math.max(0, G.first - 12); i < G.notes.length; i++) {
    const n = G.notes[i], b = y(n.t) + th / 2, a = y(n.t + n.len) - th / 2; if (b < -40) break; if (a > H + PAD || b < 0) continue; const x = (n.c + 0.5) * w; g.globalAlpha = 1;
    if (n.path) { if (n.hit === 2 && n.held === 1) continue; slide(g, A, n, t, y, line, th, put); g.globalAlpha = 1; if (!n.hit) put(A[n.swiped ? 'lit' : 'glass'][n.c], x, y(n.t)); else if (n.hit === 3) put(A.gone, x, y(n.t)); continue; }
    if (n.len) {
      if (n.hit === 2 && n.held === 1) continue; const on = n.hit === 1, low = on ? Math.min(b, line) : y(n.t), p = on ? A.held[n.c] : A.tail[n.c], tall = low - a; if (n.hit >= 2) g.globalAlpha = 0.35;
      if (tall > 0) { const e = Math.min(20, tall / 2), d = p.d, W2 = p.w * d, X = x - p.w / 2; g.drawImage(p, 0, 0, W2, (PAD + 20) * d, X, a - PAD, p.w, PAD + e); if (tall > 40) g.drawImage(p, 0, (PAD + 24) * d, W2, 12 * d, X, a + 20, p.w, tall - (on ? 20 : 20)); }
      if (!n.hit) put(A[n.swiped ? 'lit' : 'glass'][n.c], x, y(n.t)); else if (n.hit === 3) put(A.gone, x, y(n.t));
    } else if (n.hit !== 1) { if (n.flick && !n.hit && !calm) { const p = (now / 700) % 1; g.globalAlpha = 0.8 * Math.sin(Math.PI * p); g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = g.lineJoin = 'round'; const e = x + n.flick * (w * 0.58 + 13 * p), m = b - th / 2; g.beginPath(); g.moveTo(e - 4 * n.flick, m - 8); g.lineTo(e + 4 * n.flick, m); g.lineTo(e - 4 * n.flick, m + 8); g.stroke(); g.lineCap = 'butt'; g.globalAlpha = 1; } put(n.hit === 3 ? A.gone : n.flick ? A.arrow[n.flick][n.c] : n.swiped ? A.lit[n.c] : A.glass[n.c], x, b - th / 2); }
  }
  // the slots: the light of a tile fits in
  const sh2 = Math.max(16, bh) + 8, last = [0, 1, 2, 3].map((c) => G.fx.find((f) => f.c === c));
  for (let c = 0; c < 4; c++) { const f = last[c], k = f && f.i < 3 && !calm ? 1 - past(f.at, 190, now) : 0, on = touched(c) || G.held[c]; g.globalAlpha = 0.5 + 0.5 * Math.max(k, on ? 0.6 : 0); g.strokeStyle = '#fff'; g.lineWidth = 1.75 + 1.5 * k; round(g, c * w + (w - ww) / 2 + 1.5 - 5 * k, line - sh2 / 2 - 3 * k, ww - 3 + 10 * k, sh2 + 6 * k, 14); g.stroke(); if (on || k) { g.globalAlpha = 0.16 + 0.3 * k; g.fillStyle = '#fff'; g.fill(); } }

  // hits
  add(true);
  for (const f of G.fx) { if (f.i === 3) continue; const p = past(f.at, 340, now), x = (f.c + 0.5) * w; if (p < 1) { g.globalAlpha = (1 - p) ** 2 * (f.i || G.held[f.c] ? 0.55 : 0.9); put(A.lit[f.c], x, f.y, 1 + (calm ? 0 : 0.12 * soft(p)), 1 + (calm ? 0 : 0.42 * soft(p))); }
    if (f.i === 0 && !calm && p < 1) { const s = soft(p); g.globalAlpha = 0.8 * (1 - p); g.lineWidth = 3 * (1 - p) + 0.5; g.strokeStyle = hsl(A.h + LANE[f.c], 100, 82); round(g, x - ww / 2 - 46 * s, line - sh2 / 2 - 46 * s, ww + 92 * s, sh2 + 92 * s, 10 + 34 * s); g.stroke(); g.globalAlpha = 0.75 * (1 - p); g.fillStyle = '#fff'; const q = W * s; for (const k of [-1, 1]) { const e = g.createLinearGradient(x + k * q, 0, x + k * Math.max(0, q - 90), 0); e.addColorStop(0, 'rgba(255,255,255,1)'); e.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = e; g.fillRect(Math.min(x + k * q, x + k * Math.max(0, q - 90)), line - 2.5, Math.min(90, q), 5); } } }
  for (const q of G.fly) { const p = past(q.at, 320, now); if (p < 1) for (const k of [0, 1, 2]) { g.globalAlpha = (1 - p) * [0.95, 0.45, 0.2][k]; put(A.arrow[q.way][q.c], (q.c + 0.5) * w + q.way * w * (calm ? 0 : Math.max(0, 2.1 * soft(p) - 0.32 * k)), line); } }
  for (const q of G.rings) { const p = past(q.at, 380, now); if (p < 1 && !calm) { const s = soft(p); g.globalAlpha = 0.9 * (1 - p); g.lineWidth = 4 * (1 - p) + 0.5; g.strokeStyle = hsl(A.h + 10, 100, 84); g.beginPath(); g.arc((q.x + 0.5) * w, line, 18 + 62 * s, 0, 7); g.stroke(); } }
  for (const n of G.ride) { const c = wayOf(n, t), k = calm ? 1 : 1 + 0.25 * beat; g.globalAlpha = n.off ? 0.35 : 0.95; put(A.dot[Math.round(c)], (c + 0.5) * w, line, 4 * k); if (!calm && G.run && !n.off && Math.random() < dt * 45) sparks(c, 1, Math.random() < 0.4, line, 0.4); }
  G.held.forEach((n, c) => { if (!n) return; const k = calm ? 1 : 1 + 0.25 * beat; g.globalAlpha = 0.9; put(A.dot[c], (c + 0.5) * w, line, 2.8 * k, 4 * k); if (!calm && G.run && Math.random() < dt * 34) sparks(c, 1, Math.random() < 0.4, line, 0.6); });
  G.bits = G.bits.filter((p) => (p.age += dt) < p.life); for (const p of G.bits) { p.vy += 620 * dt; p.vx *= 1 - 1.5 * dt; p.x += p.vx * dt; p.y += p.vy * dt; g.globalAlpha = 1 - (p.age / p.life) ** 2; const q = p.c === 4 ? A.gold : A.dot[p.c]; g.drawImage(q, p.x - p.r / 2, p.y - p.r / 2, p.r, p.r); }
  if (G.mark && !calm) { const p = past(G.mark.at, 700, now); if (p < 1) { const top = line - (line + 260) * soft(p), b = g.createLinearGradient(0, top, 0, top + 260); b.addColorStop(0, hsl(A.h + 20, 100, 80, 0)); b.addColorStop(0.25, hsl(A.h + 20, 100, 82, 0.6)); b.addColorStop(1, hsl(A.h, 95, 60, 0)); g.globalAlpha = 1 - p; g.fillStyle = b; g.fillRect(0, top, W, 260); } }
  add(false); g.globalAlpha = 1; g.drawImage(A.top, 0, 0, W, CAP);

  G.fx = G.fx.filter((f) => now - f.at < 450); const f = G.fx.at(-1), at = H * 0.31 + big * 0.5 + 22, m = G.mark && past(G.mark.at, 1100, now);
  const say = (p, yy, a, k) => { g.globalAlpha = Math.max(0, Math.min(1, a)); put(p, W / 2, yy, k); };
  if (m && m < 1) { const k = calm ? 1 : 1 + 0.35 * (1 - past(G.mark.at, 160, now)); if (G.mark.big) say(number(G.mark.big), H * 0.31, 3 - 3 * m, k); say(praise(G.mark.text), at, 3 - 3 * m, k); }
  else if (f) { const p = past(f.at, 450, now), k = calm ? 1 : 1 + 0.22 * Math.max(0, 1 - p * 5); say(SAID[f.i === 3 ? 'Miss' : HIT[f.i][2]](), at, 2.5 - 2.5 * p, k); if (f.i === 1 || f.i === 2) say(SAID[f.e < 0 ? 'Early' : 'Late'](), at + 24, 2.5 - 2.5 * p, 1); }
  g.globalAlpha = 1;
  const s = G.score - G.shown; if (s) { G.shown = calm || Math.abs(s) < 3 ? G.score : Math.round(G.shown + s * Math.min(1, dt * 14 + 0.08)); el('score').textContent = G.shown.toLocaleString('en'); }   // the score runs up
}
