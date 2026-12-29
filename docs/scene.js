// What a game looks like: a dark, calm stage; flat tiles in the song's one colour. The white mark in a tile is the place for a
// Perfect, and it fits the slot on the line. Colour and movement are kept for what the player does.
'use strict';
const FACE = 'Archivo, Heebo, system-ui, sans-serif', PAD = 4, CAP = 92, GROUND = '#101114', R = 8;
function ok(l, c, h, a = 1) {   // a colour by how bright it looks (OKLCH), so every song's colour has the same weight
  h *= Math.PI / 180; const x = c * Math.cos(h), y = c * Math.sin(h), L = (l + 0.3963377774 * x + 0.2158037573 * y) ** 3, M = (l - 0.1055613458 * x - 0.0638541728 * y) ** 3, S = (l - 0.0894841775 * x - 1.291485548 * y) ** 3;
  const v = [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S].map((q) => { q = Math.max(0, Math.min(1, q)); return Math.round(255 * (q > 0.0031308 ? 1.055 * q ** (1 / 2.4) - 0.055 : 12.92 * q)); });
  return `rgb(${v.join(' ')} / ${a})`;
}
const INKS = [[28, 0.16], [62, 0.13], [150, 0.11], [190, 0.1], [240, 0.13], [264, 0.17], [296, 0.16], [358, 0.16]];   // coral, amber, green, teal, sky, blue, violet, rose
function inks(h) {   // a song's colours
  const [q, c] = INKS[Math.floor((((h % 360) + 360) % 360) / 45)]; return { tile: ok(0.63, c, q), pressed: ok(0.8, c * 0.7, q), tail: ok(0.4, c * 0.62, q), held: ok(0.56, c, q), soft: (a) => ok(0.6, c, q, a), song: ok(0.76, c * 0.85, q), mark: ok(0.965, c * 0.14, q), deep: ok(0.32, c * 0.42, q), mid: ok(0.48, c * 0.66, q) };
}
const past = (at, ms, now) => Math.min(1, (now - at) / ms), soft = (p) => 1 - (1 - p) ** 3;
let art = null, words = new Map();   // pictures that are drawn once and then only copied
if (document.fonts) document.fonts.load(`700 30px ${FACE}`).then(() => words.clear(), () => {});

function plate(w, h, paint, d = Math.min(2, devicePixelRatio || 1)) {
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w * d)); c.height = Math.max(1, Math.ceil(h * d)); const g = c.getContext('2d'); g.scale(d, d); paint(g, d); return Object.assign(c, { w, h, d });
}
const round = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, Math.max(0, h), Math.max(0, Math.min(r, w / 2, h / 2))); };
const fill = (g, color, x, y, w, h, r) => { g.fillStyle = color; round(g, x, y, w, h, r); g.fill(); };
const chevron = (g, x, y, way, q) => { g.beginPath(); g.moveTo(x - q / 2 * way, y - q); g.lineTo(x + q / 2 * way, y); g.lineTo(x - q / 2 * way, y + q); g.stroke(); };

function pictures(h) {
  const key = [W, H, tileH().toFixed(1), band().toFixed(1), h].join(); if (art && art.key === key) return art;
  const C = inks(h), ww = W / 4 * 0.72, th = tileH(), bh = band(), mark = (g) => fill(g, C.mark, PAD + 7, PAD + (th - bh) / 2, ww - 14, bh, 5);
  const tile = (color, m) => plate(ww + 2 * PAD, th + 2 * PAD, (g) => { fill(g, color, PAD, PAD, ww, th, R); if (m) mark(g); });
  const arrow = (way) => {   // a flick tile: its side is the tip of an arrow
    const tip = W / 4 * 0.2, m = th / 2, reach = Math.min(m - 2, 40), q = Math.min(7, bh / 2 - 2.5);
    return plate(ww + 2 * PAD + 2 * tip, th + 2 * PAD, (g) => {
      g.translate(PAD + tip, PAD); if (way < 0) { g.translate(ww, 0); g.scale(-1, 1); } g.fillStyle = C.pressed; g.beginPath(); g.moveTo(ww - R, m - reach); g.lineTo(ww + tip - 3, m - 3); g.quadraticCurveTo(ww + tip, m, ww + tip - 3, m + 3); g.lineTo(ww - R, m + reach); g.fill(); fill(g, C.tile, 0, 0, ww, th, R);
      fill(g, C.mark, 7, m - bh / 2, ww - 14, bh, 5); if (q > 2.5) { g.strokeStyle = GROUND; g.lineWidth = 2.75; g.lineCap = g.lineJoin = 'round'; chevron(g, ww / 2 - q * 0.8, m, 1, q); chevron(g, ww / 2 + q * 0.8, m, 1, q); }
    });
  };
  art = { key, C, ww, glass: tile(C.tile, true), lit: tile(C.pressed, true), flash: tile(C.pressed), gone: tile('rgb(255 116 104 / .3)'), arrow: { 1: arrow(1), [-1]: arrow(-1) } };
  art.top = plate(W, CAP, (g) => { const m = g.createLinearGradient(0, 0, 0, CAP); m.addColorStop(0.7, GROUND); m.addColorStop(1, 'rgb(16 17 20 / 0)'); g.fillStyle = m; g.fillRect(0, 0, W, CAP); });   // tiles come out from under the score
  art.light = plate(W, H, (g) => { const y = H * LINE, b = g.createLinearGradient(0, y - H * 0.5, 0, H); b.addColorStop(0, C.soft(0)); b.addColorStop(0.5 / (1.5 - LINE), C.soft(0.42)); b.addColorStop(1, C.soft(0)); g.fillStyle = b; g.fillRect(0, y - H * 0.5, W, H); }, 0.25);
  art.beam = plate(W / 4, H, (g) => { const y = H * LINE, b = g.createLinearGradient(0, y - H * 0.55, 0, y); b.addColorStop(0, C.soft(0)); b.addColorStop(1, C.soft(0.5)); g.fillStyle = b; g.fillRect(0, y - H * 0.55, W / 4, H * 0.55); }, 0.5);
  return art;
}
function dress() { for (const k in SAID) SAID[k](); ['25', '50', '100'].forEach(number); ['in a row', 'Double points', 'Every tile!'].forEach(praise); }   // the words are drawn before the song starts

// ---- the sound right now: how strong its low notes are, straight from the song, at the moment the player hears
function listen(t, dt) {
  let e = 0; const x = G.wave, at = Math.floor(t * G.rate) - 1024;
  if (x && at >= 0 && at + 2048 < x.length && G.run) { const k = 1 - Math.exp(-2 * Math.PI * 160 * 8 / G.rate); let s = x[at]; for (let i = 0; i < 256; i++) { s += (x[at + i * 8] - s) * k; e += s * s; } e = Math.sqrt(e / 256); }
  G.loud = Math.max(0.02, e, (G.loud || 0) * Math.exp(-dt / 12)); G.beat = Math.max(e / G.loud, (G.beat || 0) * Math.exp(-dt * 7));
}

// ---- what a hit sets off
function burst(i, n, c, e) {
  const at = performance.now(); G.fx = G.fx.filter((f) => f.c !== c); G.fx.push({ c, i, e, at, y: H * LINE + Math.max(-0.2, Math.min(0.2, e)) * speed() });
  if (i === 3) { G.hurt = at; return; } G.pop = at; buzz([14, 10, 8][i]); if (G.combo === 25 || G.combo === 50 || (G.combo && G.combo % 100 === 0)) G.mark = { at, big: String(G.combo), text: G.combo === 50 ? 'Double points' : 'in a row' };
}
const ring = (x) => { const at = performance.now(); G.pop = at; G.rings = [...G.rings.filter((q) => at - q.at < 400), { x, at }]; };
function turned(n, t) { ring(wayOf(n, t)); buzz(12); }   // a slide went over to the next column, and the finger with it
function flew(n) { const at = performance.now(); G.pop = at; buzz(16); G.fly = [...G.fly.filter((q) => at - q.at < 400), { c: n.c, way: n.flick, at }]; }   // the tile flies off the way the finger went
const buzz = (ms) => { if (G.buzz && navigator.vibrate) try { navigator.vibrate(ms); } catch {} };

function word(text, size, color, weight = 700) {
  const key = text + size + color; let p = words.get(key); if (p) return p; if (words.size > 60) words.clear();
  const font = `${weight} ${size}px ${FACE}`, m = document.createElement('canvas').getContext('2d'); m.font = font; const w = m.measureText(text).width + 40;
  p = plate(w, size + 40, (g, d) => { g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.shadowColor = 'rgb(10 11 13 / .9)'; g.shadowBlur = 10 * d; for (let i = 0; i < 2; i++) g.fillText(text, w / 2, size / 2 + 20); }); words.set(key, p); return p;
}
const SAID = { Perfect: () => word('Perfect', 24, '#fff'), Great: () => word('Great', 22, '#d3d6dc', 600), Good: () => word('Good', 22, '#a4a8b1', 600), Miss: () => word('Miss', 22, '#ff8b80', 600), Early: () => word('Early', 14, '#c5c9d1', 500), Late: () => word('Late', 14, '#c5c9d1', 500) };
const number = (n) => word(n, 64, '#fff'), praise = (t) => word(t, 18, '#fff', 600);

// the light in a column: on while a finger is there (a swipe takes it along), then it fades
const glow = (c, now) => (G.held[c] || touched(c) ? 0.8 : Math.max(0, 1 - (now - G.flash[c]) / 220));
let drawn = 0;
function slide(g, C, n, t, y, line, th) {   // a ribbon that bends into other columns; at each bend a mark shows where to
  const w = W / 4, ww = w * 0.72, on = n.hit === 1, end = n.t + n.len, from = on ? Math.max(t, n.t) : n.t, X = (s) => (wayOf(n, s) + 0.5) * w, top = Math.min(y(end) - Math.max(0, th / 2 - ww / 2), y(end));
  if (from >= end) return; g.save(); if (on) { g.beginPath(); g.rect(0, 0, W, line); g.clip(); } g.lineCap = g.lineJoin = 'round'; g.globalAlpha = n.hit >= 2 ? 0.35 : on && n.off ? 0.6 : 1;
  g.beginPath(); g.moveTo(X(from), y(from)); n.path.forEach(([d], k) => { const h = half(n, k); for (let i = 0; i <= 16; i++) { const s = n.t + d - h + 2 * h * i / 16; if (s > from) g.lineTo(X(s), y(s)); } }); g.lineTo(X(end), y(end)); g.lineTo(X(end), top);
  g.lineWidth = ww; g.strokeStyle = on && !n.off ? C.held : C.tail; g.stroke();
  if (n.hit < 2) n.path.forEach(([d, c], k) => { if (on && k < n.turn) return; const s = n.t + d, yy = y(s); if (yy < -30) return; g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = 3.5; const way = Math.sign(c - (k ? n.path[k - 1][1] : n.c)); chevron(g, X(s) - 6, yy, way, 8); chevron(g, X(s) + 6, yy, way, 8); });
  g.restore();
}
function draw(t) {
  const g = g2, now = performance.now(), dt = Math.min(0.05, Math.max(0, (now - drawn) / 1000)), line = H * LINE, w = W / 4, v = speed(), th = tileH(), bh = band(), y = (s) => line - (s - t) * v; drawn = now; listen(t, dt);
  const A = pictures(G.hue ?? 200), C = A.C, ww = A.ww, beat = calm ? 0.3 : G.beat, put = (p, x, yy, k = 1, kx = k) => (k === 1 && kx === 1 ? g.drawImage(p, Math.round((x - p.w / 2) * p.d) / p.d, Math.round((yy - p.h / 2) * p.d) / p.d, p.width / p.d, p.height / p.d) : g.drawImage(p, x - p.w * kx / 2, yy - p.h * k / 2, p.w * kx, p.h * k));
  G.heat += (Math.min(G.combo, 50) / 50 - G.heat) * Math.min(1, dt * 2.5);
  // the stage: a light at the line that moves with the song, and grows while you hit tile after tile
  g.globalAlpha = 1; g.fillStyle = GROUND; g.fillRect(0, 0, W, H); g.globalAlpha = Math.min(1, 0.22 + 0.28 * beat + 0.3 * G.heat); g.drawImage(A.light, 0, 0, W, H);
  for (let c = 0; c < 4; c++) { const f = glow(c, now); if (f > 0) { g.globalAlpha = f; g.drawImage(A.beam, c * w, 0, w, H); } }
  g.globalAlpha = 1; g.fillStyle = 'rgb(255 255 255 / .07)'; for (let c = 1; c < 4; c++) g.fillRect(c * w - 0.5, 0, 1, H);
  // tiles in a row: under the score
  if (G.combo !== G.seen) { if (G.combo < G.seen && G.seen > 9) G.lost = { n: G.seen, at: now }; G.seen = G.combo; } const gone = G.lost && now - G.lost.at < 700 && G.combo < 5, run = gone ? `${G.lost.n} in a row` : G.combo > 4 ? `${G.combo} in a row` : ''; if (el('run').textContent !== run) el('run').textContent = run; el('run').className = gone ? 'lost' : '';
  // the line
  const hurt = 1 - past(G.hurt, 380, now); g.globalAlpha = 1; g.fillStyle = hurt > 0 ? `rgb(255 ${255 - 125 * hurt} ${255 - 130 * hurt} / ${0.6 + 0.4 * hurt})` : 'rgb(255 255 255 / .6)'; g.fillRect(0, line - 1, W, 2);

  for (let i = Math.max(0, G.first - 12); i < G.notes.length; i++) {
    const n = G.notes[i], b = y(n.t) + th / 2, a = y(n.t + n.len) - th / 2; if (b < -40) break; if (a > H + PAD || b < 0) continue; const x = (n.c + 0.5) * w; g.globalAlpha = 1;
    if (n.len) {
      if (n.hit === 2 && n.held === 1) continue; const on = n.hit === 1, low = on ? Math.min(b, line) : y(n.t);
      if (n.path) slide(g, C, n, t, y, line, th); else { if (n.hit >= 2) g.globalAlpha = 0.35; if (low > a) fill(g, on ? C.held : C.tail, x - ww / 2, a, ww, low - a, R); }
      g.globalAlpha = 1; if (!n.hit) put(n.swiped ? A.lit : A.glass, x, y(n.t)); else if (n.hit === 3) put(A.gone, x, y(n.t));
    } else if (n.hit !== 1 || n.wait) put(n.hit === 3 ? A.gone : n.flick ? A.arrow[n.flick] : n.swiped ? A.lit : A.glass, x, n.wait ? Math.min(line, b - th / 2) : b - th / 2);
  }
  // the slots: the mark of a tile fits in. A held tile fills its slot, and a slide takes it along
  const sh = Math.max(16, bh) + 8, sw = ww - 6, slot = (x, k, r = 7) => round(g, x - sw / 2 - k, line - sh / 2 - k, sw + 2 * k, sh + 2 * k, r + k);
  for (let c = 0; c < 4; c++) { const f = G.fx.find((q) => q.c === c), k = f && f.i < 3 ? 1 - past(f.at, 200, now) : 0, on = touched(c) || G.held[c], x = (c + 0.5) * w; slot(x, 0); g.globalAlpha = G.held[c] ? 1 : Math.max(0.9 * k, on ? 0.22 : 0); if (g.globalAlpha) { g.fillStyle = '#fff'; g.fill(); } g.globalAlpha = 0.5 + 0.5 * Math.max(k, on ? 0.8 : 0); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); }
  for (const n of G.ride) { g.globalAlpha = n.off ? 0.3 : 1; g.fillStyle = '#fff'; slot((wayOf(n, t) + 0.5) * w, 0); g.fill(); }

  // hits: the tile lights up and is gone; a Perfect sends its outline out
  for (const f of G.fx) { if (f.i === 3) continue; const x = (f.c + 0.5) * w, p = past(f.at, 180, now), q = soft(past(f.at, 320, now)); if (p < 1) { g.globalAlpha = (1 - p) * (G.held[f.c] ? 0.4 : 0.85); put(A.flash, x, f.y, 1, 1 + (calm ? 0 : 0.08 * soft(p))); } if (f.i === 0 && !calm && q < 1) { g.globalAlpha = 1 - q; g.strokeStyle = '#fff'; g.lineWidth = 2; slot(x, 22 * q); g.stroke(); } }
  for (const q of G.fly) { const p = past(q.at, 300, now); if (p < 1) { g.globalAlpha = 1 - p; put(A.arrow[q.way], (q.c + 0.5) * w + q.way * w * (calm ? 0 : 1.8 * soft(p)), line); } }
  for (const q of G.rings) { const p = soft(past(q.at, 320, now)); if (p < 1 && !calm) { g.globalAlpha = 1 - p; g.strokeStyle = '#fff'; g.lineWidth = 2; slot((q.x + 0.5) * w, 22 * p); g.stroke(); } }
  g.globalAlpha = 1; g.drawImage(A.top, 0, 0, W, CAP);

  G.fx = G.fx.filter((f) => now - f.at < 450); const f = G.fx.at(-1), at = H * 0.31 + 54, m = G.mark && past(G.mark.at, 1100, now), say = (p, yy, a, k) => { g.globalAlpha = Math.max(0, Math.min(1, a)); put(p, W / 2, yy, k); };
  if (m && m < 1) { const k = calm ? 1 : 1 + 0.15 * (1 - past(G.mark.at, 160, now)); if (G.mark.big) say(number(G.mark.big), H * 0.31, 3 - 3 * m, k); say(praise(G.mark.text), at, 3 - 3 * m, k); }
  else if (f) { const p = past(f.at, 450, now), k = calm ? 1 : 1 + 0.1 * Math.max(0, 1 - p * 5); say(SAID[f.i === 3 ? 'Miss' : HIT[f.i][2]](), at, 2.5 - 2.5 * p, k); if (f.i === 1 || f.i === 2) say(SAID[f.e < 0 ? 'Early' : 'Late'](), at + 24, 2.5 - 2.5 * p, 1); }
  g.globalAlpha = 1;
  const s = G.score - G.shown; if (s) { G.shown = calm || Math.abs(s) < 3 ? G.score : Math.round(G.shown + s * Math.min(1, dt * 14 + 0.08)); el('score').textContent = G.shown.toLocaleString('en'); }   // the score runs up
}
