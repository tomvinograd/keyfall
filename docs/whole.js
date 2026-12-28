// Whole songs from YouTube. A page can play a video but not hear it, so the tempo and the note pattern come from the
// 30-second clip, and the player's taps say where the beat is. Runs in the page and in node (tests/map.test.js).
'use strict';
const mod = (x, m) => ((x % m) + m) % m;
// how well taps sit on one steady beat: strength 0-1 and the beat's place
function onBeat(taps, per) { let x = 0, y = 0; for (const t of taps) { x += Math.cos(2 * Math.PI * t / per); y += Math.sin(2 * Math.PI * t / per); } return { r: Math.hypot(x, y) / taps.length, phase: mod(Math.atan2(y, x) / (2 * Math.PI) * per, per) }; }
// per = seconds a beat from the clip, or 0 when there is no clip. Gives {per, phase}, or null = more taps are needed
function tapFit(taps, per) {
  if (taps.length < 8) return null;
  const w = taps.slice(-8), gap = (w[7] - w[0]) / 7;   // over all 8 taps: close enough to tell a remix's tempo from the song's
  if (per) for (const [k, p] of [[1, per], [2, per], [4, per], [0.5, per / 2]]) if (Math.abs(gap - per * k) < per * k * 0.02 + 0.009) { const f = onBeat(w, p); if (f.r > (k < 1 ? 0.55 : 0.75)) return { per, phase: f.phase }; }
  if (taps.length < (per ? 20 : 16)) return null;
  const v = taps.slice(-16); let p = v.slice(1).map((t, i) => t - v[i]).sort((a, b) => a - b)[7], a = v[0];   // the taps' own tempo
  for (let n = 0; n < 4; n++) { const k = v.map((t) => Math.round((t - a) / p)), mk = k.reduce((x, y) => x + y) / 16, mt = v.reduce((x, y) => x + y) / 16; let s = 0, q = 0; v.forEach((t, i) => { s += (k[i] - mk) * (t - mt); q += (k[i] - mk) ** 2; }); if (!q) return null; p = s / q; a = mt - mk * p; }
  if (onBeat(v, p).r < 0.75 || p < 0.2 || p > 2) return null;
  while (p < 0.36) p *= 2; while (p > 1) p /= 2;
  return { per: p, phase: mod(a, p) };
}
// repeats the clip's pattern over the whole video, mirrored every second time so it does not feel the same
function spread(pattern, level, { per, phase }, from, to) {
  const P = pattern.levels[level], len = pattern.len, out = [], end = [-9, -9, -9, -9]; let held = -9;
  const k0 = Math.ceil((Math.max(1.2, from) - phase) / per - 1e-6);
  for (let turn = 0; phase + (k0 + turn * len) * per < to; turn++) for (const n of P) {
    const t = phase + (k0 + turn * len + n.b) * per, c = turn % 2 ? 3 - n.c : n.c; let l = n.len * per;
    if (t + l > to || t - end[c] < 0.24 || t < held + 0.1) continue;   // held: nothing else while a long tile is held
    if (l) held = t + l;
    out.push({ t, c, len: l }); end[c] = t + l;
  }
  return out;
}
// after a game: the taps show if the beat was a little off, or slowly ran away
function mend({ per, phase }, hits) {
  if (hits.length < 40) return { per, phase };
  const n = hits.length, mt = hits.reduce((s, h) => s + h[0], 0) / n, me = hits.reduce((s, h) => s + h[1], 0) / n; let a = 0, q = 0;
  for (const [t, e] of hits) { a += (t - mt) * (e - me); q += (t - mt) ** 2; }
  const long = hits[n - 1][0] - hits[0][0] > 60, b = long ? Math.max(-0.003, Math.min(0.003, a / q)) : 0;
  return { per: per * (1 + b), phase: phase * (1 + b) + me - b * mt };
}
if (typeof module !== 'undefined') module.exports = { onBeat, tapFit, spread, mend, mod };
