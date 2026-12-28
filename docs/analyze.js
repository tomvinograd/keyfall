// Turns the sound of a song into tiles. Runs in a worker (app.js) and in node (tests/map.test.js).
// listen(): hears the note starts, the tempo and the beats.  makeMap(): picks which of them become tiles.
'use strict';
const RATE = 22050, N = 1024, HOP = 220, FRAME = HOP / RATE, BANDS = 36, M = 2048, STEP = 880, TOP = 372, TONES = 145;   // M, STEP, TOP: the slower, finer look of lasting(), up to 4000 Hz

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
  const tall = new Float32Array((n + 1 >> 1) * TONES), spot = Array.from({ length: TONES }, (_, i) => 220 * 2 ** (i / 36) * N / RATE);   // a picture of the pitch at every second moment, for zips()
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
    if (k % 2 === 0) for (let i = 0; i < TONES; i++) { const p = Math.floor(spot[i]), q = spot[i] - p; tall[(k >> 1) * TONES + i] = Math.sqrt(Math.hypot(re[p], im[p]) * (1 - q) + Math.hypot(re[p + 1], im[p + 1]) * q); }
    flux[k] = f; pitch[k] = f > 0 ? p / f / BANDS : 0; loud[k] = Math.sqrt(e);
  }
  // how much each moment stands out from its surroundings; quiet parts are lifted a little, silence is not
  const mean = movingMean(flux, 30), env = new Float32Array(n);
  for (let k = 0; k < n; k++) env[k] = Math.max(0, flux[k] - mean[k]);
  const near = movingMean(env.map((v) => v * v), 400); let all = 0; for (const v of near) all += v; all = Math.sqrt(all / n) || 1;
  for (let k = 0; k < n; k++) env[k] /= 0.6 * Math.max(Math.sqrt(Math.max(0, near[k])), all * 0.25) + 0.4 * all;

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
  const glides = lasting(x, peak, ons, band, edge); zips(ons, tall, n + 1 >> 1);
  return { dur, bpm: 60 / (per * FRAME), beats, ons, loud, sub, glides };
}

// o.zip: a sound that shoots up or down in less than a fifth of a second, in semitones, or 0. The whole picture of the pitch (3 steps in a semitone) moves along with it
function zips(ons, tall, n) {
  const flat = (k) => { const a = tall.subarray(k * TONES, k * TONES + TONES), m = movingMean(a, 6), v = new Float32Array(TONES); let s = 0; for (let i = 0; i < TONES; i++) { v[i] = Math.max(0, a[i] - m[i]); s += v[i] * v[i]; } s = Math.sqrt(s) || 1; for (let i = 0; i < TONES; i++) v[i] /= s; return v; };
  for (const o of ons) {
    o.zip = 0; const k0 = Math.round(o.k / 2) + 1; if (o.s < 0.8 || k0 + 11 >= n) continue; const F = []; for (let i = 0; i < 11; i++) F.push(flat(k0 + i));
    const moves = []; for (let i = 0; i + 2 < 11; i++) {   // from each moment to 0.04 seconds later
      let best = 0, top = 0, zero = 0; for (let d = -9; d <= 9; d++) { let c = 0; for (let b = Math.max(0, -d); b < Math.min(TONES, TONES - d); b++) c += F[i][b] * F[i + 2][b + d]; if (!d) zero = c; if (c > top) { top = c; best = d; } } moves.push(top > 0.45 && top > 1.3 * zero ? best / 3 : 0);
    }
    for (const up of [1, -1]) { let run = 0, sum = 0; for (const v of moves) { if (v * up >= 0.6) { run++; sum += v / 2; } else { run = 0; sum = 0; } if (run >= 3 && Math.abs(sum) > Math.max(2.9, Math.abs(o.zip))) o.zip = sum; } }
  }
}

// How long does the tone that starts at each note go on (o.last, in seconds; 0 = a drum, or nothing new; o.tone: it is a note, not a drum)? The tone is followed by its own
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
    const I = info[i]; o.last = 0; o.tone = false; if (!I.P.length || I.w < 0.33 * I.all) return;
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
    o.last = Math.max(0, e - o.t); o.tone = o.last > 0.1;   // a drum rings out sooner
  });
  // o.step: how many semitones the tune goes at this note: the tones that stop here against those that begin here. 0 = none, or not clear
  const exact = (k, b) => { let i = b; for (let j = b - 2; j <= b + 2; j++) if (m[k * TOP + j] > m[k * TOP + i]) i = j; const l = m[k * TOP + i - 1], v = m[k * TOP + i], c = m[k * TOP + i + 1]; return 12 * Math.log2(i + clamp((l - c) / (2 * (l - 2 * v + c) || -1), -0.5, 0.5)); };
  let heard = null;   // the last tone and when it ended, for a tune with small gaps
  ons.forEach((o, i) => {
    const I = info[i], k = I.before, z = Math.min(n - 1, I.k + 1), gone = []; o.step = 0; if (!I.P.length || k < 2) return;
    for (let b = 12; b < TOP - 3; b++) { const v = m[k * TOP + b]; if (v < 1e-3 || v < m[k * TOP + b - 1] || v <= m[k * TOP + b + 1] || v < 3 * around(k, b) || near(z, b) > 0.5 * v) continue; gone.push([exact(k, b), v * Math.sqrt(b)]); }
    gone.sort((a, b) => b[1] - a[1]).splice(8); const come = I.P.map((q) => [exact(I.k, q.b), q.w]); let A = gone.reduce((x, q) => x + q[1], 0); const B = come.reduce((x, q) => x + q[1], 0); if (B < 0.25 * I.all || o.last < 0.1) return; const was = heard; heard = { t: o.t, z: o.t + o.last, come }; if (!A && was && o.t - was.t < 1.3 && o.t > was.z) gone.push(...was.come); A ||= gone.reduce((x, q) => x + q[1], 0); if (!A) return;
    let best = 0, top = 0, next = 0; const val = []; for (let d = -14; d <= 14; d += 0.25) { let v = 0; for (const [p, w] of gone) for (const [q, u] of come) { const e = q - p - d; if (Math.abs(e) < 0.7) v += Math.min(w / A, u / B) * Math.exp(-e * e * 10); } v *= 1 - Math.abs(d) / 45; val.push([d, v]); if (v > top) { top = v; best = d; } }
    for (const [d, v] of val) if (d * best < 0) next = Math.max(next, v); if (top > 0.35 && next < 0.8 * top && Math.abs(best) > 0.7) { const mid = (Q) => Q.reduce((x, q) => x + q[0] * q[1], 0) / Q.reduce((x, q) => x + q[1], 0), way = mid(come) - mid(gone); if (way * best > 0 || Math.abs(way) < 3) o.step = best; }   // and what begins is not clearly on the other side of what stops
  });
  // Where does the pitch glide? Every clear line in the sound is followed from moment to moment; a glide is where several lines bend the same way together
  // (a sung or played note always has overtones that move with it). [{ a, z: from and to when, d: semitones, share: how much of what is heard moves }]
  const lines = [], sum1 = new Float32Array(n); let open = [];
  for (let k = 0; k < n; k++) {
    let top = 0; for (let b = 10; b < TOP - 3; b++) top = Math.max(top, m[k * TOP + b] * Math.sqrt(b)); const pk = [];
    if (top > 0.02) for (let b = 10; b < TOP - 3; b++) { const v = m[k * TOP + b], l = m[k * TOP + b - 1], r = m[k * TOP + b + 1], w = v * Math.sqrt(b); if (v < l || v <= r || w < 0.045 * top || v < 2.6 * around(k, b)) continue; pk.push({ s: 12 * Math.log2(b + clamp((l - r) / (2 * (l - 2 * v + r) || -1), -0.5, 0.5)), w }); sum1[k] += w; }
    pk.sort((x, y) => y.w - x.w); const go = [];
    for (const q of open.sort((x, y) => y.w - x.w)) {   // each line goes on to the nearest peak
      const e = q.s.length - 1, want = q.s[e] + (e ? clamp(q.s[e] - q.s[e - 1], -1.3, 1.3) * 0.6 : 0); let best = null, d = e && Math.abs(q.s[e] - q.s[e - 1]) > 0.5 ? 1.3 : 0.9; for (const p of pk) if (!p.used && Math.abs(p.s - want) < d && p.w > 0.3 * q.w && p.w < 4 * q.w) { d = Math.abs(p.s - want); best = p; }
      if (best) { best.used = true; q.s.push(best.s); q.ws.push(best.w); q.w = best.w; go.push(q); } else if (q.s.length > 3) lines.push(q);
    }
    for (const p of pk) if (!p.used) go.push({ k, s: [p.s], ws: [p.w], w: p.w }); open = go;
  }
  lines.push(...open.filter((q) => q.s.length > 3));
  const bend = [];   // the parts of the lines that keep going up, or down
  for (const q of lines) for (const up of [1, -1]) for (let i = 1; i < q.s.length; i++) { if ((q.s[i] - q.s[i - 1]) * up < 0.12) continue; let e = i; while (e + 1 < q.s.length && (q.s[e + 1] - q.s[e]) * up > 0.12) e++; const d = q.s[e] - q.s[i - 1]; if (Math.abs(d) >= 1.1 && e - i >= 1) bend.push({ a: q.k + i - 1, z: q.k + e, d, s: q.s[i - 1], w: q.ws.slice(i - 1, e + 1).reduce((x, y) => x + y, 0) }); i = e; }
  bend.sort((x, y) => y.w - x.w); const glides = [];
  for (const q of bend) { if (q.in) continue; const with_ = bend.filter((p) => !p.in && p.d * q.d > 0 && Math.min(p.z, q.z) - Math.max(p.a, q.a) >= 0.5 * Math.min(p.z - p.a, q.z - q.a) && Math.abs(p.d - q.d) < 0.45 * Math.max(Math.abs(p.d), Math.abs(q.d)) + 0.3); for (const p of with_) p.in = true;
    const far = with_.filter((p, i) => with_.every((o, j) => j >= i || Math.abs(o.s - p.s) > 1.7)).length; let all = 0; for (let k = q.a; k <= q.z; k++) all += sum1[k]; const share = with_.reduce((x, p) => x + p.w, 0) / all; if (far > 1 ? share >= (q.z - q.a > 2 ? 0.17 : 0.27) : share >= 0.35 && q.z - q.a > 2 && Math.abs(q.d) > 1.8) glides.push({ a: (q.a * STEP + M / 2) / RATE, z: (q.z * STEP + M / 2) / RATE, d: q.d, n: far, share, lines: with_.map((p) => p.s) }); }
  return glides.sort((x, y) => x.a - y.a);
}

// holds = how many tiles may be long, hold = the longest one, in beats
// faint = a sound weaker than this does not end a long tile (none: every sound ends it)
// same = two tiles in one column are never closer than this; the height of the tiles in game.js depends on it (APART)
// turns = how often a slide may bend, bend = seconds between its turns at least
// flicks = seconds between two flick tiles at least, free = the time after one before the next tile
// gap = shortest time between tiles, rate = tiles a second, fall = seconds a tile needs to reach the line
const LEVELS = {
  easy: { same: 0.6, gap: 0.24, rate: 2.6, fall: 1.7, w: [1.4, 0.8, 0.2], pairs: 0, holds: 0.4, hold: 3, turns: 1, bend: 0.42, flicks: 3, free: 0.6 },
  normal: { same: 0.5, gap: 0.16, rate: 4.8, fall: 1.4, w: [1.3, 1, 0.55], pairs: 0.06, holds: 0.35, hold: 3, turns: 2, bend: 0.34, flicks: 2.2, free: 0.42 },
  hard: { same: 0.42, gap: 0.11, rate: 6, fall: 1.25, w: [1.25, 1, 0.65], pairs: 0.08, holds: 0.3, hold: 3, faint: 0.7, turns: 3, bend: 0.25, flicks: 1.7, free: 0.33 },
  extreme: { same: 0.36, gap: 0.08, rate: 9, fall: 1.15, w: [1.15, 1, 0.85], pairs: 0.12, holds: 0.3, hold: 3, faint: 0.7, turns: 4, bend: 0.21, flicks: 1.3, free: 0.27 },
};
const LONG = 0.36;   // a shorter one is an ordinary tile
const FREE = 0.18;   // after a long tile: time to lift the finger
const TAIL = 0.14, LIFT = 0.13;   // a slide goes on at least this long after its last bend, and then there is time to lift the finger
const ONTO = 0.16, BEND = 0.16;   // a slide starts to bend this many seconds before a turn, and ends as long after it, or less when turns are close (game.js)

function makeMap(L, level) {
  const C = LEVELS[level], { beats, sub } = L, spots = [];
  // 1. note starts that sit on the beat or on an even part of it
  let j = 0;
  for (let i = 0; i + 1 < beats.length; i++) for (let q = 0; q < sub; q++) {
    const len = beats[i + 1] - beats[i], g = beats[i] + len * q / sub, r = Math.min(0.045, len / sub * 0.45); let o = null;
    while (j < L.ons.length && L.ons[j].t < g - 0.2) j++;
    for (let m = j; m < L.ons.length && L.ons[m].t <= g + r; m++) if (L.ons[m].t >= g - r && (!o || L.ons[m].s > o.s)) o = L.ons[m];
    if (o) spots.push({ t: g + (o.t - g) * 0.75, s: o.s, p: o.p, k: o.k, last: o.last, tone: o.tone, step: o.step, zip: o.zip, w: o.s * (o.last > LONG + FREE ? 1.5 : 1) * C.w[q === 0 ? 0 : sub === 3 ? 1 : q === 2 ? 1 : 2], beat: len, main: q === 0 });
  }
  // clear notes between those parts get a tile too, exactly where they sound
  const seen = spots.map((s) => s.t); let y = 0;
  for (const o of L.ons) { while (y + 1 < seen.length && seen[y + 1] <= o.t) y++; if (o.s >= 1 && beats.length && Math.min(Math.abs(o.t - (seen[y] ?? -9)), Math.abs((seen[y + 1] ?? 1e9) - o.t)) >= 0.08) spots.push({ t: o.t, s: o.s, p: o.p, k: o.k, last: o.last, tone: o.tone, step: o.step, zip: o.zip, w: o.s * (o.last > LONG + FREE ? 1.5 : 1) * C.w[2] * 0.9, beat: 60 / L.bpm, main: false }); }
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
  const last = [-9, -9, -9, -9]; let prev = 1, heldTo = -9, holds = 0;
  const strong = notes.filter((o) => o.main).map((o) => o.s).sort((a, b) => b - a), out = [], pairMin = strong[Math.floor(notes.length * C.pairs)] ?? 1e9;
  let flowed = -9, quiet = -9;   // no tile before this: a finger is holding
  const lengthOf = (o, i) => {   // how long the tile for this note may be; 0 = an ordinary one
    const e = (a, b) => { let s = 0, m = 0; for (let k = Math.round(a / FRAME); k < b / FRAME; k++) { s += L.loud[k] || 0; m++; } return s / (m || 1); };
    const start = e(o.t, o.t + 0.12), wall = L.ons.find((q) => q.t > o.t + 0.06 && q.s >= (C.faint || 0)), room = Math.min(o.beat * C.hold, (wall ? wall.t : L.dur) - o.t - FREE); let on = 0.1;
    while (on < room && e(o.t + on, o.t + on + 0.1) > 0.3 * start) on += 0.05;
    on = Math.min(on, room);
    if (o.last > LONG) { const after = notes.slice(i + 1).find((q) => q.t > o.t + o.last - 0.06); on = Math.max(on, Math.min(3, o.last, (after ? after.t : L.dur) - o.t - FREE)); }
    return on > LONG ? on : 0;
  };
  // A slide is where the sound itself moves: a glide in pitch bends it at that moment, and so does a held tone that goes over into the next one
  const slideOf = (o, i, len) => {
    const turns = []; let end = o.t + len, at = i, from = o;
    const tone = (k) => { while (notes[k] && !notes[k].tone) k++; return notes[k]; };   // the next note of the tune; drums get no tile, as under every long one
    while (turns.length < C.turns) {
      const was = turns.length ? turns[turns.length - 1].t : o.t, soon = was + (turns.length ? C.bend : 0.2), z = tone(at + 1);
      const g = L.glides.find((q) => q.z > soon && (q.a + q.z) / 2 > was + 0.02 && q.a >= o.t - 0.1), t = g && Math.max(soon, (g.a + g.z) / 2);
      if (g && t <= g.z + 0.06 && g.a <= Math.max(end, from.t + from.last, was + 0.25) + 0.12 && (!z || (z.t > g.a - 0.1 && !(z.zip && z.t < g.z)))) { turns.push({ t, d: g.d }); end = Math.max(end, g.z + 0.16, t + 0.22); while (notes[at + 1] && notes[at + 1].t < g.z + 0.08) at++; continue; }
      if (z && turns.length && z.step && z.t < Math.max(was + TAIL, end - 0.1) + LIFT && z.t - was >= C.bend) { turns.push({ t: z.t, d: z.step }); end = z.t + Math.min(Math.max(TAIL, z.last), 0.5); from = z; at = notes.indexOf(z); continue; }   // the tune steps on right after a bend: it bends there too, so that note is not lost
      const j = notes.findIndex((q, k) => k > at && q.t > from.t + from.last - 0.06), q = notes[j];
      if (j < 0 || notes.slice(at + 1, j).some((v) => v.tone) || (o.t - flowed < 2 * o.beat && from.last < 0.6) || from.last < 0.3 || q.last < 0.1 || q.t - from.t - from.last > 0.12 || q.t < soon || q.t - o.t > 3) break;
      const d = q.step, y = !C.faint && tone(j + 1), more = Math.min(Math.max(lengthOf(q, j), q.last), (y ? y.t : L.dur) - q.t - LIFT); if (!d || (more < TAIL && !(y.step && y.t - q.t >= C.bend && turns.length + 1 < C.turns))) break;
      turns.push({ t: q.t, d }); end = q.t + Math.max(more, TAIL); from = q; at = j; 
    }
    const z = tone(at + 1), room = (z ? z.t : L.dur) - LIFT; while (turns.length && turns[turns.length - 1].t + TAIL > room) turns.pop();
    return turns.length ? { turns, end: Math.max(turns[turns.length - 1].t + TAIL, Math.min(end, room)) } : null;
  };
  // A flick is for a sound that goes like one: a short one that zips up or down, the end of a quick run, a hit after which it stops, and a hit far above all others around it
  const mean = (a, b) => { let s = 0, m = 0; for (let k = Math.max(0, Math.round(a / FRAME)); k < b / FRAME; k++) { s += L.loud[k] || 0; m++; } return s / (m || 1); };
  const flickOf = (o, i) => {   // [how sure, direction]
    const g = L.glides.find((q) => q.a > o.t - 0.09 && q.a < o.t + 0.14 && q.z < o.t + 0.4); if (o.zip) return [3 + Math.min(0.9, Math.abs(o.zip) / 12), o.zip]; if (g) return [3 + g.share, g.d];
    const a = notes[i - 1], b = notes[i - 2], beat = o.beat;
    if (a && b && o.t - a.t < Math.min(0.32, beat * 0.55) && a.t - b.t < Math.min(0.32, beat * 0.55)) { const S = [o.step, a.step, b.step], up = S.filter((v) => v > 0).length, dn = S.filter((v) => v < 0).length, w = notes.slice(i + 1).find((q) => q.last > 0.1); if (o.last > 0.1 && Math.max(up, dn) > 1 && !Math.min(up, dn) && (!w || w.t - o.t > 1.6 * (o.t - a.t) || w.step * (up - dn) < 0)) return [2 + Math.min(0.9, Math.abs(S[0] + S[1] + S[2]) / 14), up - dn]; }
    if (Math.abs(o.step) >= 7 && o.s > 0.9 && o.last < 0.45) return [1.6 + Math.abs(o.step) / 100, o.step];
    const hit = mean(o.t, o.t + 0.08), hush = Math.max(0.35, beat * 0.8); if (o.s > 0.9 && hit > 0.5 * mean(o.t - 2, o.t) && mean(o.t + 0.2, o.t + hush) < 0.22 * hit && !L.ons.some((q) => q.t > o.t + 0.06 && q.t < o.t + hush - 0.05 && q.s > 0.7)) return [1.5, o.step];
    let top = 0; for (const q of L.ons) if (q !== o && Math.abs(q.t - o.t) > 0.06 && Math.abs(q.t - o.t) < 4 * beat) top = Math.max(top, q.s); if (o.s > 1.25 * top && hit > 1.3 * mean(o.t - 0.35, o.t - 0.05)) return [1 + Math.min(0.4, o.s / top - 1.25), o.step];
    return null;
  };
  const flicks = new Map();
  notes.forEach((o, i) => {
    if (o.t < quiet) return;
    const w = notes.slice(Math.max(0, i - 6), i + 7), rank = w.filter((q) => q.p < o.p).length / Math.max(1, w.length - 1);
    let c = clamp(Math.floor(rank * 4), 0, 3); const before = notes[i - 1], next = notes[i + 1];
    if (before && c === prev && Math.abs(o.p - before.p) > 0.02) c = clamp(c + (o.p > before.p ? 1 : -1), 0, 3);
    if (o.t - last[c] < C.same || (c === prev && last.filter((t) => t > -9).length && out.length > 1 && out[out.length - 2].c === c)) {
      const free = [0, 1, 2, 3].filter((q) => q !== c && o.t - last[q] >= C.same).sort((a, b) => Math.abs(a - c) - Math.abs(b - c) || last[a] - last[b]); if (free.length) c = free[0]; else return;
    }
    // 4. long tiles: a tone that goes on until the tune moves (o.last; drums may play over it), or any sound with silence after it
    let gap = (next ? next.t : L.dur) - o.t, len = holds < 1 + out.length * C.holds ? lengthOf(o, i) : 0; const F = flickOf(o, i); if (F) flicks.set(o.t, F); if (F && F[0] >= 1.5 && o.last < LONG) len = 0; const held = !!len, S = o.zip && o.last < LONG ? null : slideOf(o, i, len);
    let path = [], col = c;
    if (S) {   // up in the music = to the right; it starts in a column from which it can go all the way
      const free = (q, t) => t - last[q] >= C.same * 0.8, tries = [0, 1, 2, 3].filter((q) => q === c || o.t - last[q] >= C.same).sort((x, y) => Math.abs(x - c) - Math.abs(y - c));
      const go = (from, wide) => { const way = []; let q = from; for (const m of S.turns) { const to = q + Math.sign(m.d) * (wide && Math.abs(m.d) >= 5 ? 2 : 1); if (to < 0 || to > 3 || !free(to, m.t - BEND) || (Math.abs(to - q) === 2 && !free((to + q) / 2, m.t - BEND))) break; way.push([m.t - o.t, to]); q = to; } return way; };
      for (const wide of [true, false]) for (const q of tries) { const way = go(q, wide); if (way.length > path.length) { path = way; col = q; } }
      if (path.length) { c = col; len = (path.length === S.turns.length ? S.end : Math.min(S.end, S.turns[path.length].t - 0.05)) - o.t; let q = c; for (const [d, to] of path) { last[q] = o.t + d + BEND; q = to; } col = q; }
    }
    if (len) {
      if (held) holds++; quiet = o.t + len + (path.length ? LIFT : FREE) - 0.001; gap = len + FREE;
    }
    out.push({ t: o.t, c, len, ...(path.length && { path }) }); if (path.length) { c = col; flowed = o.t + len; } last[c] = o.t + len;
    // 5. two at once on the strongest beats
    if (!len && C.pairs && o.main && o.s > pairMin && o.t > heldTo && (!before || o.t - before.t > 0.22) && gap > 0.22) {
      const c2 = [(c + 2) % 4, (c + 1) % 4, (c + 3) % 4].find((q) => o.t - last[q] >= C.same); if (c2 !== undefined) { out.push({ t: o.t, c: c2, len: 0 }); last[c2] = o.t; }
    }
    if (len) heldTo = o.t + len; prev = c;
  });
  // 6. the flick tiles: the clearest reasons first
  const can = []; out.forEach((n, i) => { const y = flicks.get(n.t); if (y && !n.len && !(out[i - 1] && out[i - 1].t === n.t)) can.push([y, n, i]); });
  const took = []; for (const [[, d], n, i] of can.sort((x, y) => y[0][0] - x[0][0])) {
    if (took.some((t) => Math.abs(t - n.t) < C.flicks)) continue; const two = out[i + 1] && out[i + 1].t === n.t ? out[i + 1] : null, a = out[i - 1], z = out[i + (two ? 2 : 1)], y = out[i + (two ? 3 : 2)], way = Math.sign(d) || (z && z.c !== n.c ? Math.sign(z.c - n.c) : n.c < 2 ? 1 : -1);
    const clear = (n, c) => out.every((q) => q === n || q === two || Math.abs(q.t - n.t) > 4 || Math.max(n.t - q.t - q.len, q.t - n.t) >= C.same || (q.c !== c && !(q.path || []).some((l) => l[1] === c)));
    if (a && n.t - a.t - a.len < 0.1) continue; const room = !z || z.t - n.t >= C.free, near = z && z.t - n.t >= ONTO && !(y && y.t - z.t < 0.1);   // with little room the next tile comes right beside it: the flick carries the finger onto it
    const c = [n.c, n.c - way, n.c + way, n.c - 2 * way].find((c) => { if (c < 0 || c > 3 || c + way < 0 || c + way > 3) return false; const old = n.c; if (c !== old && !clear(n, c)) return false; if (room) return true; if (!near) return false; n.c = c; const ok = z.c === c + way || (!z.path && !z.flick && clear(z, c + way)); n.c = old; return ok; });   // never off the screen: there Android's own back swipe is
    if (c === undefined) continue; if (!room) z.c = c + way; n.c = c; n.flick = way; took.push(n.t); if (two) two.gone = true;   // a flick is played alone, also where two tiles would come together
  }
  return out.filter((n) => !n.gone);
}

const allMaps = (x) => { const L = listen(x), m = {}; for (const k in LEVELS) m[k] = makeMap(L, k); return { dur: L.dur, bpm: L.bpm, beats: L.beats, maps: m }; };
if (typeof module !== 'undefined') module.exports = { RATE, LEVELS, FREE, listen, makeMap, allMaps };
else if (typeof WorkerGlobalScope !== 'undefined') onmessage = (e) => { try { postMessage(allMaps(e.data)); } catch (x) { postMessage({ error: String(x) }); } };
