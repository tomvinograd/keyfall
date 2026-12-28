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
function fit() { const d = Math.min(2, devicePixelRatio || 1); W = board.clientWidth; H = board.clientHeight; board.width = W * d; board.height = H * d; g2 = board.getContext('2d'); g2.setTransform(d, 0, 0, d, 0, 0); if (G.notes && !G.run) draw(G.now); }
addEventListener('resize', () => { if (document.body.dataset.screen === 'game') fit(); });

// Song time at a moment of the page clock. The sound clock moves in small steps, so the page clock runs between them.
function timeAt(perf) { return G.a + (perf - G.b) / 1000; }
function sync(hard) {
  const p = performance.now(); let real;
  if (G.tube) {
    const v = tubeTime(); if (G.seek !== null && Math.abs(v - G.seek) > Math.abs(v - G.left) && p < G.seekEnd) { G.a = G.seek - G.adj - 0.01; G.b = p; return; }   // the video is still jumping there
    G.seek = null; real = v - G.adj;
  } else real = ctx.currentTime - G.start - (ctx.outputLatency || ctx.baseLatency || 0) - G.offset;
  const d = real - timeAt(p);
  if (hard || Math.abs(d) > 0.06) { G.a = real; G.b = p; } else G.a += d * 0.08;
}
function reset(o, notes) {
  Object.assign(G, { mine: Symbol(), on: true, run: false, counting: null, ask: null, seek: null, adj: 0, hits: [], score: 0, combo: 0, top: 0, base: 0, errs: [], tally: [0, 0, 0, 0], held: [null, null, null, null], fx: [], bits: [], flash: [0, 0, 0, 0], first: 0, now: -9, taps: null, tube: null }, o); setNotes(notes);
  el('paused').hidden = el('count').hidden = el('sync').hidden = true; el('hint').hidden = false; el('hint').textContent = 'Tap a column when its tile reaches the white line'; el('tv').hidden = !G.tube; hud(); fit(); return G.mine;
}
function setNotes(notes) {
  G.notes = notes.map((n) => ({ ...n, hit: 0, held: 0, room: 9 })); G.first = 0; G.max = notes.reduce((s, n) => s + 100 + (n.len ? HOLD : 0), 0);
  const last = []; for (const n of G.notes) { const b = last[n.c]; if (b) { const r = n.t - b.t - b.len; b.room = Math.min(b.room, r); n.room = r; } last[n.c] = n; }   // tall tiles, but never one over the other
}

async function startGame({ buffer, notes, level, offset, hue, onEnd }) {
  const c = sound(); stopGame(); const mine = reset({ level, offset, hue, onEnd, dur: buffer.duration }, notes);
  await c.resume(); if (G.mine !== mine) return;
  G.src = c.createBufferSource(); G.src.buffer = buffer; G.src.connect(c.destination);
  G.start = c.currentTime + Math.max(1.2, 2.4 - (notes[0] ? notes[0].t : 0)); G.src.start(G.start); go2();
}
function go2() { if (G.run) return; G.run = true; sync(true); requestAnimationFrame(frame); }

// A YouTube song. fit(taps) = is the beat found?  make(length) = the tiles.  from() = where the video starts
function startTube({ id, level, hue, known, fit: found, make, from, onEnd, onError }) {
  const keep = TV.id === id && TV.ready && TV.p; stopGame(keep);
  const mine = reset({ level, hue, onEnd, offset: 0, dur: 1e9, tube: { found, make, from } }, []); G.taps = known ? null : []; G.ask = 'play'; G.fresh = true;
  const begin = () => { if (known) jump(from()); TV.p.playVideo(); setTimeout(() => { if (G.mine === mine && !G.run && TV.state !== 3 && el('paused').hidden) { el('hint').hidden = false; el('hint').textContent = 'Tap the video to start it'; } }, 2500); };
  const on = (what, v) => {
    if (G.mine !== mine) return;
    if (what === 'ready') begin();
    if (what === 'error') onError(v);
    if (what !== 'state') return;
    if (v === 1) {
      G.counting = null; el('paused').hidden = el('count').hidden = true; G.ask = null;
      if (G.fresh) { G.fresh = false; if (known) lay(); else { el('hint').hidden = true; el('sync').hidden = false; dots(); } }
      if (G.notes.length && !G.tally.some(Boolean)) { el('hint').hidden = false; el('hint').textContent = 'Tap a column when its tile reaches the white line'; } else el('hint').hidden = true;
      go2();
    } else if (v === 3) { G.run = false; } else if (v === 0) { if (G.taps) { G.run = false; onError('nobeat'); } else finish(); }
    else if (v === 2) { G.run = false; setTimeout(() => { if (G.mine === mine && TV.state === 2 && !G.ask) pauseGame(); }, 250); }
  };
  if (keep) { TV.on = on; TV.p && begin(); if (TV.state === 1) on('state', 1); } else tubeOpen(id, (...x) => TV.on === null || on(...x)).catch(() => G.mine === mine && onError('net'));
}
const lay = () => { G.dur = TV.p.getDuration() || 240; setNotes(G.tube.make(G.dur)); hud(); };
function jump(t) { G.left = tubeTime(); G.seek = t;   // landed = nearer to the new place than to the one it left
  G.seekEnd = performance.now() + 4000; TV.p.seekTo(t, true); sync(true); }
function dots() { const n = Math.min(8, G.taps.length); el('dots').replaceChildren(...Array.from({ length: 8 }, (_, i) => { const e = document.createElement('i'); if (i < n) e.className = 'on'; return e; })); if (G.taps.length > 10) el('sync').querySelector('p').textContent = 'Not steady yet. Keep tapping, one tap a beat.'; else el('sync').querySelector('p').textContent = 'As soon as you hear the beat, tap it anywhere down here.'; }
function tapBeat(t) {
  if (G.taps.length && t - G.taps.at(-1) > 2.5) G.taps = []; G.taps.push(t); dots();
  if (G.tube.found(G.taps)) { G.taps = null; el('sync').hidden = true; lay(); jump(G.tube.from()); el('hint').hidden = false; el('hint').textContent = 'Got the beat! Now tap each tile on the white line'; }
}

function stopGame(keep) { if (G.src) { try { G.src.stop(); } catch {} G.src.disconnect(); G.src = null; } G.on = G.run = false; G.mine = null; if (keep !== true && !(keep && keep.getCurrentTime)) tubeShut(); }
function pauseGame() { if (!G.on || !el('paused').hidden) return; G.held.forEach((n, c) => n && up(c, G.now)); G.run = false; G.counting = G.ask = null; if (G.tube) { if (TV.ready) TV.p.pauseVideo(); } else ctx.suspend(); el('count').hidden = true; el('paused').hidden = false; el('resume').focus({ preventScroll: true }); }
async function resumeGame() {
  if (!G.on) return; const me = G.counting = Symbol(); G.ask = 'play'; el('paused').hidden = true; el('count').hidden = false;
  for (const n of [3, 2, 1]) { el('count').textContent = n; await new Promise((z) => setTimeout(z, 650)); if (G.counting !== me || !G.on) return; }
  el('count').hidden = true; if (G.tube) { if (!G.taps && G.notes.length) jump(Math.max(0, G.now + G.adj - 1)); TV.p.playVideo(); return; }   // a second back: the video ran on after the pause, and it gives a run-up
  await ctx.resume(); if (G.counting !== me || !G.on) return; G.counting = null; go2();
}
function finish() { const done = G.onEnd, r = { score: G.score, share: G.max ? G.base / G.max : 0, tally: G.tally, top: G.top, errs: G.errs, hits: G.hits, tube: !!G.tube }; stopGame(); done(r); }

function judge(i, n, c) {
  G.tally[i]++; if (i === 3) G.combo = 0; else { G.score += Math.round(HIT[i][1] * boost(G.combo)); G.base += HIT[i][1]; G.combo++; G.top = Math.max(G.top, G.combo); }
  G.fx = G.fx.filter((f) => f.c !== c); G.fx.push({ c, i, at: performance.now() }); if (i < 3 && !calm) for (let k = 0; k < (i ? 5 : 11); k++) G.bits.push({ c, at: performance.now(), x: Math.random() - 0.5, vx: (Math.random() - 0.5) * 260, vy: -120 - Math.random() * 300, r: 3 + Math.random() * 5 }); hud();
}
function down(c, t) {
  if (!G.run) return; G.flash[c] = performance.now(); if (G.taps) { tapBeat(t); return; } if (G.seek !== null) return; let n = null;
  for (let i = G.first; i < G.notes.length; i++) { const o = G.notes[i]; if (o.t > t + LATE) break; if (o.c === c && !o.hit && Math.abs(o.t - t) <= LATE) { n = o; break; } }
  if (!n) { if (t > G.notes[0]?.t - 0.5 && !(G.held[c])) { G.combo = 0; hud(); } return; }   // a tap with no tile only ends the row
  const e = t - n.t; n.hit = 1; G.errs.push(e); if (G.tube) { G.hits.push([n.t, e + G.adj]); G.adj += e * 0.05; } judge(HIT.findIndex((h) => Math.abs(e) <= h[0]), n, c); if (n.len) { G.held[c] = n; n.from = Math.max(t, n.t); }
  if (G.errs.length > 2) el('hint').hidden = true;
}
function up(c, t) {
  const n = G.held[c]; if (!n) return; G.held[c] = null; n.hit = 2;
  const part = Math.max(0, Math.min(1, (t - n.t) / n.len)), full = part > 0.88 ? 1 : part; G.score += Math.round(HOLD * full * boost(G.combo)); G.base += HOLD * full; n.held = full; hud();
}
const STARS = [0.45, 0.7, 0.88], calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function hud() { el('score').textContent = G.score.toLocaleString('en'); const s = G.max ? G.base / G.max : 0; [...el('got').children].forEach((e, i) => (e.className = s >= STARS[i] ? 'on' : '')); }

function frame() {
  if (!G.run) return; sync(); const t = G.now = timeAt(performance.now());
  while (G.first < G.notes.length && (G.notes[G.first].hit === 2 || G.notes[G.first].hit === 3 || (G.notes[G.first].hit === 1 && !G.notes[G.first].len))) G.first++;
  if (G.seek === null) for (let i = G.first; i < G.notes.length; i++) { const n = G.notes[i]; if (n.t > t - LATE) break; if (!n.hit) { n.hit = 3; judge(3, n, n.c); } }
  if (G.errs.length > 2 || G.tally[3] > 2) el('hint').hidden = true;
  G.held.forEach((n, c) => { if (n && t >= n.t + n.len) up(c, t); });
  el('bar').value = G.taps ? 0 : Math.max(0, Math.min(1, t / G.dur)); draw(t);
  if (!G.taps && G.seek === null && t > G.dur + (G.tube ? -0.3 : 0.4)) { finish(); return; }
  requestAnimationFrame(frame);
}

function draw(t) {
  const g = g2, line = H * LINE, w = W / 4, v = line / FALL[G.level], tall = Math.max(70, Math.min(H * 0.21, 170)), now = performance.now(), y = (s) => line - (s - t) * v;
  const h = (G.hue ?? 200) + (G.tube || G.dur < 1e8 ? 70 * Math.max(0, Math.min(1, t / G.dur)) : 0), sky = g.createLinearGradient(0, 0, 0, H);   // the colour drifts as the song goes on
  sky.addColorStop(0, `hsl(${h} 62% 20%)`); sky.addColorStop(0.55, `hsl(${h + 18} 66% 44%)`); sky.addColorStop(1, `hsl(${h + 45} 82% 62%)`); g.fillStyle = sky; g.fillRect(0, 0, W, H);
  for (let c = 0; c < 4; c++) { const f = G.held[c] ? 0.8 : 1 - (now - G.flash[c]) / 220; if (f > 0) { const b = g.createLinearGradient(0, line, 0, H * 0.15); b.addColorStop(0, `rgba(255,255,255,${0.45 * f})`); b.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = b; g.fillRect(c * w, 0, w, line); } }
  g.fillStyle = 'rgba(255,255,255,.16)'; for (let c = 1; c < 4; c++) g.fillRect(c * w - 0.5, 0, 1, H);
  g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(0, line - 9, W, 18); g.fillStyle = '#fff'; g.fillRect(0, line - 2, W, 4);
  const box = (x, a, ww, hh, r) => { g.beginPath(); g.roundRect(x, a, ww, Math.max(0, hh), Math.min(r, ww / 2, Math.max(0, hh / 2))); g.fill(); };
  for (let i = Math.max(0, G.first - 12); i < G.notes.length; i++) {
    const n = G.notes[i], th = Math.max(34, Math.min(tall, n.room * v - 6)), b = y(n.t) + th / 2, a = y(n.t + n.len) - th / 2; if (b < -tall) break; if (a > H || b < 0) continue;
    const x = n.c * w + 3, ww = w - 6;
    if (n.len) {
      if (n.hit === 2 && n.held === 1) continue; const low = n.hit === 1 ? Math.min(b, line) : b;
      if (n.hit === 1) { g.fillStyle = 'rgba(255,255,255,.35)'; box(x - 3, a - 3, ww + 6, low - a + 6, 15); }
      g.fillStyle = n.hit >= 2 ? 'rgba(10,14,22,.3)' : '#0a0e16'; box(x, a, ww, low - a, 12); if (n.hit >= 2) continue;
      g.fillStyle = `hsl(${h + 45} 90% 72%)`; box(x + ww / 2 - 3, a + 14, 6, low - a - 14 - (n.hit ? 0 : th / 2), 3); if (!n.hit) { g.beginPath(); g.arc(x + ww / 2, b - th / 2, Math.min(11, ww * 0.14), 0, 7); g.fill(); }
    } else if (n.hit !== 1) { g.fillStyle = n.hit === 3 ? 'rgba(255,72,72,.6)' : '#0a0e16'; box(x, b - th, ww, th, 12); if (!n.hit) { g.fillStyle = 'rgba(255,255,255,.2)'; box(x + 9, b - th + 7, ww - 18, 3, 2); } }
  }
  const top = g.createLinearGradient(0, 0, 0, 92); top.addColorStop(0, `hsl(${h} 62% 16%)`); top.addColorStop(0.62, `hsl(${h} 62% 18% / .94)`); top.addColorStop(1, `hsl(${h} 62% 20% / 0)`); g.fillStyle = top; g.fillRect(0, 0, W, 92);   // tiles come out from under the score
  G.bits = G.bits.filter((p) => now - p.at < 520); g.fillStyle = '#fff';
  for (const p of G.bits) { const s = (now - p.at) / 1000; g.globalAlpha = 1 - s / 0.52; g.fillRect((p.c + 0.5 + p.x * 0.7) * w + p.vx * s, line + p.vy * s + 700 * s * s, p.r, p.r); } g.globalAlpha = 1;
  G.fx = G.fx.filter((f) => now - f.at < 450); const f = G.fx.at(-1); g.textAlign = 'center'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,14,22,.75)'; g.fillStyle = '#fff';
  const write = (s, size, at) => { g.font = `800 ${size}px Rubik, system-ui, sans-serif`; g.lineWidth = 6; g.strokeText(s, W / 2, at); g.fillText(s, W / 2, at); };
  if (f) { const p = (now - f.at) / 450; g.globalAlpha = Math.min(1, 2.5 - 2.5 * p); g.fillStyle = f.i === 0 ? '#ffe07a' : f.i === 3 ? '#ffb3a8' : '#fff'; write(f.i === 3 ? 'Miss' : HIT[f.i][2], 30 + (calm ? 0 : 8 * Math.max(0, 1 - p * 5)), H * 0.3); g.globalAlpha = 1; g.fillStyle = '#fff'; }
  if (G.combo > 4) write(String(G.combo), 22, H * 0.3 + 30);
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
