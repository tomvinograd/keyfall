// Turns the sound of a song into tiles. Runs in a worker (app.js) and in node (tests/map.test.js).
// listen(): hears the note starts, the tempo and the beats.  makeMap(): picks which of them become tiles.
'use strict';
const RATE = 22050, N = 1024, HOP = 220, FRAME = HOP / RATE, BANDS = 36;

function fft(re, im) {   // in place, length = power of 2
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1, st = n / len;
    for (let k = 0; k < h; k++) {
      const c = COS[k * st], s = SIN[k * st];
      for (let i = k; i < n; i += len) {
        const j = i + h, xr = re[j] * c - im[j] * s, xi = re[j] * s + im[j] * c;
        re[j] = re[i] - xr; im[j] = im[i] - xi; re[i] += xr; im[i] += xi;
      }
    }
  }
}
const COS = new Float32Array(N / 2), SIN = new Float32Array(N / 2), WIN = new Float32Array(N);
for (let i = 0; i < N / 2; i++) { COS[i] = Math.cos(2 * Math.PI * i / N); SIN[i] = -Math.sin(2 * Math.PI * i / N); }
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
  const flux = new Float32Array(n), pitch = new Float32Array(n), loud = new Float32Array(n);
  const re = new Float32Array(N), im = new Float32Array(N), hist = [0, 1, 2].map(() => new Float32Array(BANDS));
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < N; i++) { re[i] = x[k * HOP + i] / peak * WIN[i]; im[i] = 0; }
    fft(re, im);
    const now = hist[k % 3], old = hist[(k + 1) % 3]; let f = 0, p = 0, e = 0;   // compared with 2 frames ago
    for (let b = 0; b < BANDS; b++) {
      const a = Math.floor(edge[b]), z = Math.max(a + 1, Math.floor(edge[b + 1])); let s = 0;
      for (let i = a; i < z; i++) s += re[i] * re[i] + im[i] * im[i];
      e += s; const v = Math.log1p(20 * Math.sqrt(s / (z - a))), d = k > 1 ? v - old[b] : 0; now[b] = v;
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
  return { dur, bpm: 60 / (per * FRAME), beats, ons, loud, sub };
}

// holds = how many tiles may be long, hold = the longest one, in beats
// gap = shortest time between tiles, rate = tiles a second, fall = seconds a tile needs to reach the line
const LEVELS = {
  easy: { gap: 0.3, rate: 1.7, fall: 1.7, w: [1.4, 0.8, 0.2], pairs: 0, holds: 0.18, hold: 2 },
  normal: { gap: 0.18, rate: 3, fall: 1.4, w: [1.3, 1, 0.55], pairs: 0.06, holds: 0.11, hold: 2 },
  hard: { gap: 0.11, rate: 5, fall: 1.15, w: [1.15, 1, 0.85], pairs: 0.12, holds: 0.07, hold: 1.5 },
};
const FREE = 0.18;   // after a long tile: time to lift the finger
const SAME = 0.3;   // two tiles in one column are never closer than this

function makeMap(L, level) {
  const C = LEVELS[level], { beats, sub } = L, spots = [];
  // 1. note starts that sit on the beat or on an even part of it
  let j = 0;
  for (let i = 0; i + 1 < beats.length; i++) for (let q = 0; q < sub; q++) {
    const len = beats[i + 1] - beats[i], g = beats[i] + len * q / sub, r = Math.min(0.045, len / sub * 0.45); let o = null;
    while (j < L.ons.length && L.ons[j].t < g - 0.2) j++;
    for (let m = j; m < L.ons.length && L.ons[m].t <= g + r; m++) if (L.ons[m].t >= g - r && (!o || L.ons[m].s > o.s)) o = L.ons[m];
    if (o) spots.push({ t: g + (o.t - g) * 0.75, s: o.s, p: o.p, k: o.k, w: o.s * C.w[q === 0 ? 0 : sub === 3 ? 1 : q === 2 ? 1 : 2], beat: len, main: q === 0 });
  }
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
  let quiet = -9;   // no tile before this: a finger is holding
  notes.forEach((o, i) => {
    if (o.t < quiet) return;
    const w = notes.slice(Math.max(0, i - 6), i + 7), rank = w.filter((q) => q.p < o.p).length / Math.max(1, w.length - 1);
    let c = clamp(Math.floor(rank * 4), 0, 3); const before = notes[i - 1], next = notes[i + 1];
    if (before && c === prev && Math.abs(o.p - before.p) > 0.02) c = clamp(c + (o.p > before.p ? 1 : -1), 0, 3);
    if (o.t - last[c] < SAME || (c === prev && last.filter((t) => t > -9).length && out.length > 1 && out[out.length - 2].c === c)) {
      const free = [0, 1, 2, 3].filter((q) => q !== c && o.t - last[q] >= SAME).sort((a, b) => Math.abs(a - c) - Math.abs(b - c) || last[a] - last[b]); if (free.length) c = free[0]; else return;
    }
    // 4. long tiles: the sound carries on. Nothing else comes while one is held; weaker notes in that time are left out
    let gap = (next ? next.t : L.dur) - o.t, len = 0;
    if (holds < 1 + out.length * C.holds && (o.main || gap > o.beat * 0.9)) {
      const e = (a, b) => { let s = 0, m = 0; for (let k = Math.round(a / FRAME); k < b / FRAME; k++) { s += L.loud[k] || 0; m++; } return s / (m || 1); };
      const start = e(o.t, o.t + 0.12), wall = notes.slice(i + 1).find((q) => q.s > o.s * 1.7 && q.t > o.t + 0.3), room = Math.min(o.beat * C.hold, (wall ? wall.t : L.dur) - o.t - FREE); let on = 0.1;
      while (on < room && e(o.t + on, o.t + on + 0.1) > 0.3 * start) on += 0.05;
      on = Math.min(on, room); if (on > Math.max(0.45, o.beat * 0.7)) { len = on; holds++; quiet = o.t + len + FREE; gap = len + FREE; }
    }
    out.push({ t: o.t, c, len }); last[c] = o.t + len;
    // 5. two at once on the strongest beats
    if (!len && C.pairs && o.main && o.s > pairMin && o.t > heldTo && (!before || o.t - before.t > 0.22) && gap > 0.22) {
      const c2 = [(c + 2) % 4, (c + 1) % 4, (c + 3) % 4].find((q) => o.t - last[q] >= SAME); if (c2 !== undefined) { out.push({ t: o.t, c: c2, len: 0 }); last[c2] = o.t; }
    }
    if (len) heldTo = o.t + len; prev = c;
  });
  return out;
}

// the clip's tiles counted in beats, to repeat over a whole song (whole.js)
function pattern(L, maps) {
  const b = L.beats, n = b.length; if (n < 9) return null;
  let mt = 0, a = 0, q = 0; const mk = (n - 1) / 2; for (const t of b) mt += t / n; b.forEach((t, k) => { a += (k - mk) * (t - mt); q += (k - mk) ** 2; });
  const len = Math.floor((n - 1) / 16) * 16 || Math.floor((n - 1) / 4) * 4, levels = {};
  for (const l in maps) {
    const seen = new Set(); levels[l] = [];
    for (const o of maps[l]) {
      let i = 0; while (i + 2 < n && b[i + 1] <= o.t + 0.05) i++;
      const at = i + Math.round((o.t - b[i]) / (b[i + 1] - b[i]) * L.sub) / L.sub, key = at + '/' + o.c; if (at < 0 || at >= len || seen.has(key)) continue;
      seen.add(key); levels[l].push({ b: at, c: o.c, len: Math.round(o.len / (a / q) * 4) / 4 });
    }
    levels[l].sort((x, y) => x.b - y.b); levels[l].forEach((o, i, all) => { const q = all.slice(i + 1).find((z) => z.b > o.b); if (o.len && q) o.len = Math.min(o.len, q.b - o.b - 0.25); if (o.len < 0.5) o.len = 0; });
  }
  return { per: a / q, len, levels };
}
const allMaps = (x) => { const L = listen(x), m = {}; for (const k in LEVELS) m[k] = makeMap(L, k); return { dur: L.dur, bpm: L.bpm, maps: m, pattern: pattern(L, m) }; };
if (typeof module !== 'undefined') module.exports = { RATE, LEVELS, SAME, FREE, listen, makeMap, pattern, allMaps };
else if (typeof WorkerGlobalScope !== 'undefined') onmessage = (e) => { try { postMessage(allMaps(e.data)); } catch (x) { postMessage({ error: String(x) }); } };
