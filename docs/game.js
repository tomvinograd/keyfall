// Playing a map: the clock, the falling tiles, the taps and the score.
'use strict';
const HIT = [[0.045, 100, 'Perfect'], [0.09, 70, 'Great'], [0.14, 40, 'Good']], LATE = 0.14, LINE = 0.8, HOLD = 50, KEYS = 'dfjk';
const FALL = { easy: 1.7, normal: 1.4, hard: 1.15 };
let ctx = null;   // the sound; made on the first tap
function sound() {
  if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); }
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}   // iPhone: play also when the ring switch is off
  return ctx;
}
const boost = (combo) => 1 + Math.min(combo, 50) / 50;   // up to double after 50 in a row

const G = { on: false };
const board = document.getElementById('board'), el = (id) => document.getElementById(id);
let g2 = null, W = 0, H = 0;
function fit() { const d = Math.min(2, devicePixelRatio || 1); W = board.clientWidth; H = board.clientHeight; board.width = W * d; board.height = H * d; g2 = board.getContext('2d'); g2.setTransform(d, 0, 0, d, 0, 0); if (G.notes && !G.run) draw(G.now || -9); }
addEventListener('resize', () => { if (document.body.dataset.screen === 'game') fit(); });

// Song time at a moment of the page clock. The sound clock moves in small steps, so the page clock runs between them.
function timeAt(perf) { return G.a + (perf - G.b) / 1000; }
function sync(hard) {
  const p = performance.now(), real = ctx.currentTime - G.start - (ctx.outputLatency || ctx.baseLatency || 0) - G.offset, d = real - timeAt(p);
  if (hard || Math.abs(d) > 0.06) { G.a = real; G.b = p; } else G.a += d * 0.08;
}

async function startGame({ buffer, notes, level, offset, onEnd }) {
  const mine = Symbol(), c = sound(); stopGame();
  Object.assign(G, { mine, on: true, run: false, buffer, level, offset, onEnd, notes: notes.map((n) => ({ ...n, hit: 0, held: 0 })), dur: buffer.duration, score: 0, combo: 0, top: 0, base: 0, errs: [], tally: [0, 0, 0, 0], held: [null, null, null, null], fx: [], flash: [0, 0, 0, 0], first: 0, now: -9 });
  G.max = notes.reduce((s, n) => s + 100 + (n.len ? HOLD : 0), 0);
  el('paused').hidden = el('count').hidden = true; el('hint').hidden = false; hud(); fit();
  await c.resume(); if (G.mine !== mine) return;
  G.src = c.createBufferSource(); G.src.buffer = buffer; G.src.connect(c.destination);
  G.start = c.currentTime + Math.max(1.2, 2.4 - (notes[0] ? notes[0].t : 0)); G.src.start(G.start);
  G.run = true; sync(true); requestAnimationFrame(frame);
}
function stopGame() { if (G.src) { try { G.src.stop(); } catch {} G.src.disconnect(); G.src = null; } G.on = G.run = false; G.mine = null; }
function pauseGame() { if (!G.on || !el('paused').hidden) return; G.run = false; G.counting = null; G.held.forEach((n, c) => n && up(c, G.now)); ctx.suspend(); el('count').hidden = true; el('paused').hidden = false; el('resume').focus({ preventScroll: true }); }
async function resumeGame() {
  if (!G.on) return; const me = G.counting = Symbol(); el('paused').hidden = true; el('count').hidden = false;
  for (const n of [3, 2, 1]) { el('count').textContent = n; await new Promise((z) => setTimeout(z, 650)); if (G.counting !== me || !G.on) return; }
  el('count').hidden = true; await ctx.resume(); if (G.counting !== me || !G.on) return; G.counting = null; G.run = true; sync(true); requestAnimationFrame(frame);
}

function judge(i, n, c) {
  G.tally[i]++; if (i === 3) G.combo = 0; else { G.score += Math.round(HIT[i][1] * boost(G.combo)); G.base += HIT[i][1]; G.combo++; G.top = Math.max(G.top, G.combo); }
  G.fx = G.fx.filter((f) => f.c !== c); G.fx.push({ c, i, at: performance.now() }); hud();
}
function down(c, t) {
  if (!G.run) return; G.flash[c] = performance.now(); let n = null;
  for (let i = G.first; i < G.notes.length; i++) { const o = G.notes[i]; if (o.t > t + LATE) break; if (o.c === c && !o.hit && Math.abs(o.t - t) <= LATE) { n = o; break; } }
  if (!n) { if (t > G.notes[0]?.t - 0.5 && !(G.held[c])) { G.combo = 0; hud(); } return; }   // a tap with no tile only ends the row
  const e = t - n.t; n.hit = 1; G.errs.push(e); judge(HIT.findIndex((h) => Math.abs(e) <= h[0]), n, c); if (n.len) { G.held[c] = n; n.from = Math.max(t, n.t); }
  if (G.errs.length > 2) el('hint').hidden = true;
}
function up(c, t) {
  const n = G.held[c]; if (!n) return; G.held[c] = null; n.hit = 2;
  const part = Math.max(0, Math.min(1, (t - n.t) / n.len)), full = part > 0.88 ? 1 : part; G.score += Math.round(HOLD * full * boost(G.combo)); G.base += HOLD * full; n.held = full; hud();
}
function hud() { el('score').textContent = G.score.toLocaleString('en'); el('combo').textContent = G.combo > 4 ? G.combo + ' in a row' : ''; el('pct').textContent = G.on && G.max ? Math.floor(100 * G.base / G.max) + '%' : ''; }

function frame() {
  if (!G.run) return; sync(); const t = G.now = timeAt(performance.now());
  while (G.first < G.notes.length && (G.notes[G.first].hit === 2 || G.notes[G.first].hit === 3 || (G.notes[G.first].hit === 1 && !G.notes[G.first].len))) G.first++;
  for (let i = G.first; i < G.notes.length; i++) { const n = G.notes[i]; if (n.t > t - LATE) break; if (!n.hit) { n.hit = 3; judge(3, n, n.c); if (G.tally[3] > 2) el('hint').hidden = true; } }
  G.held.forEach((n, c) => { if (n && t >= n.t + n.len) up(c, t); });
  el('bar').value = Math.max(0, Math.min(1, t / G.dur)); draw(t);
  if (t > G.dur + 0.4) { const done = G.onEnd, r = { score: G.score, share: G.max ? G.base / G.max : 0, tally: G.tally, top: G.top, errs: G.errs }; stopGame(); done(r); return; }
  requestAnimationFrame(frame);
}

function draw(t) {
  const g = g2, line = H * LINE, w = W / 4, v = line / FALL[G.level], th = Math.min(H * 0.125, v * 0.2), now = performance.now(), y = (s) => line - (s - t) * v;
  g.fillStyle = '#f3ecdf'; g.fillRect(0, 0, W, H);
  for (let c = 0; c < 4; c++) { const f = 1 - (now - G.flash[c]) / 160; if (f > 0) { g.fillStyle = `rgba(216,173,92,${0.4 * f})`; g.fillRect(c * w, 0, w, H); } }
  g.fillStyle = '#d5c9b6'; for (let c = 1; c < 4; c++) g.fillRect(c * w - 0.5, 0, 1, H);
  g.fillStyle = '#c22f38'; g.fillRect(0, line - 3, W, 6);
  for (let i = Math.max(0, G.first - 12); i < G.notes.length; i++) {
    const n = G.notes[i], b = y(n.t) + th / 2, a = y(n.t + n.len) - th / 2; if (b < 0) break; if (a > H) continue;
    const x = n.c * w + 3, ww = w - 6;
    if (n.len) {
      const bottom = n.hit === 1 ? Math.min(b, line + th / 2) : b; if (n.hit === 2 && n.held === 1) continue;
      g.fillStyle = n.hit >= 2 ? 'rgba(28,21,18,.22)' : n.hit === 1 ? '#a87a26' : '#3a2e27'; g.beginPath(); g.roundRect(x, a, ww, Math.max(0, bottom - a), 5); g.fill();
      if (n.hit !== 0) continue;
    } else if (n.hit === 1) continue;
    g.fillStyle = n.hit === 3 ? 'rgba(194,47,56,.45)' : '#17120f'; g.beginPath(); g.roundRect(x, b - th, ww, th, 5); g.fill();
    if (!n.hit) { g.fillStyle = 'rgba(255,255,255,.13)'; g.fillRect(x + 6, b - th + 5, ww - 12, 3); }
  }
  g.textAlign = 'center'; g.font = '600 17px system-ui, sans-serif';
  G.fx = G.fx.filter((f) => now - f.at < 420);
  for (const f of G.fx) {
    const p = (now - f.at) / 420, x = (f.c + 0.5) * w; g.globalAlpha = 1 - p * p;
    if (f.i < 3) { const r = w * (0.3 + 0.2 * p); g.strokeStyle = f.i === 0 ? '#a87a26' : '#6d5f52'; g.lineWidth = 5 * (1 - p) + 1; g.strokeRect(x - r, line - r * 0.55, 2 * r, r * 1.1); }
    g.fillStyle = f.i === 3 ? '#a3222b' : f.i === 0 ? '#7d5712' : '#3a2e27'; g.fillText(f.i === 3 ? 'Miss' : HIT[f.i][2], x, line + th / 2 + 34 - 8 * p); g.globalAlpha = 1;
  }
}

// taps: the time of the touch itself, not the time the page got to it
const touchAt = (e) => { const p = performance.now(), s = e.timeStamp; return timeAt(s > 0 && s <= p && p - s < 200 ? s : p); };
const fingers = new Map();
board.addEventListener('pointerdown', (e) => { e.preventDefault(); const r = board.getBoundingClientRect(), c = Math.max(0, Math.min(3, Math.floor((e.clientX - r.left) / r.width * 4))); fingers.set(e.pointerId, c); if (G.run) down(c, touchAt(e)); });
const lift = (e) => { const c = fingers.get(e.pointerId); if (c === undefined) return; fingers.delete(e.pointerId); if (G.run && ![...fingers.values()].includes(c)) up(c, touchAt(e)); };
addEventListener('pointerup', lift); addEventListener('pointercancel', lift); board.addEventListener('contextmenu', (e) => e.preventDefault());
board.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
addEventListener('keydown', (e) => { if (!G.on || e.repeat) return; if (e.key === 'Escape') { if (el('paused').hidden) pauseGame(); else resumeGame(); return; } const c = KEYS.indexOf(e.key.toLowerCase()); if (c >= 0 && G.run) down(c, touchAt(e)); });
addEventListener('keyup', (e) => { const c = KEYS.indexOf(e.key.toLowerCase()); if (c >= 0 && G.run) up(c, touchAt(e)); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
