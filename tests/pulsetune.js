// A made-up song for map.test.js: 172 beats a minute, a kick on every beat that pushes the rest down, two short notes after each, a part full of drums at uneven places, a lead. { x, bpm, start, kicks, lead: [times] }
module.exports = () => {
  const R = 22050, bpm = 172, beat = 60 / bpm, start = 0.6, bars = 48, n = bars * 4, music = new Float32Array(Math.ceil((n * beat + 3) * R)), drums = new Float32Array(music.length), kicks = [], lead = []; let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tone = (t, m, len, v) => { const a = Math.round(t * R), f = 440 * 2 ** ((m - 69) / 12), k = Math.round(len * R); for (let i = 0; i < k && a + i < music.length; i++) { let y = 0; for (let h = 1; h < 8; h++) y += Math.sin(2 * Math.PI * f * h * i / R) / h; music[a + i] += y * v * Math.min(1, i / 100, (k - i) / 200); } };
  const kick = (t) => { let p = 0; for (let i = 0; i < 4000; i++) { const s = i / R; p += 2 * Math.PI * (50 + 200 * Math.exp(-s * 45)) / R; drums[Math.round(t * R) + i] += Math.sin(p) * Math.exp(-s * 14) * 0.7; } }, snap = (t, v) => { for (let i = 0; i < 1800; i++) drums[Math.round(t * R) + i] += (rnd() * 2 - 1) * v * Math.exp(-i / R * 60); };
  const riff = [45, 45, 48, 43, 45, 52, 50, 48], tune = [69, 72, 76, 74, 72, 67, 69, 64];
  for (let b = 0; b < n; b++) {
    const t = start + b * beat, bar = b >> 2; kick(t); kicks.push(t); if (bar >= 4) { tone(t + beat / 4, riff[b % 8] + 12, beat * 0.2, 0.13); tone(t + beat / 2, riff[b % 8] + 12, beat * 0.4, 0.16); }
    if (bar >= 16 && bar < 28) for (const u of [1, 2, 3]) if (rnd() < 0.55) snap(t + beat * u / 4, 0.1 + 0.25 * rnd());   // the busy part
    if (bar >= 28 && b % 2 === 0) { lead.push(t); tone(t, tune[(b >> 1) % 8] + 12, beat * 1.7, 0.2); }
  }
  for (let i = 0; i < music.length; i++) { const u = ((i / R - start) / beat % 1 + 1) % 1 * beat; music[i] = music[i] * Math.min(1, 0.15 + u / 0.09) + drums[i]; }
  return { x: music, bpm, start, kicks, lead };
};
