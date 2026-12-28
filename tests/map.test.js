// The song-to-tiles part against tunes whose note times are known. node tests/map.test.js [one tempo | odd]; with nothing: all, side by side
const { listen, makeMap, LEVELS, SAME } = require('../docs/analyze.js'), { demoTune } = require('../docs/demo.js');
const only = process.argv[2], TEMPOS = [84, 98, 112, 127, 140];
if (!only) { let bad = 0; for (const a of [...TEMPOS, 'odd']) require('child_process').execFile(process.execPath, [__filename, String(a)], (e, out) => { console.log(out); if (e) { bad = 1; } process.exitCode = bad; }); return; }
const alone = (m, rest) => m.every((h) => !h.len || m.every((n) => n === h || n.t + n.len < h.t || n.t > h.t + h.len + rest));
let bad = 0; const check = (t, ok, x = '') => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + t + '  ' + x); };
for (const bpm of TEMPOS.filter((b) => String(b) === only)) {
  const d = demoTune(22050, bpm), t0 = performance.now(), L = listen(d.x), ms = performance.now() - t0;
  const r = L.bpm / bpm; check(bpm + ' bpm: tempo', [0.5, 1, 2].some((k) => Math.abs(r / k - 1) < 0.02), L.bpm.toFixed(1) + `, ${ms.toFixed(0)} ms`);
  const grid = d.beat / 4;
  for (const lv in LEVELS) {
    const m = makeMap(L, lv), off = m.map((n) => { const g = (n.t - d.start) / grid; return (g - Math.round(g)) * grid * 1000; }), mean = off.reduce((a, b) => a + b, 0) / off.length;
    const near = off.filter((o) => Math.abs(o) < 25).length / off.length, real = m.filter((n) => d.times.some((t) => Math.abs(t - n.t) < 0.03)).length / m.length;
    check(`  ${lv}: tiles on real notes, in time`, near > 0.95 && real > 0.95 && Math.abs(mean) < 6, `${m.length} tiles, ${(m.length / L.dur).toFixed(1)}/s, mean ${mean.toFixed(1)} ms, near ${(near * 100).toFixed(0)}%, real ${(real * 100).toFixed(0)}%, long ${m.filter((n) => n.len).length}, columns ${[0, 1, 2, 3].map((c) => m.filter((n) => n.c === c).length)}`);
    let clash = 0; for (let c = 0; c < 4; c++) { const q = m.filter((n) => n.c === c); for (let i = 1; i < q.length; i++) if (q[i].t < q[i - 1].t + q[i - 1].len + SAME - 1e-6) clash++; }
    const long = m.filter((n) => n.len);
    check(`  ${lv}: nothing comes while a long tile is held`, alone(m, 0.17), `${long.length} long, ${(long.reduce((s, n) => s + n.len, 0) / (long.length || 1)).toFixed(2)} s`);
    check(`  ${lv}: playable`, !clash && m.every((n) => n.t >= 0 && n.t + n.len <= L.dur), clash + ' clashes');
  }
}
if (only === 'odd') {
  const organ = new Float32Array(22050 * 24); for (let n = 0; n < 24; n++) for (let i = 0; i < 21600; i++) { const s = i / 22050, f = [220, 330, 262, 392][n % 4]; organ[n * 22050 + i] = (Math.sin(6.2832 * f * s) + 0.5 * Math.sin(12.566 * f * s)) * 0.3 * Math.min(1, s * 200, (21600 - i) / 300); }
  for (const lv in LEVELS) { const m = makeMap(listen(organ), lv), l = m.filter((n) => n.len); check(`  ${lv}: sounds that last become long tiles`, l.length >= 2 && alone(m, 0.17), `${l.length} of ${m.length}`); }
  const { tapFit, spread, mend, onBeat } = require('../docs/whole.js'), { allMaps } = require('../docs/analyze.js'); let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, wob = (ms) => (rnd() + rnd() + rnd() - 1.5) * ms / 500;
  for (const bpm of [84, 127]) {
    const pt = allMaps(demoTune(22050, bpm).x).pattern, per = 60 / bpm, near = [0.5, 1, 2].map((k) => k * per).sort((a, b) => Math.abs(a - pt.per) - Math.abs(b - pt.per))[0];
    check(`${bpm} bpm: tempo exact enough for a whole song`, Math.abs(pt.per / near - 1) * 240 < 0.08, (Math.abs(pt.per / near - 1) * 240000).toFixed(0) + ' ms off after 4 minutes');
    for (const k of [0.5, 1, 2]) {   // 60 tries each: how often 8-14 taps are enough, and how close the beat is
      const p = pt.per * Math.min(1, k), off = []; for (let n = 0; n < 60; n++) { const taps = Array.from({ length: 14 }, (_, i) => 20.123 + i * pt.per * k + wob(35)); let f = null; for (let m = 8; m <= 14 && !f; m++) f = tapFit(taps.slice(0, m), pt.per); if (f) { const d = onBeat([f.phase - 20.123], p).phase; off.push(Math.min(d, p - d) * 1000); } }
      off.sort((a, b) => a - b); check(`${bpm} bpm: shaky taps, every ${k} beat, find the beat`, off.length >= 57 && off[off.length >> 1] < 15 && off[Math.floor(off.length * 0.95)] < 40, `${off.length} of 60, usually ${off[off.length >> 1]?.toFixed(0)} ms off, 95% under ${off[Math.floor(off.length * 0.95)]?.toFixed(0)} ms`);
    }
    check(`${bpm} bpm: a clip with another tempo is noticed, the taps win`, (() => { const taps = Array.from({ length: 20 }, (_, i) => 9 + i * pt.per * 1.05 + wob(30)), f = tapFit(taps.slice(0, 8), pt.per), l = tapFit(taps, pt.per); return !f && l && l.per !== pt.per && Math.abs(l.per / (pt.per * 1.05) - 1) < 0.02; })());
    check(`${bpm} bpm: random taps are not taken`, !tapFit(Array.from({ length: 8 }, (_, i) => i * pt.per * 1.37 + rnd() * 0.3), pt.per));
    const own = tapFit(Array.from({ length: 16 }, (_, i) => 5 + i * 0.52 + wob(30)), 0); check('no clip: 16 taps give the tempo', own && Math.abs(own.per / 0.52 - 1) < 0.02, own && own.per.toFixed(3));
    for (const lv in LEVELS) { const m = spread(pt, lv, { per: pt.per, phase: 0.2 }, 10, 230), c = [0, 1, 2, 3].map((q) => m.filter((n) => n.c === q)), clash = c.reduce((s, q) => s + q.filter((n, i) => i && n.t < q[i - 1].t + q[i - 1].len + 0.23).length, 0), hole = Math.max(...m.slice(1).map((n, i) => n.t - m[i].t)); check(`  ${lv}: fills the whole song`, !clash && m[0].t >= 10 && m[0].t < 13 && m.at(-1).t > 224 && m.at(-1).t < 230 && hole < 5 && m.every((n, i) => !i || n.t >= m[i - 1].t) && alone(m, 0.09), `${m.length} tiles, longest pause ${hole.toFixed(1)} s, ${m.filter((n) => n.len).length} long`); }
  }
  const real = { per: 0.5, phase: 0.1 }, wrong = { per: 0.5005, phase: 0.13 }, fixed = mend(wrong, Array.from({ length: 300 }, (_, i) => { const k = 10 + i, t = wrong.phase + k * wrong.per; return [t, real.phase + k * real.per - t + wob(40)]; }));
  check('a beat that runs away is mended after a game', Math.abs(fixed.phase + 400 * fixed.per - (real.phase + 400 * real.per)) < 0.03, fixed.per.toFixed(5));
}
if (only === 'odd') for (const [t, x] of [['silence', new Float32Array(22050 * 10)], ['empty', new Float32Array(10)], ['a steady hum', Float32Array.from({ length: 22050 * 12 }, (_, i) => Math.sin(i / 20) * 0.3)]]) {
  const L = listen(x); check(t + ' does not break it', Object.keys(LEVELS).every((l) => Array.isArray(makeMap(L, l))));
}
process.exit(bad ? 1 : 0);
