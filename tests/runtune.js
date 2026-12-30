// A made-up song for map.test.js: 170 beats a minute, a loud part with drums, then a calm part where the tune is an even run of short plucked notes, two in a beat, all as strong as each other. It begins in the middle of a bar. { x, bpm, run: [times] }
// soft: the notes of the run are not all as loud, each rings on into the next, and there is wind behind them
module.exports = (soft = false) => {
  const R = 22050, bpm = 170, beat = 60 / bpm, start = 0.5, x = new Float32Array(Math.ceil((168 * beat + 3) * R)), run = []; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
  const tone = (t, m, len, v, edge = 80) => { const a = Math.round(t * R), f = 440 * 2 ** ((m - 69) / 12), k = Math.round(len * R); for (let i = 0; i < k && a + i < x.length; i++) { let y = 0; for (let h = 1; h < 8; h++) y += Math.sin(2 * Math.PI * f * h * i / R) / h; x[a + i] += y * v * Math.min(1, i / edge, (k - i) / 300); } };
  const kick = (t) => { let p = 0; for (let i = 0; i < 4000; i++) { const s = i / R; p += 2 * Math.PI * (50 + 180 * Math.exp(-s * 45)) / R; x[Math.round(t * R) + i] += Math.sin(p) * Math.exp(-s * 14) * 0.6; } }, hiss = (t) => { for (let i = 0; i < 2500; i++) x[Math.round(t * R) + i] += rnd() * 0.25 * Math.exp(-i / R * 50); };
  const up = [57, 64, 69, 72, 76, 72, 69, 64], low = [45, 41, 48, 43];
  for (let b = 0; b < 168; b++) {
    const t = start + b * beat;
    if (b < 64 || b >= 130) { kick(t); hiss(t + beat / 2); for (const m of [45, 57, 60, 64, 69]) tone(t, m + (b >> 3) % 3, beat * 0.9, 0.07); }
    else if (b >= 66) for (const h of [0, 1]) { const u = t + h * beat / 2; run.push(u); if (soft) tone(u, up[(2 * b + h) % 8], beat * 0.6, [0.06, 0.035, 0.05, 0.03, 0.055][(2 * b + h) % 5], 200); else { tone(u, up[(2 * b + h) % 8], beat * 0.42, 0.12, 30); tone(u, low[(b >> 3) % 4], beat * 0.42, 0.1, 30); } }
  }
  if (soft) for (let i = Math.round((start + 66 * beat) * R), y = 0; i < (start + 130 * beat) * R; i++) { y += 0.2 * (rnd() - y); x[i] += 0.015 * y; }
  return { x, bpm, run };
};
