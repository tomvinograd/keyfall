// Turns the sound of a song into tiles. Runs in a worker (app.js) and in node (tests/map.test.js).
// listen(): hears the note starts, the tempo and the beats.  makeMap(): picks which of them become tiles.
'use strict';
const RATE = 22050, N = 1024, HOP = 220, FRAME = HOP / RATE, BANDS = 36, M = 2048, STEP = 880, TOP = 372;   // M, STEP, TOP: the slower, finer look of lasting(), up to 4000 Hz

function fft(re, im) {   // in place, length = power of 2
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1, st = M / len;
    for (let k = 0; k < h; k++) {
      const c = COS[k * st], s = SIN[k * st];
      for (let i = k; i < n; i += len) {
        const j = i + h, xr = re[j] * c - im[j] * s, xi = re[j] * s + im[j] * c;
        re[j] = re[i] - xr; im[j] = im[i] - xi; re[i] += xr; im[i] += xi;
      }
    }
  }
}
const COS = new Float32Array(M / 2), SIN = new Float32Array(M / 2), WIN = new Float32Array(N), WIDE = new Float32Array(M);
for (let i = 0; i < M / 2; i++) { COS[i] = Math.cos(2 * Math.PI * i / M); SIN[i] = -Math.sin(2 * Math.PI * i / M); }
for (let i = 0; i < M; i++) WIDE[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / M);
for (let i = 0; i < N; i++) WIN[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function movingMean(a, r) {
  const o = new Float32Array(a.length); let s = 0, lo = 0, hi = 0;
  for (let i = 0; i < a.length; i++) {
    while (hi < Math.min(a.length, i + r + 1)) s += a[hi++];
    while (lo < i - r) s -= a[lo++];
    o[i] = s / (hi - lo);
  }
  return o;
}

function listen(x) {   // x = one channel at RATE
  let peak = 0; for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  const n = Math.max(0, Math.floor((x.length - N) / HOP) + 1), dur = x.length / RATE;
  if (peak < 1e-4 || n < 200) return { dur, bpm: 0, beats: [], ons: [], loud: [], sub: 4 };
  const edge = []; for (let b = 0; b <= BANDS; b++) edge.push(60 * Math.pow(9500 / 60, b / BANDS) * N / RATE);
  const flux = new Float32Array(n), pitch = new Float32Array(n), loud = new Float32Array(n), band = new Float32Array(n * BANDS);
  const re = new Float32Array(N), im = new Float32Array(N), hist = [0, 1, 2].map(() => new Float32Array(BANDS));
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < N; i++) { re[i] = x[k * HOP + i] / peak * WIN[i]; im[i] = 0; }
    fft(re, im);
    const now = hist[k % 3], old = hist[(k + 1) % 3]; let f = 0, p = 0, e = 0;   // compared with 2 frames ago
    for (let b = 0; b < BANDS; b++) {
      const a = Math.floor(edge[b]), z = Math.max(a + 1, Math.floor(edge[b + 1])); let s = 0;
      for (let i = a; i < z; i++) s += re[i] * re[i] + im[i] * im[i];
      e += s; band[k * BANDS + b] = Math.sqrt(s); const v = Math.log1p(20 * Math.sqrt(s / (z - a))), d = k > 1 ? v - old[b] : 0; now[b] = v;
      if (d > 0) { f += d; p += d * b; }
    }
    flux[k] = f; pitch[k] = f > 0 ? p / f / BANDS : 0; loud[k] = Math.sqrt(e);
  }
  // how much each moment stands out from its surroundings; quiet parts are lifted a little, silence is not
  const mean = movingMean(flux, 30), env = new Float32Array(n);
  for (let k = 0; k < n; k++) env[k] = Math.max(0, flux[k] - mean[k]);
  const near = movingMean(env.map((v) => v * v), 400); let all = 0; for (const v of near) all += v; all = Math.sqrt(all / n) || 1;
  for (let k = 0; k < n; k++) env[k] /= 0.6 * Math.max(Math.sqrt(near[k]), all * 0.25) + 0.4 * all;

  const at = (k) => (k * HOP + N / 2) / RATE + 0.004, ons = [];   // 0.004: measured on tunes with known times
  for (let k = 3; k < n - 3; k++) {
    const v = env[k]; if (v < 0.45) continue;
    let top = true; for (let j = -3; j <= 3; j++) if (env[k + j] > v || (j < 0 && env[k + j] === v)) top = false;
    if (!top) continue;
    const a = env[k - 1], c = env[k + 1], sh = (a - c) / (2 * (a - 2 * v + c) || -1);
    ons.push({ t: at(k + clamp(sh, -0.5, 0.5)), s: v, p: pitch[k], k });
  }

  // tempo: how well the song matches itself one beat later, leaning towards usual tempos
  const soft = movingMean(env, 1), maxLag = Math.min(n - 1, Math.ceil(60 / 55 / FRAME) * 4), ac = new Float32Array(maxLag + 2);
  for (let l = 20; l <= maxLag; l++) { let s = 0; for (let k = l; k < n; k++) s += soft[k] * soft[k - l]; ac[l] = s / (n - l); }
  const ac1 = (l) => { const i = Math.floor(l), f = l - i; return i + 1 > maxLag ? 0 : ac[i] * (1 - f) + ac[i + 1] * f; };
  let best = 0, per = 50;
  for (let l = 60 / 200 / FRAME; l <= 60 / 60 / FRAME; l += 0.1) {
    const oct = Math.log2(60 / (l * FRAME) / 118), s = (ac1(l) + 0.6 * ac1(2 * l) + 0.3 * ac1(3 * l) + 0.5 * ac1(4 * l)) * Math.exp(-0.5 * (oct / 0.75) ** 2);
    if (s > best) { best = s; per = l; }
  }
  // beats: the best chain of strong moments that are about one beat apart
  const score = new Float32Array(n), from = new Int32Array(n).fill(-1), lo = Math.round(per * 0.6), hi = Math.round(per * 1.6), cost = [];
  for (let d = lo; d <= hi; d++) cost[d] = -60 * Math.log(d / per) ** 2;
  for (let k = 0; k < n; k++) {
    let b = 0, f = -1;
    for (let d = lo; d <= hi && d <= k; d++) { const s = score[k - d] + cost[d]; if (s > b) { b = s; f = k - d; } }
    score[k] = soft[k] + b; from[k] = f;
  }
  let end = n - 1; for (let k = Math.max(0, n - Math.round(per * 1.5)); k < n; k++) if (score[k] > score[end]) end = k;
  const bk = []; for (let k = end; k >= 0; k = from[k]) bk.push(k); bk.reverse();
  while (bk.length && bk[0] - per > -per * 0.1) bk.unshift(Math.max(0, Math.round(bk[0] - per)));
  const beats = bk.map(at);
  // does the song divide a beat in 4, or in 3 (shuffle, 6/8)?
  const pow = (parts) => { let s = 0, c = 0; for (let i = 0; i + 1 < bk.length; i++) for (const p of parts) { const k = Math.round(bk[i] + (bk[i + 1] - bk[i]) * p); s += Math.max(soft[k] || 0, soft[k - 1] || 0, soft[k + 1] || 0); c++; } return s / (c || 1); };
  const sub = pow([1 / 3, 2 / 3]) > 1.25 * Math.max(pow([1 / 2]), pow([1 / 4, 3 / 4])) ? 3 : 4;
  lasting(x, peak, ons, band, edge);
  return { dur, bpm: 60 / (per * FRAME), beats, ons, loud, sub };
}

// How long does the tone that starts at each note go on (o.last, in seconds; 0 = a drum, or nothing new; o.tone: something in it is a tone)? The tone is followed by its own
// overtones, so drums over it do not end it. The next note of the tune does, and so does the same note played again.
function lasting(x, peak, ons, band, edge) {
  const n = Math.max(0, Math.floor((x.length - M) / STEP) + 1), m = new Float32Array(n * TOP), re = new Float32Array(M), im = new Float32Array(M);
  for (let k = 0; k < n; k += 2) {   // two moments in one transform
    const two = k + 1 < n; for (let i = 0; i < M; i++) { re[i] = x[k * STEP + i] / peak * WIDE[i]; im[i] = two ? x[(k + 1) * STEP + i] / peak * WIDE[i] : 0; } fft(re, im);
    for (let b = 1; b < TOP; b++) { const a = re[b], c = im[b], d = re[M - b], e = im[M - b]; m[k * TOP + b] = Math.sqrt((a + d) ** 2 + (c - e) ** 2) / 2; if (two) m[(k + 1) * TOP + b] = Math.sqrt((c + e) ** 2 + (d - a) ** 2) / 2; }
  }
  const wide = (b) => 1 + Math.round(b * 0.012), near = (k, b) => { let v = 0; for (let i = Math.max(1, b - wide(b)); i <= Math.min(TOP - 1, b + wide(b)); i++) v = Math.max(v, m[k * TOP + i]); return v; };
  const around = (k, b) => { const r = 8 + Math.round(b * 0.06), a = Math.max(4, b - r), z = Math.min(TOP - 1, b + r); let s = 0; for (let i = a; i <= z; i++) s += m[k * TOP + i]; return s / (z - a + 1); };
  const sum = (P) => P.reduce((s, q) => s + q.w, 0), slot = (b) => { let i = 0; while (i < BANDS - 1 && edge[i + 1] * M / N <= b) i++; return i; };
  const info = ons.map((o) => {   // the overtones that are new at this note, strongest first
    const k = Math.ceil((o.t + 0.012) * RATE / STEP), before = Math.max(0, Math.floor((o.t * RATE - M + 300) / STEP)), pk = []; if (k + 1 >= n) return { P: [], w: 0, all: 0, k: n - 1, before };
    for (let b = 14; b < TOP - 3; b++) {
      const at = (i) => (m[k * TOP + i] + m[(k + 1) * TOP + i]) / 2, v = at(b); if (v < 1e-3 || at(b - 1) > v || at(b + 1) > v || at(b - 2) > v || at(b + 2) > v) continue;
      if (v >= 3 * around(k, b) || v >= 3 * around(k + 1, b)) pk.push({ b, v, w: v * Math.sqrt(b), fresh: v > 1.6 * near(before, b) });
    }
    const best = pk.sort((a, b) => b.w - a.w).slice(0, 8), P = best.filter((q) => q.fresh); return { P, w: sum(P), all: sum(best), k, before };
  });
  ons.forEach((o, i) => {
    const I = info[i]; o.last = 0; o.tone = I.P.length > 0; if (!I.P.length || I.w < 0.4 * I.all) return;
    let end = I.k, miss = 0;
    for (let k = I.k; k < Math.min(n, I.k + 75); k++) { let v = 0; for (const q of I.P) { const u = near(k, q.b); if (u > 1.6 * around(k, q.b)) v += Math.min(u, q.v) / q.v * q.w; } if (v >= 0.45 * I.w) { end = k; miss = 0; } else if (++miss > 3) break; }
    let e = (end * STEP + M / 2) / RATE; const slots = [...new Set(I.P.map((q) => slot(q.b)))];
    for (let j = i + 1; j < ons.length && ons[j].t < e; j++) {
      const q = ons[j], J = info[j]; if (q.t < o.t + 0.06) continue;
      const other = sum(J.P.filter((a) => !I.P.some((z) => Math.abs(z.b - a.b) <= wide(a.b)))); let was = 0, is = 0; for (const a of I.P) { was += near(J.before, a.b) * Math.sqrt(a.b); is += near(J.k, a.b) * Math.sqrt(a.b); }
      const level = (a, z, f) => { let v = f === Math.min ? 1e9 : 0, c = 0; for (let k = Math.max(0, q.k + a); k <= Math.min(band.length / BANDS - 1, q.k + z); k++) { let s = 0; for (const b of slots) s += band[k * BANDS + b]; if (f) v = f(v, s); else v += s; c++; } return f ? v : v / (c || 1); };
      const old = level(-16, -7), dip = level(-6, 0, Math.min), now = level(3, 8);   // a short hole, then as loud as before = played again
      if (other >= 0.6 * I.w || is > 1.5 * was || (dip < 0.72 * old && now > 0.8 * old)) { e = q.t; break; }
    }
    o.last = Math.max(0, e - o.t);
  });
}

// holds = how many tiles may be long, hold = the longest one, in beats
// faint = a sound weaker than this does not end a long tile (none: every sound ends it)
// same = two tiles in one column are never closer than this; the height of the tiles in game.js depends on it (APART)
// slides = how many of the long tiles go over to other columns, turns = how often one of them may do it, every = after so many seconds without one a few single notes become one, bend = seconds between its turns at least
// flicks = seconds between two flick tiles at least, free = the time after one before the next tile
// gap = shortest time between tiles, rate = tiles a second, fall = seconds a tile needs to reach the line
const LEVELS = {
  easy: { same: 0.6, gap: 0.24, rate: 2.6, fall: 1.7, w: [1.4, 0.8, 0.2], pairs: 0, holds: 0.4, hold: 3, slides: 0.7, turns: 1, every: 9, bend: 0.42, flicks: 8, free: 0.6 },
  normal: { same: 0.5, gap: 0.16, rate: 4.8, fall: 1.4, w: [1.3, 1, 0.55], pairs: 0.06, holds: 0.35, hold: 3, slides: 0.75, turns: 2, every: 7, bend: 0.34, flicks: 6, free: 0.42 },
  hard: { same: 0.42, gap: 0.11, rate: 6, fall: 1.25, w: [1.25, 1, 0.65], pairs: 0.08, holds: 0.3, hold: 3, faint: 0.7, slides: 0.8, turns: 3, every: 6, bend: 0.25, flicks: 5, free: 0.33 },
  extreme: { same: 0.36, gap: 0.08, rate: 9, fall: 1.15, w: [1.15, 1, 0.85], pairs: 0.12, holds: 0.3, hold: 3, faint: 0.7, slides: 0.8, turns: 4, every: 5, bend: 0.21, flicks: 4, free: 0.27 },
};
const LONG = 0.36;   // a shorter one is an ordinary tile
const FREE = 0.18;   // after a long tile: time to lift the finger
const ONTO = 0.16, BEND = 0.16;   // a slide starts to bend this many seconds before a turn, and ends as long after it, or less when turns are close (game.js)

function makeMap(L, level) {
  const C = LEVELS[level], { beats, sub } = L, spots = [];
  // 1. note starts that sit on the beat or on an even part of it
  let j = 0;
  for (let i = 0; i + 1 < beats.length; i++) for (let q = 0; q < sub; q++) {
    const len = beats[i + 1] - beats[i], g = beats[i] + len * q / sub, r = Math.min(0.045, len / sub * 0.45); let o = null;
    while (j < L.ons.length && L.ons[j].t < g - 0.2) j++;
    for (let m = j; m < L.ons.length && L.ons[m].t <= g + r; m++) if (L.ons[m].t >= g - r && (!o || L.ons[m].s > o.s)) o = L.ons[m];
    if (o) spots.push({ t: g + (o.t - g) * 0.75, s: o.s, p: o.p, k: o.k, last: o.last, tone: o.tone, w: o.s * (o.last > LONG + FREE ? 1.5 : 1) * C.w[q === 0 ? 0 : sub === 3 ? 1 : q === 2 ? 1 : 2], beat: len, main: q === 0 });
  }
  // clear notes between those parts get a tile too, exactly where they sound
  const seen = spots.map((s) => s.t); let y = 0;
  for (const o of L.ons) { while (y + 1 < seen.length && seen[y + 1] <= o.t) y++; if (o.s >= 1 && beats.length && Math.min(Math.abs(o.t - (seen[y] ?? -9)), Math.abs((seen[y + 1] ?? 1e9) - o.t)) >= 0.08) spots.push({ t: o.t, s: o.s, p: o.p, k: o.k, last: o.last, tone: o.tone, w: o.s * (o.last > LONG + FREE ? 1.5 : 1) * C.w[2] * 0.9, beat: 60 / L.bpm, main: false }); }
  // 2. in every stretch of 4 beats take the strongest ones; busy parts of the song get more tiles
  const avg = L.ons.reduce((a, o) => a + o.s, 0) / (L.dur || 1), notes = [];
  for (let i = 0; i + 1 < beats.length; i += 4) {
    const a = i === 0 ? -1 : beats[i] - 0.05, z = i + 4 < beats.length ? beats[i + 4] - 0.05 : 1e9, here = spots.filter((s) => s.t >= a && s.t < z);
    const len = beats[Math.min(i + 4, beats.length - 1)] - beats[i], busy = here.reduce((x, s) => x + s.s, 0) / (len * avg || 1);
    let left = Math.max(1, Math.round(C.rate * len * clamp(0.4 + 0.6 * busy, 0.5, 1.35)));
    for (const s of here.sort((x, y) => y.w - x.w)) {
      if (!left) break;
      if (notes.some((o) => Math.abs(o.t - s.t) < C.gap)) continue;
      notes.push({ ...s }); left--;
    }
  }
  notes.sort((a, b) => a.t - b.t);
  // 3. columns: higher sounds go right, lower ones go left, compared with the tiles around
  const last = [-9, -9, -9, -9]; let prev = 1, heldTo = -9, holds = 0, slides = 0, slid = 0;
  const strong = notes.filter((o) => o.main).map((o) => o.s).sort((a, b) => b - a), out = [], pairMin = strong[Math.floor(notes.length * C.pairs)] ?? 1e9;
  let quiet = -9;   // no tile before this: a finger is holding
  const lengthOf = (o, i) => {   // how long the tile for this note may be; 0 = an ordinary one
    const e = (a, b) => { let s = 0, m = 0; for (let k = Math.round(a / FRAME); k < b / FRAME; k++) { s += L.loud[k] || 0; m++; } return s / (m || 1); };
    const start = e(o.t, o.t + 0.12), wall = L.ons.find((q) => q.t > o.t + 0.06 && q.s >= (C.faint || 0)), room = Math.min(o.beat * C.hold, (wall ? wall.t : L.dur) - o.t - FREE); let on = 0.1;
    while (on < room && e(o.t + on, o.t + on + 0.1) > 0.3 * start) on += 0.05;
    on = Math.min(on, room);
    if (o.last > LONG) { const after = notes.slice(i + 1).find((q) => q.t > o.t + o.last - 0.06); on = Math.max(on, Math.min(3, o.last, (after ? after.t : L.dur) - o.t - FREE)); }
    return on > LONG ? on : 0;
  };
  notes.forEach((o, i) => {
    if (o.t < quiet) return;
    const w = notes.slice(Math.max(0, i - 6), i + 7), rank = w.filter((q) => q.p < o.p).length / Math.max(1, w.length - 1);
    let c = clamp(Math.floor(rank * 4), 0, 3); const before = notes[i - 1], next = notes[i + 1];
    if (before && c === prev && Math.abs(o.p - before.p) > 0.02) c = clamp(c + (o.p > before.p ? 1 : -1), 0, 3);
    if (o.t - last[c] < C.same || (c === prev && last.filter((t) => t > -9).length && out.length > 1 && out[out.length - 2].c === c)) {
      const free = [0, 1, 2, 3].filter((q) => q !== c && o.t - last[q] >= C.same).sort((a, b) => Math.abs(a - c) - Math.abs(b - c) || last[a] - last[b]); if (free.length) c = free[0]; else return;
    }
    const start = c;
    // 4. long tiles: a tone that goes on until the tune moves (o.last; drums may play over it), or any sound with silence after it
    let gap = (next ? next.t : L.dur) - o.t, len = holds < 1 + out.length * C.holds ? lengthOf(o, i) : 0; const path = [];
    let col = c, at = i, from = o; const held = !!len;
    const lane = (t, up, far) => { const free = (q) => q >= 0 && q < 4 && [0, 1, 2, 3].every((z) => z === col || (z - col) * (q - col) < 0 || Math.abs(z - col) > Math.abs(q - col) || t - BEND - last[z] >= C.same * 0.8); return [far ? 2 * up : up, up, -up].map((d) => col + d).find(free); };
    const turn = (t, up, far) => { const q = lane(t, up, far); if (q === undefined) return false; last[col] = t + BEND; path.push([t - o.t, q]); col = q; return true; };
    const goes = (q, p) => turn(q.t, q.p >= p.p ? 1 : -1, C.turns > 2 && Math.abs(q.p - p.p) > 0.08 && q.t - p.t > 0.5);
    if (len && slides < (holds + 1) * C.slides) {   // a slide: when the tune goes on to its next held note, the tile goes on to another column at that moment
      while (path.length < C.turns) {
        const j = notes.findIndex((q, k) => k > at && q.t > from.t + from.last - 0.06), q = notes[j]; if (j < 0 || from.last <= LONG || q.last <= LONG || q.t - from.t - from.last > 0.15 || q.t - from.t < C.bend || q.t - o.t > 3) break;
        const z = !C.faint && notes.slice(j + 1).find((v) => v.tone), more = Math.min(lengthOf(q, j), (z ? z.t : L.dur) - q.t - FREE); if (more < C.bend || !goes(q, from)) break; len = q.t + more - o.t; from = q; at = j;
      }
      if (!path.length) for (const line of [beats, beats.map((b, k) => (b + (beats[k + 1] ?? 1e9)) / 2)]) {   // one tone alone turns on the beats, or between them
        let was = o.t, up = next && next.p < o.p ? -1 : 1; if (!path.length) for (const b of line) if (path.length < C.turns && b - was >= C.bend && o.t + len - b >= 0.24) { if (!turn(b, up, false)) break; was = b; if (path.length === 2) up = -up; }
      }
    } else if (!len && o.last > 0 && o.t - slid > C.every) {   // single notes with some room between them: one tile that turns on each of them, so none is lost
      const tone = (k) => { while (notes[k] && !notes[k].tone) k++; return k; };   // drums between them get no tile, as under every long one
      for (let k = tone(i + 1); path.length < Math.max(2, C.turns); k = tone(k + 1)) { const q = notes[k], z = notes[tone(k + 1)]; if (!q || q.t - from.t < C.bend || q.t - from.t > 0.85 || (z ? z.t : L.dur) - q.t < FREE + 0.16 || !goes(q, from)) break; from = q; at = k; }
      if (path.length) { const z = notes[tone(at + 1)]; len = from.t - o.t + Math.min(Math.max(0.2, from.last), 0.5, (z ? z.t : L.dur) - from.t - FREE); }
    }
    if (len) {
      if (held) holds++; if (path.length) { if (held) slides++; slid = o.t + len; c = col; }
      quiet = o.t + len + FREE; gap = len + FREE;
    }
    out.push({ t: o.t, c: path.length ? start : c, len, ...(path.length && { path }) }); last[c] = o.t + len;
    // 5. two at once on the strongest beats
    if (!len && C.pairs && o.main && o.s > pairMin && o.t > heldTo && (!before || o.t - before.t > 0.22) && gap > 0.22) {
      const c2 = [(c + 2) % 4, (c + 1) % 4, (c + 3) % 4].find((q) => o.t - last[q] >= C.same); if (c2 !== undefined) { out.push({ t: o.t, c: c2, len: 0 }); last[c2] = o.t; }
    }
    if (len) heldTo = o.t + len; prev = c;
  });
  // 6. flick tiles: strong single notes with a little room after them, pointing to the next tile, never off the screen.
  // In busy songs, after twice as long without one, also without that room when the next tile is right beside it: the flick carries the finger onto it
  const force = new Map(notes.map((o) => [o.t, o])), usual = notes.map((o) => o.s).sort((a, b) => a - b)[notes.length >> 1] || 0; let flicked = -9;
  out.forEach((n, i) => {
    const a = out[i - 1], z = out[i + 1], o = force.get(n.t); if (n.len || !z || n.t - flicked < C.flicks || !o) return;
    const y = out[i + 2], before = a ? n.t - a.t - a.len : 9, room = z.t - n.t >= C.free && before >= 0.2 && o.s >= usual;
    if (!room && (n.t - flicked < C.flicks * 2 || o.s < usual * 0.8 || Math.abs(z.c - n.c) !== 1 || z.t - n.t < ONTO || before < 0.1 || (y && y.t - z.t < 0.1))) return;
    n.flick = n.c === 0 ? 1 : n.c === 3 ? -1 : z.c !== n.c ? Math.sign(z.c - n.c) : n.c === 1 ? 1 : -1; flicked = n.t;
  });
  return out;
}

const allMaps = (x) => { const L = listen(x), m = {}; for (const k in LEVELS) m[k] = makeMap(L, k); return { dur: L.dur, bpm: L.bpm, beats: L.beats, maps: m }; };
if (typeof module !== 'undefined') module.exports = { RATE, LEVELS, FREE, listen, makeMap, allMaps };
else if (typeof WorkerGlobalScope !== 'undefined') onmessage = (e) => { try { postMessage(allMaps(e.data)); } catch (x) { postMessage({ error: String(x) }); } };
