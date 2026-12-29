// Playing a map: the clock, the taps and the score. What it looks like is in scene.js.
'use strict';
const HIT = [[0.045, 100, 'Perfect'], [0.09, 70, 'Great'], [0.14, 40, 'Good']], LATE = 0.14, LINE = 0.8, HOLD = 50, TURN = 50, FLICK = 50, KEYS = 'dfjk';
const FALL = { easy: 1.31, normal: 1.13, hard: 1, extreme: 0.95, mine: 1.01 };   // seconds from the top to the line, at normal speed
const APART = { easy: 0.6, normal: 0.5, hard: 0.42, extreme: 0.36 };   // tiles in one column are at least this far apart: `same` in analyze.js
// A flick tile has flick: 1 (to the right) or -1: after the tap the finger moves that way.
// A slide is a long tile with a path: [[seconds after its start, the column it goes to], ...]. It is between the two columns at that moment.
const BEND = 0.16, half = (n, k) => { const d = n.path[k][0]; return Math.min(BEND, (d - (k ? n.path[k - 1][0] : 0)) / 2, (k + 1 < n.path.length ? n.path[k + 1][0] - d : n.len - d) / (k + 1 < n.path.length ? 2 : 1)); };
function wayOf(n, t) {   // the column at time t, in between while it bends
  let c = n.c; if (n.path) for (let k = 0; k < n.path.length; k++) { const [d, to] = n.path[k], h = half(n, k), p = (t - n.t - d + h) / (2 * h); if (p <= 0) return c; if (p < 1) return c + (to - c) * p * p * (3 - 2 * p); c = to; } return c;
}
const colOf = (n, t) => (n.path && t > n.t ? Math.round(wayOf(n, t)) : n.c), endCol = (n) => (n.path ? n.path[n.path.length - 1][1] : n.c);
function legs(n) {   // when it is in which columns
  if (!n.path) return [{ c: n.c, a: n.t, z: n.t + n.len }]; const out = []; let c = n.c, a = n.t;
  n.path.forEach(([d, to], k) => { const T = n.t + d, h = half(n, k); out.push({ c, a, z: T + h }); for (let q = c + Math.sign(to - c); q !== to; q += Math.sign(to - c)) out.push({ c: q, a: T - h, z: T + h }); c = to; a = T - h; }); out.push({ c, a, z: n.t + n.len }); return out;
}
function closest(notes) {   // the same for a map somebody made: its nearest two in one column
  const end = [-9, -9, -9, -9]; let d = 0.5; for (const n of notes) for (const l of legs(n)) { if (l.a >= end[l.c]) d = Math.min(d, l.a - end[l.c]); end[l.c] = Math.max(end[l.c], l.z); } return d;
}
let ctx = null;   // the sound; made on the first tap
function sound() {
  if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); }
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}   // iPhone: play also when the ring switch is off
  return ctx;
}
const boost = (combo) => 1 + Math.min(combo, 50) / 50;   // up to double after 50 in a row

const G = { on: false, fast: 1, knows: {} };   // fast = the player's own tile speed, 1 = normal
const board = document.getElementById('board'), el = (id) => document.getElementById(id);
let g2 = null, W = 0, H = 0;
function fit() { const d = Math.min(2, devicePixelRatio || 1); W = board.clientWidth; H = board.clientHeight; board.width = W * d; board.height = H * d; g2 = board.getContext('2d', { alpha: false }); g2.setTransform(d, 0, 0, d, 0, 0); if (G.notes && !G.run) draw(G.now); }
addEventListener('resize', () => { if (document.body.dataset.screen === 'game') fit(); });

// Song time at a moment of the page clock. The sound clock moves in small steps, so the page clock runs between them.
function timeAt(perf) { return G.a + (perf - G.b) / 1000; }
function sync(hard) {
  const p = performance.now(), real = ctx.currentTime - G.start - (ctx.outputLatency || ctx.baseLatency || 0) - G.offset;
  const d = real - timeAt(p);
  if (hard || Math.abs(d) > 0.06) { G.a = real; G.b = p; } else G.a += d * 0.08;
}
function reset(o, notes) {
  Object.assign(G, { mine: Symbol(), on: true, run: false, counting: null, score: 0, combo: 0, top: 0, base: 0, errs: [], tally: [0, 0, 0, 0], held: [null, null, null, null], ride: [], rings: [], flicks: [], fly: [], told: false, fx: [], flash: [0, 0, 0, 0], first: 0, now: -9, wave: null, heat: 0, pop: 0, hurt: 0, seen: 0, shown: -1, beat: 0, loud: 0, lost: null, mark: null, whole: false }, o); G.apart = APART[G.level] / (G.slow || 1) || closest(notes); setNotes(notes);
  el('paused').hidden = el('count').hidden = true; el('clock').textContent = ''; G.stops = []; el('hint').hidden = false; el('hint').className = ''; el('hint').textContent = 'Tap when the light in a tile is on the line. Tiles close together? Swipe across them.'; hud(); fit(); return G.mine;
}
function setNotes(notes) {
  G.notes = notes.map((n) => ({ ...n, hit: 0, held: 0 })); G.first = 0; G.max = notes.reduce((s, n) => s + 100 + (n.len ? HOLD : 0) + (n.path ? n.path.length * TURN : 0) + (n.flick ? FLICK : 0), 0);
}

async function startGame({ buffer, notes, level, offset, hue, onEnd, from = 0, slow = 1 }) {   // from = a try-out in the middle of the song; slow = sound and tiles are already that much slower (practice)
  const c = sound(); stopGame(); const mine = reset({ level, offset, hue, onEnd, slow, dur: buffer.duration, wave: buffer.getChannelData(0), rate: buffer.sampleRate || 22050 }, notes); dress();
  await c.resume(); if (G.mine !== mine) return;
  G.src = c.createBufferSource(); G.src.buffer = buffer; G.src.connect(c.destination);
  const when = c.currentTime + Math.max(1.2, 2.4 - (notes[0] ? notes[0].t - from : 0)); G.start = when - from; G.src.start(when, from); go2();
}
function go2() { if (G.run) return; G.run = true; sync(true); requestAnimationFrame(frame); }

function stopGame() { if (G.src) { try { G.src.stop(); } catch {} G.src.disconnect(); G.src = null; } G.on = G.run = false; G.mine = null; }
// the time in the song, so that a player can say where something is. Not in practice, where a piece of the song is played by itself
const clock = (t) => { const s = Math.max(0, Math.floor(t)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, 0); }, timed = () => !(typeof drill !== 'undefined' && drill);
function pauseGame() { if (!G.on || !el('paused').hidden) return; G.held.forEach((n, c) => n && up(c, G.now)); G.ride.forEach(letGo); G.run = false; G.counting = null; ctx.suspend(); el('count').hidden = true; el('paused').hidden = false; if (timed() && G.stops.at(-1) !== clock(G.now)) G.stops.push(clock(G.now)); el('paused').firstElementChild.textContent = timed() ? 'Paused at ' + clock(G.now) : 'Paused'; el('stops').textContent = G.stops.length > 1 ? 'You stopped at ' + G.stops.slice(-8).join(', ') : ''; el('resume').focus({ preventScroll: true }); }
async function resumeGame() {
  if (!G.on) return; const me = G.counting = Symbol(); el('paused').hidden = true; el('count').hidden = false;
  for (const n of [3, 2, 1]) { el('count').textContent = n; await new Promise((z) => setTimeout(z, 650)); if (G.counting !== me || !G.on) return; }
  el('count').hidden = true;
  await ctx.resume(); if (G.counting !== me || !G.on) return; G.counting = null; go2();
}
function finish() { G.flicks.forEach(unflicked); const done = G.onEnd, r = { score: G.score, share: G.max ? G.base / G.max : 0, tally: G.tally, top: G.top, errs: G.errs, missed: G.notes.filter((n) => n.hit === 3).map((n) => n.t) }; stopGame(); done(r); }

// A tile can be hit for as long as it touches the line on the screen, a long one until its end
const speed = () => H * LINE / FALL[G.level] * G.fast * (G.slow || 1), tallest = () => Math.max(60, Math.min(H * 0.17, 140)), tileH = () => Math.max(G.level === 'mine' ? 12 : 34, Math.min(tallest(), G.apart * speed() - 6));   // one height for all
const reachOf = (n) => Math.max(LATE, (tileH() / 2 + 9) / speed()), untilOf = (n) => n.t + Math.max(reachOf(n), n.len);
const band = () => Math.max(6, Math.min(tileH() - 12, 2 * HIT[0][0] * speed()));   // the light in a tile: it lies on the line exactly as long as a tap is Perfect
function judge(i, n, c, e = 0) {
  G.tally[i]++; if (i === 3) G.combo = 0; else { G.score += Math.round(HIT[i][1] * boost(G.combo)); G.base += HIT[i][1]; G.combo++; G.top = Math.max(G.top, G.combo); }
  burst(i, n, c, e); hud();
}
function down(c, t) {
  if (!G.run) return; G.flash[c] = performance.now(); let n = null;
  const far = (o) => Math.max(o.t - t, t - o.t - o.len, 0);   // the nearest one in this column
  for (let i = G.first; i < G.notes.length; i++) { const o = G.notes[i]; if (o.t > t + 1) break; if (colOf(o, t) === c && !o.hit && t >= o.t - reachOf(o) && t <= untilOf(o) && (!n || far(o) < far(n))) n = o; }
  if (!n) { if (t > G.notes[0]?.t - 0.5 && !G.held[c] && !rides(c, t) && !G.notes.some((o) => o.c === c && (o.swiped || o.wait) && Math.abs(o.t - t) <= 2 * reachOf(o))) { G.combo = 0; hud(); } return; }   // a tap with no tile only ends the row; a tap on a tile that a swipe just clicked does nothing
  if (Math.abs(t - n.t) <= reachOf(n)) G.errs.push(t - n.t); click(n, t);
}
function click(n, t) {
  const c = n.c, e = t - n.t; n.hit = 1; const k = HIT.findIndex((h) => Math.abs(e) <= h[0]), i = k < 0 ? 2 : k;
  if (n.flick) { const q = { n, t, f: null, i, e }; n.wait = true; G.flicks.push(q); if (n.way === n.flick) flicked(q); if (G.errs.length > 2) el('hint').hidden = true; return; }   // it counts when the flick comes; a swipe that came the same way has done it
  judge(i, n, c, e); if (n.len) { n.from = e > reachOf(n) ? t : n.t; if (n.path) { n.seen = t; n.turn = n.path.filter(([d]) => n.t + d < t).length; G.ride.push(n); } else G.held[c] = n; }
  if (G.errs.length > 2) el('hint').hidden = true;
}
// A swipe: a finger slides from column to column, as far and as long as it likes, and clicks one tile in each column it comes to.
// The tile is clicked when it reaches the line, also if the finger has moved on or left by then.
const AHEAD = 0.5;
function reach(f, t) {
  const n = f.want && G.notes.slice(G.first).find((o) => colOf(o, t) === f.c && !o.hit && !o.swiped && t <= untilOf(o)); if (!n || n.t > t + AHEAD) return;
  f.want = false; n.swiped = true; n.way = f.way; if (t >= n.t) { G.flash[n.c] = performance.now(); click(n, t); bind(f); }
}
function extra(points) { G.score += Math.round(points * boost(G.combo)); G.base += points; G.combo++; G.top = Math.max(G.top, G.combo); hud(); }
const learnt = (k) => { if (G.knows[k]) return; G.knows[k] = true; if (G.learnt) G.learnt(k); };
// Flick: after the tap the finger has SOON seconds to go FAR columns the way the tile points. Without it the tile is missed; the tap only says when.
const FAR = 0.28, SOON = 0.4;
function bind(f) { for (const q of G.flicks) if (!q.f && (!q.free || q.n.c === f.c)) { q.f = f; q.x = f.x; } }
function flickOf(f, t) { for (const q of G.flicks) if (q.f === f && (f.x - q.x) * q.n.flick >= FAR && t - q.t <= SOON) flicked(q); }
function flicked(q) { G.flicks = G.flicks.filter((o) => o !== q); q.n.flicked = true; q.n.wait = false; learnt('flick'); judge(q.i, q.n, q.n.c, q.e); flew(q.n); extra(FLICK); }
function unflicked(q) { G.flicks = G.flicks.filter((o) => o !== q); q.n.wait = false; q.n.hit = 3; judge(3, q.n, q.n.c); }
// Riding a slide: a finger has to stay near its path. Near is almost a column to each side, and losing it for a moment is all right.
const NEARBY = 0.85, LOST = 0.28, keys = new Set();
const rides = (c, t) => G.ride.some((n) => Math.abs(wayOf(n, t) - c) <= 1.3), near = (n, t) => { const x = wayOf(n, t); return [...fingers.values()].some((f) => Math.abs(f.x - 0.5 - x) <= NEARBY) || [...keys].some((c) => Math.abs(c - x) <= NEARBY); };
function ride(t) {
  for (const n of [...G.ride]) {
    const end = n.t + n.len, on = near(n, Math.min(t, end)); if (on) n.seen = Math.min(t, end); n.off = !on;
    while (n.turn < n.path.length && t >= n.t + n.path[n.turn][0] && (on || t > n.t + n.path[n.turn][0] + LOST)) { if (on) { learnt('slide'); turned(n, t); extra(TURN); } n.turn++; }
    if (t >= end || t - n.seen > LOST) letGo(n);
  }
}
function letGo(n) { G.ride = G.ride.filter((o) => o !== n); held(n, n.seen, wayOf(n, n.seen)); }
function follow(f, t) {   // a finger that holds a long tile keeps it; it moves on when the tile ends
  if (!G.run) return; flickOf(f, t);
  const on = G.ride.some((n) => { const x = wayOf(n, t), off = Math.abs(f.x - 0.5 - x); return off <= 1.3 && ![...fingers.values()].some((o) => o !== f && Math.abs(o.x - 0.5 - x) < off); }); if (on) f.want = false;   // the finger nearest to a slide rides it; another one may swipe from tile to tile meanwhile
  while ((on || !G.held[f.c]) && (f.x > f.c + 1.1 || f.x < f.c - 0.1)) { const from = f.c; f.way = f.x > f.c ? 1 : -1; f.c += f.way; if (!touched(from)) G.flash[from] = 0; if (!on) { f.want = true; reach(f, t); } }
  if (!on) reach(f, t);
}
function up(c, t) {
  const n = G.held[c]; if (!n) return; G.held[c] = null; held(n, t, c);
}
function held(n, t, c) {   // the end of a long tile: points for how much of it was held
  n.hit = 2;
  const part = Math.max(0, Math.min(1, (t - n.from) / n.len)), full = part > 0.88 ? 1 : part; if (full === 1) { buzz(10); ring(n.path ? endCol(n) : c); } G.score += Math.round(HOLD * full * boost(G.combo)); G.base += HOLD * full; n.held = full; hud();
}
const STARS = [0.45, 0.7, 0.88], calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function hud() { const s = G.max ? G.base / G.max : 0; [...el('got').children].forEach((e, i) => (e.className = s >= STARS[i] ? 'on' : '')); }

function frame() {
  if (!G.run) return; sync(); const t = G.now = timeAt(performance.now());
  while (G.first < G.notes.length && (G.notes[G.first].hit === 2 || G.notes[G.first].hit === 3 || (G.notes[G.first].hit === 1 && !G.notes[G.first].len))) G.first++;
  for (const f of fingers.values()) follow(f, t);
  for (let i = G.first; i < G.notes.length; i++) { const n = G.notes[i]; if (n.t > t) break;
    if (n.swiped && !n.hit) { G.flash[n.c] = performance.now(); click(n, n.t); if (n.len && !n.path && !touched(n.c)) up(n.c, n.t); }
    if (!n.hit && t > untilOf(n) + 0.05) {   // 0.05: a touch from before the end may still be on its way
      n.hit = 3; judge(3, n, n.c); } }
  if (G.errs.length > 2 || G.tally[3] > 2) el('hint').hidden = true;
  ride(t);
  for (const q of [...G.flicks]) if (t - q.t > SOON + 0.1) unflicked(q);   // 0.1: a touch may still be on its way
  if (!G.knows.slide || !G.knows.flick || G.told) {   // the first of a new kind is explained
    const n = G.notes.slice(G.first, G.first + 30).find((o) => ((o.path && !G.knows.slide) || (o.flick && !G.knows.flick)) && o.t - t < 1.6 && t < o.t + Math.max(o.len, 0.1) && o.hit < 2);
    if (n) { el('hint').textContent = n.path ? 'Hold it and follow the bend' : 'Touch it and flick the way it points. A tap alone does not count'; el('hint').className = 'high'; el('hint').hidden = false; G.told = true; } else if (G.told) { el('hint').hidden = true; G.told = false; }
  }
  G.held.forEach((n, c) => { if (n && t >= n.t + n.len) up(c, t); });
  if (!G.whole && !G.flicks.length && G.first === G.notes.length && G.tally[3] === 0 && G.notes.length > 9) { G.whole = true; G.mark = { at: performance.now(), big: '', text: 'Every tile!' }; }
  el('bar').value = Math.max(0, Math.min(1, t / G.dur)); if (timed() && el('clock').textContent !== clock(t)) el('clock').textContent = clock(t); draw(t);
  if (t > G.dur + 0.4) { finish(); return; }
  requestAnimationFrame(frame);
}

// taps: the time of the touch itself, not the time the page got to it
const touchAt = (e) => { const p = performance.now(), s = e.timeStamp; return timeAt(s > 0 && s <= p && p - s < 200 ? s : p); };
const fingers = new Map(), touched = (c) => [...fingers.values()].some((f) => f.c === c), across = (e) => { const r = board.getBoundingClientRect(); return (e.clientX - r.left) / r.width * 4; };   // f = { c: column, x: where it is, want: it slid in and has not clicked here yet, way: 1 when it last went right, -1 left }
board.addEventListener('pointerdown', (e) => { e.preventDefault(); const x = across(e), c = Math.max(0, Math.min(3, Math.floor(x))); const f = { c, x, want: false, way: 0 }; down(c, touchAt(e)); fingers.set(e.pointerId, f); bind(f); });
board.addEventListener('pointermove', (e) => { const f = fingers.get(e.pointerId); if (f) { f.x = Math.max(0, Math.min(3.99, across(e))); follow(f, touchAt(e)); } });
const lift = (e) => { const f = fingers.get(e.pointerId); if (!f) return; if (e.type === 'pointerup' && G.run) { f.x = Math.max(0, Math.min(3.99, across(e))); flickOf(f, touchAt(e)); } for (const q of G.flicks) if (q.f === f) { q.f = null; q.free = true; }   // another touch on it may still flick
  fingers.delete(e.pointerId); if (touched(f.c)) return; G.flash[f.c] = performance.now(); if (G.run) up(f.c, touchAt(e)); };
addEventListener('pointerup', lift); addEventListener('pointercancel', lift); board.addEventListener('contextmenu', (e) => e.preventDefault());
board.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
addEventListener('keydown', (e) => { if (!G.on || e.repeat) return; if (e.key === 'Escape') { if (el('paused').hidden) pauseGame(); else resumeGame(); return; } const c = KEYS.indexOf(e.key.toLowerCase()); if (c < 0 || !G.run) return; keys.add(c); const t = touchAt(e), q = G.flicks.find((q) => !q.f && q.n.c + q.n.flick === c && t - q.t <= SOON), tile = q && G.notes.slice(G.first).some((o) => !o.hit && colOf(o, t) === c && Math.abs(o.t - t) <= reachOf(o)); if (q) flicked(q); if (!q || tile) down(c, t); });   // on a keyboard a flick is the next key
addEventListener('keyup', (e) => { const c = KEYS.indexOf(e.key.toLowerCase()); if (c >= 0) keys.delete(c); if (c >= 0 && G.run) up(c, touchAt(e)); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
