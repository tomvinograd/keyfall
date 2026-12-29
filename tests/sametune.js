// A made-up song for map.test.js where the same few sounds come back at uneven places. { x, sounds: { up, down, long, stab, fast: [times] } }
module.exports = (bpm = 120) => {
  const R = 22050, beat = 60 / bpm, bars = 32, x = new Float32Array(Math.ceil((bars * 4 * beat + 3) * R)), sounds = { up: [], down: [], long: [], stab: [], fast: [] }; let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
  const tone = (t, m, len, v, zip = 0) => { const a = Math.round(t * R), n = Math.round(len * R), f0 = 440 * 2 ** ((m - 69) / 12); let p = 0; for (let i = 0; i < n + 500 && a + i < x.length; i++) { const st = zip * Math.min(1, Math.max(0, (i / R - 0.03) / 0.17)); p += 2 * Math.PI * f0 * 2 ** (st / 12) / R; let y = 0; for (let h = 1; h <= 8; h++) y += Math.sin(p * h) / h; x[a + i] += y * v * Math.min(1, i / 120) * (i > n ? 1 - (i - n) / 500 : 1); } };
  const kick = (t) => { let p = 0; for (let i = 0; i < 4000; i++) { const s = i / R; p += 2 * Math.PI * (48 + 150 * Math.exp(-s * 40)) / R; x[Math.round(t * R) + i] += Math.sin(p) * Math.exp(-s * 16) * 0.6; } }, hat = (t) => { for (let i = 0; i < 1800; i++) x[Math.round(t * R) + i] += rnd() * 0.12 * Math.exp(-i / R * 70); };
  for (let b = 0; b < bars * 4; b++) { kick(0.5 + b * beat); hat(0.5 + (b + 0.5) * beat); }
  const what = { u: (t) => { tone(t, 60, 0.24, 0.3, 9); sounds.up.push(t); }, d: (t) => { tone(t, 76, 0.24, 0.3, -9); sounds.down.push(t); }, L: (t) => { for (const m of [57, 64, 69]) tone(t, m, 1.6 * beat, 0.13); sounds.long.push(t); }, s: (t) => { tone(t, 67, 0.16, 0.28); sounds.stab.push(t); }, f: (t) => { for (let i = 0; i < 8; i++) { tone(t + i * beat / 4, 72, beat / 5, 0.25); sounds.fast.push(t + i * beat / 4); } } };
  // one letter a beat
  const song = 'L.u.s.d.' + 'L.s.f.u.' + 's.u.L.s.' + 'f.L.d.s.' + 'u.L.s.f.' + 'd.s.u.L.' + 'L.d.f.s.' + 's.f.u.L.'; for (let b = 0; b < bars * 4; b++) (what[song[b % song.length]] || (() => {}))(0.5 + b * beat);
  let top = 0; for (const v of x) top = Math.max(top, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] /= top; return { x, sounds };
};
