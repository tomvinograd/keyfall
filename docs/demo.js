// "First Keys": a short tune made by the game itself, so there is always something to play, also with no network.
'use strict';
function demoTune(rate = 22050, bpm = 112) {
  const beat = 60 / bpm, start = 0.5, bars = 18, x = new Float32Array(Math.ceil((start + bars * 4 * beat + 2) * rate)), times = [];
  const tone = (t, midi, len, vol) => {
    const f = 440 * Math.pow(2, (midi - 69) / 12), a = Math.round(t * rate), n = Math.min(x.length - a, Math.round((len + 0.5) * rate));
    const env = new Float32Array(n), fall = Math.exp(-1.9 / len / rate), off = Math.exp(-14 / rate); let e = 1;
    for (let i = 0; i < n; i++) { env[i] = Math.min(1, i / rate / 0.004) * e * vol; e *= fall; if (i / rate > len) e *= off; }
    for (let h = 1; h <= 6 && f * h < rate / 2; h++) {   // each overtone = a ringing filter: no sin() per sample, quick on phones
      const w = 2 * Math.PI * f * h / rate, r = Math.exp(-h * 1.6 / rate), k1 = 2 * r * Math.cos(w), k2 = r * r; let y1 = 0, y2 = -Math.sin(w) / r;
      const g = 1 / (h * h * 0.7 + 0.3);
      for (let i = 0; i < n; i++) { x[a + i] += y1 * g * env[i]; const y = k1 * y1 - k2 * y2; y2 = y1; y1 = y; }
    }
    times.push(t);
  };
  const kick = (t) => { times.push(t); const a = Math.round(t * rate); let ph = 0; for (let i = 0; i < 0.2 * rate && a + i < x.length; i++) { const s = i / rate; ph += 2 * Math.PI * (48 + 110 * Math.exp(-s * 38)) / rate; x[a + i] += Math.sin(ph) * Math.exp(-s * 20) * 0.5; } };
  let seed = 7; const noise = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
  const hat = (t, v) => { times.push(t); const a = Math.round(t * rate); let p = 0; for (let i = 0; i < 0.05 * rate && a + i < x.length; i++) { const w = noise(); x[a + i] += (w - p) * Math.exp(-i / rate * 95) * v; p = w; } };
  const roots = [45, 41, 48, 43], chord = [[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]];
  const A = [[0, 76, 1], [1, 74, 0.5], [1.5, 72, 0.5], [2, 74, 1], [3, 69, 1]], B = [[0, 72, 0.5], [0.5, 74, 0.5], [1, 77, 1], [2, 76, 0.5], [2.5, 74, 0.5], [3, 72, 1]],
    C = [[0, 79, 1.5], [1.5, 76, 0.5], [2, 72, 1], [3, 74, 0.5], [3.5, 76, 0.5]], D = [[0, 74, 1], [1, 71, 0.5], [1.5, 74, 0.5], [2, 79, 2]];
  for (let b = 0; b < bars; b++) {
    const t = start + b * 4 * beat, q = b % 4;
    if (b === bars - 1) { for (const m of [45, 57, 64, 69, 76]) tone(t, m, 3.5 * beat, 0.16); break; }
    tone(t, roots[q], 2 * beat, 0.3); tone(t + 2 * beat, roots[q] + 7, 2 * beat, 0.22);
    for (const [at, m, l] of [A, B, C, D][q]) if (b > 0) tone(t + at * beat, m + (b > 12 && q === 3 && at === 2 ? 5 : 0), l * beat, 0.26);
    if (b > 3) for (let i = 0; i < 4; i++) { if (i % 2 === 0) kick(t + i * beat); hat(t + (i + 0.5) * beat, 0.1); }
    if (b > 7) for (let i = 0; i < 8; i++) tone(t + (i + 0.5) * beat / 2, chord[q][i % 3], beat / 3, 0.09);
  }
  let top = 0; for (const v of x) top = Math.max(top, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] *= 0.85 / top;
  return { x, rate, bpm, beat, start, times: [...new Set(times.map((t) => +t.toFixed(4)))].sort((a, b) => a - b) };
}
if (typeof module !== 'undefined') module.exports = { demoTune };
