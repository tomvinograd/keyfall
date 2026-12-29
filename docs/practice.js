// Practice: one part of the song, over and over, slower at first. It speeds up by itself when nearly every tile was hit.
'use strict';
const PACES = [[0.6, 'Slow'], [0.8, 'Medium'], [1, 'Full speed']], ENOUGH = 0.92;   // this much hit = the next speed
let drill = null;   // { p: which part, k: which speed, me: this start of it, made: the parts already slowed down }

// The song in parts of 8 bars, from its first tile on. A part without a tile is left out. [{ a, z, notes }]
function partsOf(notes, beats, dur) {
  const b = beats && beats.length > 1 ? beats : Array.from({ length: Math.ceil(dur * 2) }, (_, i) => i / 2), t0 = notes[0] ? notes[0].t : 0; let i = 0; while (i + 1 < b.length && b[i + 1] <= t0 + 0.1) i++;
  const cuts = [0]; for (i += 32; i < b.length; i += 32) cuts.push(b[i] - 0.06); cuts.push(dur + 1);   // a tile just before the beat belongs to it
  const out = []; for (let k = 0; k + 1 < cuts.length; k++) { const N = notes.filter((n) => n.t >= cuts[k] && n.t < cuts[k + 1]); if (!N.length) continue; const z = Math.min(dur, Math.max(cuts[k + 1], ...N.map((n) => n.t + n.len))); if (N.length < 6 && out.length) { const o = out.at(-1); o.notes.push(...N); o.z = z; } else out.push({ a: k ? cuts[k] : Math.max(0, N[0].t - 0.1), z, notes: N }); }
  return out;
}

// The same sound, slower, at the same pitch: short overlapping pieces are laid further apart, each moved a little so that its waves go on where the last one's were
function slower(chs, rate, k) {
  const n = chs[0].length, hop = Math.round(rate * 0.02), W = 2 * hop, far = Math.round(rate * 0.009), len = Math.ceil(n / k), out = chs.map(() => new Float32Array(len + W)), win = Float32Array.from({ length: W }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / W)), one = new Float32Array(n); for (const c of chs) for (let i = 0; i < n; i++) one[i] += c[i];
  const like = (p, q, by) => { let s = 0, e = 1e-6; for (let i = 0; i < W; i += by) { const v = one[p + i] || 0; s += v * (one[q + i] || 0); e += v * v; } return s / Math.sqrt(e); };
  let last = null; for (let m = 0; m * hop < len; m++) {
    let p = Math.round(k * (m * hop + hop) - hop); if (last !== null) { const q = last + hop; let best = -Infinity, d = 0; for (let j = -far; j <= far; j += 6) { const v = like(p + j, q, 5); if (v > best) { best = v; d = j; } } const mid = d; best = -Infinity; for (let j = mid - 5; j <= mid + 5; j++) { const v = like(p + j, q, 3); if (v > best) { best = v; d = j; } } p += d; }
    chs.forEach((c, h) => { const o = out[h], a = m * hop; for (let i = Math.max(0, -p); i < W && p + i < n; i++) o[a + i] += c[p + i] * win[i]; }); last = p;
  }
  return out.map((o) => o.subarray(0, len));
}
function pieceOf(part, k) {   // the sound and the tiles of a part, with two beats before it to get into it
  const { buf, beats } = cur, beat = beats && beats.length > 1 ? (beats.at(-1) - beats[0]) / (beats.length - 1) : 0.5, a = Math.max(0, part.a - 2 * beat), z = Math.min(buf.duration, part.z + 0.3), r = buf.sampleRate, from = Math.round(a * r), to = Math.round(z * r);
  const chs = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i).slice(from, to)), fade = Math.round(r * 0.25); for (const c of chs) for (let i = 0; i < Math.min(fade, c.length); i++) { c[c.length - 1 - i] *= i / fade; if (i < fade / 8) c[i] *= i / (fade / 8); }
  const S2 = k === 1 ? chs : slower(chs, r, k), b = sound().createBuffer(S2.length, S2[0].length, r); S2.forEach((c, i) => b.copyToChannel(c, i));
  return { buffer: b, notes: part.notes.map((n) => ({ ...n, t: (n.t - a) / k, len: n.len / k, ...(n.path && { path: n.path.map(([d, c]) => [d / k, c]) }) })) };
}

// ---- what was missed where, for each song and level: { n: how many tiles the map had, m: [missed in each part, or null] }
const slips = () => { const q = (S.slips || {})[keyOf(level)], n = cur.maps[level].length; return q && q.n === n ? q.m : []; };
function slipped(m) { S.slips = { ...S.slips, [keyOf(level)]: { n: cur.maps[level].length, m } }; save(); }
function hardest(times) {   // after a whole song: keeps what was missed, and tells the part that needs it most
  const P = partsOf(cur.maps[level], cur.beats, cur.buf.duration), m = P.map((p) => times.filter((t) => p.notes.some((n) => Math.abs(n.t - t) < 1e-6)).length); slipped(m); const i = m.indexOf(Math.max(...m)); return m[i] >= 2 ? i : -1;
}

// ---- the screen: a speed, and the parts
const long = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s) % 60).padStart(2, '0');
function openDrill() { if (!cur || !cur.maps) return; go('practice'); say('drillMsg'); drillList(); }
function drillList(at = -1) {
  if (!(S.pace in PACES)) S.pace = 0; const P = partsOf(cur.maps[level], cur.beats, cur.buf.duration), m = slips(), top = Math.max(1, ...m.map((v) => v || 0)); $('drillSong').textContent = `${cur.s.title}, ${LV[level]}${flicking() ? ' with flicks' : ''}`;
  document.querySelectorAll('#speeds button').forEach((b, i) => { b.setAttribute('aria-checked', i === S.pace); b.onclick = () => { S.pace = i; save(); drillList(); }; });
  $('parts').replaceChildren(...P.map((p, i) => { const l = document.createElement('li'), b = document.createElement('button'), t = document.createElement('b'), s = document.createElement('span'); t.textContent = `${long(p.a)} to ${long(p.z > cur.buf.duration - 0.5 ? cur.buf.duration : p.z)}`; s.textContent = m[i] ? `${m[i]} missed` : m[i] === 0 ? 'All hit' : `${p.notes.length} tiles`; if (m[i]) s.className = m[i] === top ? 'most' : 'some'; else if (m[i] === 0) s.className = 'none'; b.append(t, s); b.onclick = () => practise(i, S.pace); l.append(b); return l; }));
  if (at >= 0 && $('parts').children[at]) $('parts').children[at].scrollIntoView({ block: 'center' });
}
function practise(p, k) { sound().resume().catch(() => {}); drill = { p, k, made: new Map() }; startRound(); }
async function startRound(word) {
  const d = drill, me = (d.me = Symbol()), P = partsOf(cur.maps[level], cur.beats, cur.buf.duration), part = P[d.p], [k, name] = PACES[d.k]; if (!part) { drilled(); return; }
  if (!d.made.has(d.k)) { if (at() === 'practice') say('drillMsg', 'Getting this part ready…'); else if (word) { el('hint').textContent = word; el('hint').className = ''; el('hint').hidden = false; } await new Promise((z) => setTimeout(z, 30)); if (drill !== d || d.me !== me) return; d.made.set(d.k, pieceOf(part, k)); }
  if (document.hidden) { drilled(); return; } say('drillMsg'); go('game'); const q = d.made.get(d.k);
  const run = startGame({ hue: hueOf(cur.s), buffer: q.buffer, notes: q.notes, level: level === 'dare' ? 'mine' : level, slow: k, offset: S.offset / 1000, onEnd: (r) => { if (drill === d) rounded(r, part); } });
  el('hint').textContent = word || `${name}. It starts over by itself, and gets faster when you hit nearly all.`; run.catch(() => { drilled(); say('drillMsg', 'The sound could not start. Tap a part again.'); });
}
function rounded(r, part) {
  const d = drill, all = part.notes.length, got = all - r.tally[3], good = got / all >= ENOUGH, full = d.k === PACES.length - 1; if (full) { const m = [...slips()]; for (let i = 0; i <= d.p; i++) m[i] ??= null; m[d.p] = r.tally[3]; slipped(m); }
  if (!got) { drilled(); return; } if (good && full) { const p = d.p; drilled(); say('drillMsg', got === all ? `All ${all} hit at full speed. This part is yours!` : `${got} of ${all} hit at full speed. Well done!`); drillList(p); return; }
  if (good) d.k++; startRound(`${got === all ? `All ${all} hit!` : `${got} of ${all} hit.`} ${good ? `Now ${PACES[d.k][1].toLowerCase()}.` : 'Once more.'}`);
}
function drilled() { const p = drill ? drill.p : -1; stopGame(); if (ctx) ctx.suspend(); drill = null; go('practice'); say('drillMsg'); drillList(p); }
$('toDrill').onclick = openDrill; $('drillBack').onclick = () => go('song');
