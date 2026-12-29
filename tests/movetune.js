// A made-up song for map.test.js where it is known what the sound does and when. { x, parts: [{ name, a, z }], glides, joins, zips, stops, leaps, runs, crashes, breaths: [{ t, d }], steps: smaller leaps, rings: notes of about half a second }
module.exports = (bpm = 120) => {
  const R = 22050, beat = 60 / bpm, names = ['plain', 'glide', 'steady', 'zip', 'plain2', 'join', 'stop', 'leap', 'scale', 'crash', 'breath'], bars = 6, x = new Float32Array(Math.ceil((names.length * bars * 4 * beat + 2) * R)), out = { beat, parts: [], glides: [], joins: [], zips: [], stops: [], leaps: [], runs: [], steps: [], rings: [], crashes: [], breaths: [] };
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
  // a tone with overtones; from another pitch when bend = [seconds after the start, how long it takes, semitones]
  const tone = (t, m, len, v, bend) => { const a = Math.round(t * R), n = Math.round(len * R), f0 = 440 * 2 ** ((m - 69) / 12); let p = 0; for (let i = 0; i < n + 500 && a + i < x.length; i++) { const s = i / R, st = bend ? bend[2] * Math.min(1, Math.max(0, (s - bend[0]) / bend[1])) : 0; p += 2 * Math.PI * f0 * 2 ** (st / 12) / R; let y = 0; for (let h = 1; h <= 8; h++) y += Math.sin(p * h) / h; x[a + i] += y * v * Math.min(1, i / 120) * (i > n ? 1 - (i - n) / 500 : 1); } };
  const kick = (t) => { let p = 0; for (let i = 0; i < 4000; i++) { const s = i / R; p += 2 * Math.PI * (48 + 150 * Math.exp(-s * 40)) / R; x[Math.round(t * R) + i] += Math.sin(p) * Math.exp(-s * 16) * 0.6; } }, hat = (t, v) => { for (let i = 0; i < 1800; i++) x[Math.round(t * R) + i] += rnd() * v * Math.exp(-i / R * 70); };
  names.forEach((name, k) => {
    const a = 0.5 + k * bars * 4 * beat; out.parts.push({ name, a, z: a + bars * 4 * beat });
    for (let b = 0; b < bars * 4; b++) if (name !== 'stop' || b % 8 < 4) { kick(a + b * beat); hat(a + (b + 0.5) * beat, 0.12); }
    for (let bar = 0; bar < bars; bar++) { const t = a + bar * 4 * beat, up = bar % 2 ? -1 : 1;
      if (name.startsWith('plain')) for (let i = 0; i < 4; i++) tone(t + i * beat, 67, 0.2, 0.25);   // the same short note, over and over
      if (name === 'steady') tone(t, 67, 3.4 * beat, 0.25);
      if (name === 'glide') { tone(t, up > 0 ? 64 : 71, 2.6 * beat, 0.25, [1.4 * beat, 0.2, 5 * up]); out.glides.push({ t: t + 1.4 * beat + 0.1, d: up }); }
      if (name === 'zip') { tone(t, 67, 0.2, 0.25); tone(t + 2 * beat, up > 0 ? 62 : 72, 0.24, 0.3, [0.03, 0.17, 7 * up]); out.zips.push({ t: t + 2 * beat, d: up }); }
      if (name === 'join') { tone(t, 67, 2 * beat - 0.02, 0.25); tone(t + 2 * beat, 67 + 4 * up, 1.5 * beat, 0.25); out.joins.push({ t: t + 2 * beat, d: up }); }
      if (name === 'stop' && bar % 2 === 0) { for (let i = 0; i < 4; i++) tone(t + i * beat, 67, 0.2, 0.25); tone(t + 4 * beat, 67, 0.15, 0.4); kick(t + 4 * beat); out.stops.push({ t: t + 4 * beat }); }
      if (name === 'leap') { tone(t, 62, 0.45, 0.25); tone(t + beat, 62 + 12, 0.2, 0.3); out.leaps.push({ t: t + beat, d: 1 }); out.steps.push({ t, d: -1 }); out.rings.push({ t }); }
      if (name === 'scale') { [0, 2, 4, 5].forEach((d, i) => tone(t + i * beat / 2, 64 + d * up, beat / 2 - 0.02, 0.25)); out.runs.push({ t: t + 1.5 * beat, d: up }); out.steps.push({ t, d: bar ? up : 0 }); }
      if (name === 'crash') { tone(t + beat, 67, 0.2, 0.25); tone(t + 3 * beat, 67, 0.2, 0.25); if (bar % 2) { const a = Math.round(t * R); for (let i = 0; i < R * 1.5; i++) x[a + i] += rnd() * 0.45 * Math.exp(-i / R * 2.2); out.crashes.push({ t }); } }
      if (name === 'breath') { for (let i = 0; i < 3; i++) tone(t + i * beat / 2, [67, 69, 71][i], 0.34 * beat, 0.25); out.breaths.push({ t: t + beat }); }
    }
  });
  let top = 0; for (const v of x) top = Math.max(top, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] /= top; return { x, ...out };
};
