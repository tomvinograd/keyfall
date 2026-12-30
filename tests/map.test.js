// The song-to-tiles part against tunes whose note times are known. node tests/map.test.js [one tempo | odd]; with nothing: all, side by side
const A = require(process.env.ANALYZE || '../docs/analyze.js'), { listen, LEVELS, withFlicks } = A, plain = A.makeMap, FLICKS = /^(moves|same|back)$/.test(process.argv[2]) || process.env.FLICKS, makeMap = (L, lv) => (FLICKS ? withFlicks(L, lv, plain(L, lv)) : plain(L, lv)), { demoTune } = require('../docs/demo.js');
const only = process.argv[2], TEMPOS = [84, 98, 112, 127, 140];
if (!only) { let bad = 0; for (const a of [...TEMPOS, 'odd', 'held', 'moves 100', 'moves 120', 'moves 140', 'same 100', 'same 120', 'same 140', 'back 100', 'back 124', 'back 140', 'build', 'lead 100', 'lead 124', 'lead 140', 'pulse', 'run', 'calm']) require('child_process').execFile(process.execPath, [__filename, ...String(a).split(' ')], (e, out) => { console.log(out); if (e) { bad = 1; } process.exitCode = bad; }); return; }
// While a finger holds: only ordinary tiles, one at a time, never where the hold is or passes, and on the side of the free hand: right of a hold in the left half, left of one in the right half
const during = (m, h) => m.filter((n) => n !== h && n.t >= h.t && n.t <= h.t + h.len), spot = (h, t) => { let c = h.c; for (const [d, to] of h.path || []) if (t >= h.t + d) c = to; return c; };
const alone = (m, rest) => m.every((h) => { if (!h.len) return true; const on = during(m, h); return m.every((n) => n === h || !n.len || n.t + n.len < h.t || n.t > h.t + h.len + rest) && on.every((n, i) => !n.len && !n.flick && n.t - (i ? on[i - 1].t : h.t) >= 0.19 && !(h.path || []).some(([d]) => Math.abs(h.t + d - n.t) < 0.14)) && on.every((n) => (n.c - spot(h, n.t)) * (h.c < 2 ? 1 : -1) > 0); });
const legs = (n) => { const out = []; let c = n.c, a = n.t; for (const [d, to] of n.path || []) { out.push({ c, t: a, z: n.t + d }); c = to; a = n.t + d; } out.push({ c, t: a, z: n.t + n.len }); return out; };   // when a tile is in which column
let bad = 0; const check = (t, ok, x = '') => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + t + '  ' + x); };
for (const bpm of TEMPOS.filter((b) => String(b) === only)) {
  const d = demoTune(22050, bpm), t0 = performance.now(), L = listen(d.x), ms = performance.now() - t0;
  const r = L.bpm / bpm; check(bpm + ' bpm: tempo', [0.5, 1, 2].some((k) => Math.abs(r / k - 1) < 0.02), L.bpm.toFixed(1) + `, ${ms.toFixed(0)} ms`);
  const grid = d.beat / 4;
  for (const lv in LEVELS) {
    const m = makeMap(L, lv), off = m.map((n) => { const g = (n.t - d.start) / grid; return (g - Math.round(g)) * grid * 1000; }), mean = off.reduce((a, b) => a + b, 0) / off.length;
    const near = off.filter((o) => Math.abs(o) < 25).length / off.length, real = m.filter((n) => d.times.some((t) => Math.abs(t - n.t) < 0.03)).length / m.length;
    check(`  ${lv}: tiles on real notes, in time`, near > 0.95 && real > 0.95 && Math.abs(mean) < 6, `${m.length} tiles, ${(m.length / L.dur).toFixed(1)}/s, mean ${mean.toFixed(1)} ms, near ${(near * 100).toFixed(0)}%, real ${(real * 100).toFixed(0)}%, long ${m.filter((n) => n.len).length}, columns ${[0, 1, 2, 3].map((c) => m.filter((n) => n.c === c).length)}`);
    let clash = 0; for (let c = 0; c < 4; c++) { const q = m.flatMap((n) => legs(n).map((l) => ({ ...l, n }))).filter((l) => l.c === c).sort((a, b) => a.t - b.t); for (let i = 1; i < q.length; i++) if (q[i].n !== q[i - 1].n && q[i].t < q[i - 1].z + LEVELS[lv].same * 0.8 - 1e-6) clash++; }
    const fl = m.filter((n) => n.flick); check(`  ${lv}: flick tiles have room and point into the screen`, fl.every((n) => { const z = m.filter((o) => o.t > n.t)[0]; return !n.len && Math.abs(n.flick) === 1 && n.c + n.flick >= 0 && n.c + n.flick < 4 && m.filter((o) => Math.abs(o.t - n.t) < 1e-6).length === 1 && (!z || z.t - n.t >= LEVELS[lv].free - 1e-6 || (z.t - n.t >= 0.16 - 1e-6 && z.c === n.c + n.flick)); }) && fl.every((n, i) => !i || n.t - fl[i - 1].t >= LEVELS[lv].flicks - 1e-6), `${fl.length} flicks`);
    const slides = m.filter((n) => n.path), turns = slides.flatMap((n) => n.path.map(([d], i) => ({ t: n.t + d, gap: d - (i ? n.path[i - 1][0] : 0), left: n.len - d, move: n.path[i][1] - (i ? n.path[i - 1][1] : n.c), c: n.path[i][1] })));
check(`  ${lv}: slides can be followed`, turns.every((q) => q.gap >= LEVELS[lv].bend - 1e-6 && q.left > 0.13 && q.move && q.c >= 0 && q.c < 4 && Math.abs(q.move) < 3), `${slides.length} slides, ${turns.length} turns`);
    const long = m.filter((n) => n.len);
    check(`  ${lv}: while a tile is held only one other finger is needed`, alone(m, 0.14), `${long.length} long, ${(long.reduce((s, n) => s + n.len, 0) / (long.length || 1)).toFixed(2)} s, ${long.reduce((s, h) => s + during(m, h).length, 0)} tiles beside them`);
    const T = m.flatMap((n) => [n.t, ...(n.path || []).map((q) => n.t + q[0])]), got = d.times.filter((t) => T.some((q) => Math.abs(q - t) < 0.045)).length / d.times.length, least = { easy: 0.3, normal: 0.51, hard: 0.54, extreme: 0.7 }[lv];   // a flick takes the place of a weak drum right after it
    { let run = 0, most = 0; const T = [...new Set(m.map((n) => n.t))].sort((a, b) => a - b); T.forEach((t, i) => { if (i && t - T[i - 1] > 0.03) most = Math.max(most, (run = t - T[i - 1] < (LEVELS[lv].near || 0.2) ? run + 1 : 0)); }); check(`  ${lv}: quick tiles come in short bursts`, most <= { easy: 0, normal: 2, hard: 3, extreme: 5 }[lv], most); }
    check(`  ${lv}: enough of the notes get a tile`, got > least, (got * 100).toFixed(0) + '%');
    check(`  ${lv}: playable`, !clash && m.every((n) => n.t >= 0 && n.t + n.len <= L.dur), clash + ' clashes');
  }
}
if (only === 'odd') {
  { const d = demoTune(), x = new Float32Array(120 * d.rate); x.set(d.x); const L = listen(x), end = d.x.length / d.rate; check('a long silence at the end has no notes in it', L.ons.length > 100 && L.ons.every((o) => o.t < end + 0.1), L.ons.length + ' notes'); }
  const organ = new Float32Array(22050 * 24); for (let n = 0; n < 24; n++) for (let i = 0; i < 21600; i++) { const s = i / 22050, f = [220, 330, 262, 392][n % 4]; organ[n * 22050 + i] = (Math.sin(6.2832 * f * s) + 0.5 * Math.sin(12.566 * f * s)) * 0.3 * Math.min(1, s * 200, (21600 - i) / 300); }
  for (const lv in LEVELS) { const m = makeMap(listen(organ), lv), l = m.filter((n) => n.len); check(`  ${lv}: sounds that last become long tiles`, l.length >= 2 && alone(m, 0.12), `${l.length} of ${m.length}`); }
}
if (only === 'odd') {   // a long sound with a softer short note in the middle of every second one
  const x = new Float32Array(22050 * 24), soft = []; const add = (t, f, len, v) => { for (let i = 0; i < len * 22050; i++) { const s = i / 22050; x[Math.round(t * 22050) + i] += Math.sin(6.2832 * f * s) * v * Math.min(1, s * 200, (len - s) * 70); } };
  for (let n = 0; n < 24; n++) { add(n, [220, 330, 262, 392][n % 4], 0.98, 0.35); if (n % 2) { add(n + 0.5, 880, 0.15, 0.15); soft.push(n + 0.5); } }
  for (const lv in LEVELS) { const m = makeMap(listen(x), lv), over = m.filter((n) => n.len && !n.path && soft.some((t) => t > n.t + 0.05 && t < n.t + n.len + 0.05)); check(`  ${lv}: a long tile that does not bend never covers a short note`, over.length <= 1 && m.some((n) => n.len), `${over.length} covered, ${m.filter((n) => n.len).length} long`); }
}
if (only === 'odd') {   // a lead whose notes run into each other, over a drone, a noise and heavy kicks: short ones into a held one, then a held one into the next
  const R = 22050, x = new Float32Array(R * 42), at = []; let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
  const add = (t, m, len, v) => { const f = 440 * 2 ** ((m - 69) / 12), a = Math.round(t * R), n = Math.round(len * R); for (let i = 0; i < n + 200; i++) { let y = 0; for (let h = 1; h < 9; h++) y += Math.sin(6.2832 * f * h * i / R) / h; x[a + i] += y * v * Math.min(1, i / 200, (n + 200 - i) / 200); } };
  for (let i = 0; i < x.length; i++) x[i] = rnd() * 0.02; for (let t = 0; t < 40; t += 0.5) { let p = 0; for (let i = 0; i < 4000; i++) { const s = i / R; p += 6.2832 * (48 + 200 * Math.exp(-s * 35)) / R; x[Math.round(t * R) + i] += Math.sin(p) * Math.exp(-s * 14) * 0.6; } } for (let t = 0; t < 40; t += 4) add(t, 46, 3.9, 0.08);
  for (let t = 4; t < 36; t += 4) { [[0, 70, 0.2], [0.2, 65, 0.25], [0.45, 60, 0.85], [1.3, 65, 0.6]].forEach(([d, m, len]) => add(t + d, m, len, 0.2)); at.push(t);
    { const a = Math.round((t + 2.2) * R); let p = 0; for (let i = 0; i < R * 0.85; i++) { const s = i / R, st = -11 * Math.min(1, Math.max(0, (s - 0.6) / 0.16)); p += 6.2832 * 440 * 2 ** ((70 - 69 + st) / 12) / R; let y = 0; for (let h = 1; h < 9; h++) y += Math.sin(p * h) / h; x[a + i] += y * 0.2 * Math.min(1, i / 200, (R * 0.85 - i) / 1500); } } }   // and a held note that falls almost an octave in a moment
  let top = 0; for (const v of x) top = Math.max(top, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] /= top; const L = listen(x);
  for (const lv in LEVELS) { const m = makeMap(L, lv).filter((n) => n.path), T = m.flatMap((n) => n.path.map(([d, c], i) => [n.t + d, c - (i ? n.path[i - 1][1] : n.c)])), got = at.filter((t) => T.some(([q, d]) => Math.abs(q - t - 0.45) < 0.08 && d < 0) || T.some(([q, d]) => Math.abs(q - t - 1.3) < 0.08 && d > 0)); check(`  ${lv}: a lead that runs from note to note becomes slides`, got.length >= 6, `${got.length} of ${at.length}, ${T.map((q) => q[0].toFixed(2) + (q[1] > 0 ? '+' : '-')).join(' ')}`); const dive = at.filter((t) => T.some(([q, d]) => Math.abs(q - t - 2.88) < 0.12 && d < 0)); check(`  ${lv}: and so does a fast swoop`, dive.length >= 6, `${dive.length} of ${at.length}`); }
}
if (only === 'odd') for (const [t, x] of [['silence', new Float32Array(22050 * 10)], ['empty', new Float32Array(10)], ['a steady hum', Float32Array.from({ length: 22050 * 12 }, (_, i) => Math.sin(i / 20) * 0.3)]]) {
  const L = listen(x); check(t + ' does not break it', Object.keys(LEVELS).every((l) => Array.isArray(makeMap(L, l))));
}
if (only === 'held') for (const [bpm, duck] of [[150, 0.6], [128, 0.3]]) {   // held notes under drums
  const d = require('./heldtune.js')(bpm, duck), L = listen(d.x);
  for (const lv in LEVELS) {
    const m = makeMap(L, lv), long = m.filter((n) => n.len), part = (t) => d.parts.find((p) => t >= p.a - 0.05 && t < p.z - 0.05)?.name || '', real = d.longs.filter((q) => q.len > 0.6), got = real.filter((q) => long.some((n) => [n.t, ...(n.path || []).map((z) => n.t + z[0])].some((t) => Math.abs(t - q.t) < 0.05) && n.t + n.len > q.t + q.len - 0.35)), wrong = long.filter((n) => !n.path && /short|drums|repeated/.test(part(n.t)));
{ const H = m.filter((n) => n.len > 0.6), E = H.map((h) => during(m, h)), pairs = E.flatMap((e, i) => H[i].path ? [] : e.slice(1).map((n, k) => n.c !== e[k].c)), some = E.filter((e) => e.length).length; check(`  ${bpm} ${lv}: drums during a hold are for the other finger, which moves about`, alone(m, 0.14) && (lv === 'easy' || some >= H.length * 0.5) && pairs.filter(Boolean).length >= pairs.length * 0.7, `${some} of ${H.length} holds, ${pairs.filter(Boolean).length} of ${pairs.length} move`); }
    check(`  ${bpm} ${lv}: held notes become long tiles, also under drums`, got.length >= real.length * 0.7, `${got.length} of ${real.length}`); check(`  ${bpm} ${lv}: short notes, drums and repeated notes do not`, !wrong.length, wrong.map((n) => part(n.t) + ' ' + n.len.toFixed(2)).join(', '));
  }
}
if (only === 'moves') {   // slides and flicks come where the sound itself moves, that way, and nowhere else
  const d = require('./movetune.js')(+process.argv[3]), L = listen(d.x), KIND = { glide: 'glides', join: 'joins', zip: 'zips', stop: 'stops', leap: 'leaps', scale: 'runs', crash: 'crashes', breath: 'breaths' };
  for (const lv in LEVELS) {
    const m = makeMap(L, lv), ev = m.flatMap((n) => (n.flick ? [{ t: n.t, d: n.flick, flick: 1 }] : (n.path || []).map((q, i) => ({ t: n.t + q[0], d: Math.sign(q[1] - (i ? n.path[i - 1][1] : n.c)) })))), real = [...Object.values(KIND), 'steps'].flatMap((k) => d[k]), hit = (e, q) => Math.abs(e.t - q.t) < 0.07 && (!q.d || q.d === e.d);
    const share = (...k) => { const q = k.flatMap((x) => d[KIND[x]]); return q.filter((x) => ev.some((e) => hit(e, x))).length / q.length; }, wrong = ev.filter((e) => !real.some((q) => hit(e, q)));
    check(`  ${process.argv[3]} ${lv}: glides and joined notes bend a slide, when and where the sound goes`, share('glide', 'join') >= 0.8, Math.round(share('glide', 'join') * 100) + '%');
    check(`  ${process.argv[3]} ${lv}: zips, stops, leaps and quick runs`, share('zip', 'stop', 'leap', 'scale') >= { easy: 0.25, normal: 0.3, hard: 0.4, extreme: 0.4 }[lv], Math.round(share('zip', 'stop', 'leap', 'scale') * 100) + '%');
    check(`  ${process.argv[3]} ${lv}: crashes and the ends of phrases`, [share('crash'), share('breath')].every((v) => v >= (lv === 'easy' ? 0.5 : 0.6) || !v) && (lv !== 'hard' || share('crash') + share('breath') > 0.6), Math.round(share('crash') * 100) + '%, ' + Math.round(share('breath') * 100) + '%');
    const ring = d.rings.filter((q) => m.some((n) => n.len && Math.abs(n.t - q.t) < 0.07)).length / d.rings.length; check(`  ${process.argv[3]} ${lv}: a note that rings for almost half a second is held`, ring >= 0.6, Math.round(ring * 100) + '%');
    check(`  ${process.argv[3]} ${lv}: none without a reason, and none at all in the plain parts`, new Set(wrong.map((e) => L.ons.reduce((a, b) => (Math.abs(b.t - e.t) < Math.abs(a.t - e.t) ? b : a)).g)).size <= 1 && !ev.some((e) => d.parts.some((p) => /plain|steady/.test(p.name) && e.t > p.a + 0.1 && e.t < p.z - 0.1)), wrong.map((e) => e.t.toFixed(2)).join(' '));
  }
}
if (only === 'pulse') {   // a fast song that is easily heard at half its speed: a kick on every beat, a riff between them, a busy part, and a lead that comes in later
  const d = require('./pulsetune.js')(), L = listen(d.x), all = d.kicks, far = all.map((t) => Math.min(...L.beats.map((b) => Math.abs(b - t))) * 1000); check('  a fast song: one steady beat from the first bar to the last', Math.abs(L.bpm - d.bpm) < 0.1 && Math.max(...far) < 12, `${L.bpm.toFixed(2)} bpm, at most ${Math.max(...far).toFixed(0)} ms off`);
  for (const lv in LEVELS) {
    const m = makeMap(L, lv), has = (t) => m.some((n) => Math.abs(n.t - t) < 0.05 || (n.len && n.t < t && n.t + n.len > t)), part = (T) => T.filter(has).length / T.length, step = 60 / d.bpm / 2, on = m.filter((n) => { const u = (n.t - d.start) / step; return Math.abs(u - Math.round(u)) * step < 0.02; }).length / m.length;
    check(`  ${lv}: the tiles keep the beat`, on > 0.85, Math.round(on * 100) + '% on the beat or half of it'); check(`  ${lv}: the lead is in the tiles`, part(d.lead) > 0.85, Math.round(part(d.lead) * 100) + '%');
  }
}
if (only === 'calm') {   // a soft tune in a calm part: it is followed all the way, no long tile covers it, and there are only a little fewer tiles than in the loud part
  const d = require('./runtune.js')(true), L = listen(d.x), a = d.run[0], z = d.run[d.run.length - 1];
  for (const lv in LEVELS) {
    const m = makeMap(L, lv), has = d.run.filter((t) => m.some((n) => Math.abs(n.t - t) < 0.06)).length / d.run.length, rate = (p, q) => m.filter((n) => n.t >= p && n.t < q).length / (q - p), calm = rate(a, z), loud = rate(1, a - 1);
    check(`  ${lv}: a soft tune in a calm part is followed`, has > { easy: 0.35, normal: 0.56, hard: 0.57, extreme: 0.85 }[lv], Math.round(has * 100) + '%'); check(`  ${lv}: a calm part has not many fewer tiles`, calm > 0.7 * loud, `${calm.toFixed(1)} a second, the loud part ${loud.toFixed(1)}`);
  }
}
if (only === 'run') {   // an even run of notes in a calm part gets all of them, or only the beats, or always the same ones: never some here and some there
  const d = require('./runtune.js')(), L = listen(d.x);
  for (const lv in LEVELS) {
    const m = makeMap(L, lv), has = d.run.map((t) => m.some((n) => Math.abs(n.t - t) < 0.05)), all = has.filter(Boolean).length / has.length, bars = []; for (let i = 8; i + 8 <= has.length - 8; i += 8) bars.push(has.slice(i, i + 8).map((v) => (v ? 'o' : '.')).join('')); const most = Math.max(...bars.map((b) => bars.filter((q) => q === b).length)) / bars.length;
    if (lv === 'extreme') check(`  ${lv}: every note of an even run has a tile`, all > 0.95, Math.round(all * 100) + '%'); check(`  ${lv}: an even run has even tiles`, most >= 0.75 && has.filter((v, i) => i % 2 === 0 && v).length > 0.9 * has.length / 2, bars.join(' '));
  }
}
if (only === 'same') {   // a sound that comes back gets the same kind of tile every time
  const d = require('./sametune.js')(+process.argv[3]), L = listen(d.x);
  for (const lv in LEVELS) {
    const m = makeMap(L, lv), at = (t) => m.find((n) => Math.abs(n.t - t) < 0.06) || {}, of = (T, f) => T.filter((t) => f(at(t))).length, say = (k, n) => `${n} of ${d.sounds[k].length}`, name = `  ${process.argv[3]} ${lv}: `;
    const up = of(d.sounds.up, (n) => n.flick === 1), down = of(d.sounds.down, (n) => n.flick === -1), none = of(d.sounds.down, (n) => n.flick), long = of(d.sounds.long, (n) => n.len), fast = of(d.sounds.fast, (n) => n.flick), held = of(d.sounds.fast, (n) => n.len);
    check(name + 'a sound that shoots up is a flick to the right every time', up >= d.sounds.up.length - 1, say('up', up)); check(name + 'one that falls is a flick to the left every time, or never', down >= d.sounds.down.length * 0.75 || !none, say('down', down));
    check(name + 'one that rings on is held every time', long === d.sounds.long.length, say('long', long)); check(name + 'one that repeats fast is for taps', !fast && held <= d.sounds.fast.length * 0.06, `${fast} flicks, ${held} holds in ${d.sounds.fast.length}`);
    const stab = of(d.sounds.stab, (n) => n.flick || n.len); check(name + 'a short one is a tap every time', stab <= 1, say('stab', stab) + ' are not');
  }
}
if (only === 'back') {   // a tune that comes back has the same tiles in the same columns, also when the drums are others
  const d = require('./backtune.js')(+process.argv[3]), L = listen(d.x);
  for (const lv in LEVELS) {
    const m = makeMap(L, lv), at = (t) => m.find((n) => Math.abs(n.t - t) < 0.05); let both = 0, one = 0, same = 0, kind = 0;
    for (const [i, j] of [[0, 2], [0, 4], [1, 5]]) d.parts[i].notes.forEach((t, k) => { const a = at(t), b = at(d.parts[j].notes[k]); if (!a && !b) return; if (!a || !b) { one++; return; } both++; if (a.c === b.c) same++; if ((a.flick || 0) === (b.flick || 0) && !a.len === !b.len) kind++; });
    { const a = plain(L, lv), is = (n) => [n.t, n.c, n.len, ...(n.path || [])].join(), S = new Set(a.map(is)); check(`  ${process.argv[3]} ${lv}: without flick notes there are none; with them every other tile is the same`, a.every((n) => !n.flick) && m.every((n) => n.flick || S.has(is(n))) && a.filter((n) => n.len).length === m.filter((n) => n.len).length && a.length - m.length <= 0.12 * a.length, `${a.length} and ${m.length} tiles`); }
    const f = m.filter((n) => n.flick).length / L.dur * 60; check(`  ${process.argv[3]} ${lv}: there are enough flicks, and not too many`, f >= { easy: 6, normal: 8.5, hard: 10, extreme: 11 }[lv] && f < 22, f.toFixed(1) + ' a minute');
    check(`  ${process.argv[3]} ${lv}: a tune that comes back has its tiles in the same columns`, both > 15 && same >= both * (lv === 'easy' ? 0.7 : 0.8), `${same} of ${both}`); check(`  ${process.argv[3]} ${lv}: and the same notes get a tile, of the same kind`, one <= both * 0.4 && kind >= both * 0.7, `${one} only once, ${kind} of ${both} the same kind`);
  }
}
if (only === 'build') {   // 16 calm bars, then the drop, then calm again: the tiles build up with the song
  const { x: song, start, beat } = demoTune(22050, 124), from = Math.round(start * 22050), bar = Math.round(4 * beat * 22050), loop = song.subarray(from, from + 4 * bar), x = new Float32Array(bar * 48 + 22050); let seed = 3;
  for (let b = 0; b < 48; b++) { const big = b >= 16 && b < 32, src = (b % 4) * bar; for (let i = 0; i < bar && src + i < loop.length; i++) { seed = (seed * 16807) % 2147483647; const s = i / 22050 % (beat / 2); x[b * bar + i] = loop[src + i] * (big ? 0.7 : 0.18) + (big ? (seed / 1073741823.5 - 1) * 0.25 * Math.exp(-s * 25) : 0); } }
  const L = listen(x), a = 16 * bar / 22050, z = 32 * bar / 22050;
  for (const lv in LEVELS) { const m = makeMap(L, lv), big = m.filter((n) => n.t > a && n.t < z).length / (z - a), calm = m.filter((n) => n.t < a - 1 || n.t > z + 2).length / (L.dur - (z - a) - 3); check(`  ${lv}: calm parts have few tiles, big ones many`, big > 1.4 * calm && calm > 0.3, `${calm.toFixed(1)} and ${big.toFixed(1)} a second`); }
}
if (only === 'lead') {   // a melody under louder drums: its notes get the tiles
  const d = require('./leadtune.js')(+process.argv[3]), L = listen(d.x);
  for (const lv in LEVELS) { const m = makeMap(L, lv), got = d.notes.filter((t) => m.some((n) => Math.abs(n.t - t) < 0.06 || (n.path || []).some(([q]) => Math.abs(n.t + q - t) < 0.08))).length; check(`  ${process.argv[3]} ${lv}: the notes of the melody have tiles, though the drums are louder`, got >= d.notes.length * (lv === 'easy' ? 0.65 : 0.97), `${got} of ${d.notes.length}`); }
}
process.exit(bad ? 1 : 0);
