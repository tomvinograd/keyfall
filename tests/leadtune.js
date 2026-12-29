// A made-up song whose melody is quieter than its drums: struck notes off the beat, under kicks, claps and hats. { x, notes }: when each note of the melody starts
module.exports = (bpm = 124) => {
  const R = 22050, beat = 60 / bpm, bars = 24, x = new Float32Array(Math.round((bars * 4 * beat + 2) * R)), notes = []; let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
  const tone = (t, m, len, v) => { const f = 440 * 2 ** ((m - 69) / 12), a = Math.round(t * R), n = Math.round(len * R); for (let i = 0; i < n; i++) { let y = 0; for (let h = 1; h < 8; h++) y += Math.sin(6.2832 * f * h * i / R) / h; x[a + i] += y * v * Math.min(1, i / 60, (n - i) / 300); } };
  const kick = (t) => { let p = 0; const a = Math.round(t * R); for (let i = 0; i < 5000; i++) { const s = i / R; p += 6.2832 * (48 + 220 * Math.exp(-s * 35)) / R; x[a + i] += Math.sin(p) * Math.exp(-s * 13) * 0.8; } }, hiss = (t, v, fall) => { const a = Math.round(t * R); for (let i = 0; i < 4000; i++) x[a + i] += rnd() * v * Math.exp(-i / R * fall); };
  const line = [[0, 72], [0.75, 75], [1.5, 79], [2.25, 77], [3, 75], [3.5, 70]], other = [[0, 74], [0.75, 70], [1.5, 67], [2, 70], [2.75, 74], [3.5, 77]];
  for (let b = 0; b < bars; b++) {
    const at = 0.3 + b * 4 * beat; for (let q = 0; q < 4; q++) { kick(at + q * beat); hiss(at + (q + 0.5) * beat, 0.5, 45); if (q % 2) hiss(at + q * beat, 0.6, 22); hiss(at + (q + 0.25) * beat, 0.3, 60); hiss(at + (q + 0.75) * beat, 0.3, 60); }
    if (b >= 2) for (const [d, m] of b % 4 === 3 ? other : line) { const t = at + d * beat; tone(t, m + (b % 8 > 3 ? -2 : 0), 0.42 * beat, 0.11); notes.push(t); }
  }
  let top = 0; for (const v of x) top = Math.max(top, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] /= top; return { x, notes };
};
