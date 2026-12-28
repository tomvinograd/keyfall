// The map editor: the song as a long sheet with four columns. Tap = a tile; it snaps to the beat. Kept in IndexedDB as 'mine:' + song.
'use strict';
const clock = (sec) => Math.floor(sec / 60) + ':' + String(Math.round(sec) % 60).padStart(2, '0');
const NEAR = 0.16;   // seconds: two tiles in one column are never closer, or one finger could not play them
const E = { notes: [], back: [], fwd: [], beats: [], sel: null, pos: 0, dur: 0, v: 200, div: 2, mode: '', fly: 0, wait: 0 };   // mode: '' | 'play' | 'rec'
const paper = $('paper'), hushed = () => { clearTimeout(E.tell); E.tell = 0; };
let e2 = null, eW = 0, eH = 0, trial = null;   // trial = where a try-out started

// ---- opening and closing
$('toEdit').onclick = async () => {
  if (!cur || !cur.maps) return; const me = cur, b = $('toEdit');
  if (!me.beats) {   // tiles from before version 20 came without the beats
    b.disabled = true; say('songMsg', 'Finding the beat, only the first time…');
    try { const m = await make(me.s, me.buf); me.beats = m.beats; } catch { if (cur === me) say('songMsg', 'The editor could not open. Try again.'); return; } finally { b.disabled = false; }
    if (cur !== me || at() !== 'song') return; say('songMsg');
  }
  stretch(me.beats, me.buf.duration); Object.assign(E, { me, dur: me.buf.duration, notes: me.maps.mine || [], back: [], fwd: [], sel: null, pos: 0, fly: 0, mode: '', changed: false, saved: true });
  go('edit'); $('seek').max = E.dur; zoom(); look(); if (!E.notes.length) begin();
};
function stretch(b, dur) {   // the beats, carried on to both ends of the song
  const gaps = b.slice(1).map((x, i) => x - b[i]).sort((x, y) => x - y), len = gaps[gaps.length >> 1] || 0.5, all = b.length > 1 ? [...b] : [0, len];
  while (all[0] > 0) all.unshift(all[0] - len); while (all.at(-1) < dur) all.push(all.at(-1) + len); E.beats = all; E.beat = len;
}
function closeEditor() {
  halt(); keepMap(); $('begin').close(); const { me } = E; if (cur !== me) return; const has = !!E.notes.length;
  if (has) me.maps.mine = E.notes; else delete me.maps.mine;
  if (E.changed) { delete S.best[me.s.id + '/mine']; if (S.won) delete S.won[me.s.id + '/mine']; me.s.mine = has; save(); } if (has && E.changed) level = 'mine'; go('song'); levels();
}
$('editDone').onclick = closeEditor;
let writing = Promise.resolve();
function keepMap() {   // one after the other, so an older map never comes last
  clearTimeout(E.wait); if (E.saved || !E.me) return; E.saved = true; const key = 'mine:' + E.me.s.id, notes = E.notes;
  writing = writing.then(() => db('readwrite', (t) => (notes.length ? t.put({ notes }, key) : t.delete(key)))).then(lasting).catch((e) => { console.warn(e); E.saved = false; tell('Your map could not be saved. There may be no room on this device.'); });
}
addEventListener('pagehide', keepMap); document.addEventListener('visibilitychange', () => { if (document.hidden && at() === 'edit') { halt(); keepMap(); } });

// ---- changing the map; every step can be taken back
const order = (a, b) => a.t - b.t || a.c - b.c;
function mark() { E.back.push(E.notes); if (E.back.length > 200) E.back.shift(); E.fwd = []; }
function set(notes, sel = null) { E.notes = notes.sort(order); E.sel = sel; E.saved = false; E.changed = true; clearTimeout(E.wait); E.wait = setTimeout(keepMap, 500); look(); }
const swap = (n, to) => set([...E.notes.filter((o) => o !== n), to], to);
const clash = (a, b) => legs(a).some((p) => legs(b).some((q) => p.c === q.c && q.a - p.z < NEAR - 1e-6 && p.a - q.z < NEAR - 1e-6));
const fits = (n, but) => n.t >= 0 && n.t + n.len <= E.dur && !E.notes.some((o) => o !== but && clash(o, n));
const inward = (c, way) => (c === 0 ? 1 : c === 3 ? -1 : way);   // a flick never goes off the screen: there Android's own back swipe is
const LEG = 0.2, shape = (n, len, path = n.path || []) => { const p = len < 0.14 ? [] : path.filter(([d]) => d <= len - LEG * 0.7), to = { t: n.t, c: n.c, len: len < 0.14 ? 0 : len }; if (p.length) to.path = p; if (n.flick && !to.len) to.flick = inward(n.c, n.flick); return to; };   // LEG = the shortest piece of a slide, in seconds
function add(n) { if (!fits(n)) return tell('Too close to another tile in this column.'); mark(); set([...E.notes, n], n); }
function step(from, to) { if (!from.length) return; halt(); to.push(E.notes); set([...from.pop()]); }
$('undo').onclick = () => step(E.back, E.fwd); $('redo').onclick = () => step(E.fwd, E.back);
function remove() { const n = E.sel; if (!n) return; mark(); set(E.notes.filter((o) => o !== n)); }
function longer(d) {   // to the next or the last line of the grid
  const n = E.sel; if (!n) return; const cell = E.div ? E.beat / E.div : 0.1, end = n.t + n.len; let to = snap(end + d * cell); if ((to - end) * d < cell * 0.4) to = snap(end + d * cell * 1.5);
  resize(n, to - n.t, true);
}
function resize(n, len, step, path) { const to = shape(n, len, path); if (to.len === n.len && JSON.stringify(to.path) === JSON.stringify(n.path)) return n; if (!fits(to, n)) { if (step) tell('Another tile or the end of the song is in the way.'); return n; } if (step) mark(); swap(n, to); return to; }
$('flick').onclick = () => { const n = E.sel; if (!n || n.len) return; const to = shape(n, 0), edge = n.c === 0 || n.c === 3; if (!n.flick) to.flick = inward(n.c, 1); else if (n.flick === 1 && !edge) to.flick = -1; else delete to.flick; mark(); swap(n, to); };   // none, right, left
$('remove').onclick = remove; $('longer').onclick = () => longer(1); $('shorter').onclick = () => longer(-1);
function begin() { $('beginCancel').hidden = !E.notes.length; $('begin').showModal(); }
$('restart').onclick = () => { halt(); begin(); }; $('beginCancel').onclick = () => $('begin').close();
document.querySelectorAll('#begin [data-from]').forEach((b) => (b.onclick = () => { $('begin').close(); const m = E.me.maps[b.dataset.from] || []; if (!m.length && !E.notes.length) return; mark(); set(m.map((n) => shape(n, n.len || 0))); }));

// ---- the grid
function spot(t) { const b = E.beats; let a = 0, z = b.length - 2; while (a < z) { const m = (a + z + 1) >> 1; if (b[m] <= t) a = m; else z = m - 1; } return a; }
function snap(t, div = E.div) { if (!div) return Math.max(0, Math.min(E.dur, t)); const i = spot(t), b = E.beats[i], len = E.beats[i + 1] - b, s = b + len * Math.round((t - b) / len * div) / div; return s < 0 ? s + len / div : s > E.dur ? s - len / div : s; }
function zoom() { E.div = +$('grid').value; E.v = E.div ? Math.max(70, Math.min(800, 46 * E.div / E.beat)) : 260; ask2(); }   // a line of the grid is a finger wide
$('grid').onchange = () => { zoom(); $('grid').blur(); };

// ---- the sound
async function run(mode) {
  halt(); const c = sound(), me = (E.run = Symbol()); E.sel = null; E.fly = 0; if (E.pos > E.dur - 0.3) E.pos = 0; await c.resume(); if (E.run !== me || at() !== 'edit') return;
  const from = Math.max(0, E.pos), when = c.currentTime + (mode === 'rec' ? 1.2 : 0.12); E.src = c.createBufferSource(); E.src.buffer = E.me.buf; E.src.connect(c.destination); E.src.start(when, from);
  E.out = c.createGain(); E.out.gain.value = 0.35; E.out.connect(c.destination); E.told = from - 0.001;
  G.start = when - from; G.offset = S.offset / 1000; sync(true); E.mode = mode; E.keys = [null, null, null, null]; E.take = []; E.before = E.notes; look();
}
function halt() {
  E.run = null; if (!E.mode) return; if (E.mode === 'rec') for (let c = 0; c < 4; c++) release(c, timeAt(performance.now()));
  if (E.mode === 'rec' && E.notes !== E.before) { E.back.push(E.before); E.fwd = []; }   // all of one take is one step
  E.mode = ''; try { E.src.stop(); } catch {} E.src.disconnect(); E.out.disconnect(); E.pos = Math.max(0, Math.min(E.dur, E.pos)); look();
}
function ticks() {   // a click on every tile, so you hear if it sits right
  const to = ctx.currentTime - G.start + 0.2; for (const n of E.notes) { if (n.t > to) break; for (const [t, c] of [[n.t, n.c], ...(n.path || []).map(([d, c]) => [n.t + d, c])]) { if (t <= E.told || t > to) continue; const o = ctx.createOscillator(), a = ctx.createGain(), w = G.start + t; o.frequency.value = 1500 + c * 200; a.gain.setValueAtTime(1, w); a.gain.exponentialRampToValueAtTime(0.001, w + 0.05); o.connect(a).connect(E.out); o.start(w); o.stop(w + 0.06); } } E.told = Math.max(E.told, to);
}
$('hear').onclick = () => (E.mode === 'play' ? halt() : run('play')); $('rec').onclick = () => (E.mode === 'rec' ? halt() : run('rec'));
// tapping along: a press is a tile, a long press a long one
function press(c, t) { if (E.mode === 'rec' && !E.keys[c]) E.keys[c] = { t, path: [] }; }
function release(c, t) {
  const k = E.keys && E.keys[c]; if (!k) return; E.keys[c] = null; if (k.t < -0.2) return; E.take.push({ c, t: k.t, end: t, path: k.path }); const all = [...E.before];
  for (const n of settle(E.take)) for (const len of n.len ? [n.len, 0] : [0]) { const to = shape(n, len); if (n.t + len <= E.dur && !all.some((o) => clash(o, to))) { all.push(to); break; } }
  set(all);
}
// Where the taps of a take belong. Taps that come faster than the lines of the grid get finer lines, so quick ones stay one after the other;
// only taps within TOGETHER of each other are one moment.
const TOGETHER = 0.04;
function settle(take) {
  const q = [...take].sort((a, b) => a.t - b.t), out = []; let first = null, last = null;   // first = the first tap of this moment
  for (const k of q) {
    const gap = Math.min(...q.map((o) => Math.abs(o.t - k.t)).filter((d) => d > TOGETHER)), beat = E.beats[spot(k.t) + 1] - E.beats[spot(k.t)]; let div = E.div;
    if (div && gap < 0.8 * beat / div) do div *= 2; while (div < E.div * 8 && beat / div > 1.3 * gap);
    let t = snap(k.t, div); if (first && k.t - first.t <= TOGETHER) t = E.div ? last : t; else { if (last !== null && t <= last + 0.001) t = div ? Math.min(last + beat / (div === E.div ? div * 2 : div), last + k.t - first.t) : k.t; first = k; }
    last = t; const len = k.end - k.t >= 0.3 ? snap(k.end, div) - t : 0; const path = []; let was = 0, col = k.c;   // the columns the finger went to
    if (len) for (const [at, c] of k.path || []) { const d = snap(at, div) - t; if (c === col) continue; if (path.length && d - was < LEG * 0.9) { path.pop(); col = path.length ? path.at(-1)[1] : k.c; if (c === col) { was = path.length ? path.at(-1)[0] : 0; continue; } path.push([was, c]); } else if (d >= LEG * 0.9) { path.push([d, c]); was = d; } else continue; col = c; }
    const gone = k.path && k.path[0]; if (!len && gone) { out.push({ t, c: k.c, len: 0, flick: inward(k.c, Math.sign(gone[1] - k.c)) }); continue; }   // a quick move to the side is a flick
    out.push(shape({ t, c: k.c, path }, path.length ? Math.max(len, was + LEG) : len));
  }
  return out;
}

// ---- trying it, from here
$('try').onclick = () => { halt(); if (!E.notes.some((n) => n.t >= E.pos - 0.05)) { tell(E.notes.length ? 'There are no tiles after this point.' : 'Add some tiles first.'); return; } keepMap(); trial = E.pos; tryOut(); };
function tryOut() { go('game'); startGame({ hue: hueOf(E.me.s), buffer: E.me.buf, notes: E.notes.filter((n) => n.t >= trial - 0.05), from: trial, level: 'mine', offset: S.offset / 1000, onEnd: (r) => { tried(); tell(`You hit ${r.tally[0] + r.tally[1] + r.tally[2]} of ${r.tally[0] + r.tally[1] + r.tally[2] + r.tally[3]} tiles.`); } }).catch(() => { tried(); tell('The sound could not start. Tap Try it again.'); }); }
function tried() { stopGame(); trial = null; go('edit'); look(); }

// ---- what the screen says
function tell(t) { hushed(); $('tip').textContent = t; $('tip').hidden = false; $('chosen').hidden = true; E.tell = setTimeout(() => { E.tell = 0; look(); }, 2600); }
function look() {
  if (!E.tell || E.sel) { hushed(); $('chosen').hidden = !E.sel; $('tip').hidden = !!E.sel; $('tip').textContent = E.mode === 'rec' ? 'Tap the columns in time with the song. Hold for a long tile, and slide to another column to bend it.' : E.mode ? 'You hear a click on every tile.' : E.notes.length ? 'Tap to add a tile, or tap one to change it: pull its arrow up to make it long, then sideways to bend it.' : 'Tap anywhere to add a tile. The yellow marks are notes in the song.'; }
  if (E.sel) { $('shorter').disabled = !E.sel.len; $('flick').disabled = !!E.sel.len; $('flick').textContent = E.sel.flick ? (E.sel.flick > 0 ? 'Flick →' : '← Flick') : 'Flick'; }
  $('undo').disabled = !E.back.length; $('redo').disabled = !E.fwd.length; $('restart').hidden = !!E.mode || !!E.sel; $('hear').textContent = E.mode === 'play' ? 'Stop' : 'Play'; $('rec').textContent = E.mode === 'rec' ? 'Stop' : 'Tap along'; $('rec').classList.toggle('on', E.mode === 'rec'); ask2();
}
$('seek').oninput = () => { halt(); E.fly = 0; E.pos = +$('seek').value; ask2(); };

// ---- drawing: later is higher, as in the game
let asked2 = 0; function ask2() { if (!asked2) asked2 = requestAnimationFrame(show); }
const edge = () => eH * 0.8, yOf = (t) => edge() - (t - E.pos) * E.v, tOf = (y) => E.pos + (edge() - y) / E.v, tall2 = () => Math.max(12, Math.min(36, closest(E.notes) * E.v - 4));
let last2 = 0;
function show(now) {
  asked2 = 0; if (at() !== 'edit') return; const d = Math.min(0.05, (now - last2) / 1000); last2 = now;
  if (E.mode) { sync(); E.pos = timeAt(performance.now()); if (E.mode === 'play') ticks(); if (E.pos >= E.dur) halt(); }
  else if (P && P.mode === 'len' && P.y < 70 && E.pos < E.dur) { E.pos += 160 / E.v * d; drag(); }   // the end of a long tile at the top edge: the sheet moves on
  else if (Math.abs(E.fly) > 12 && !P) { E.pos = Math.max(0, Math.min(E.dur, E.pos + E.fly * d / E.v)); E.fly *= Math.exp(-d * 3.2); if (E.pos <= 0 || E.pos >= E.dur) E.fly = 0; } else E.fly = P ? E.fly : 0;
  const s = Math.min(2, devicePixelRatio || 1), cw = paper.clientWidth, ch = paper.clientHeight; if (!e2 || cw !== eW || ch !== eH || paper.width !== Math.round(cw * s)) { eW = cw; eH = ch; paper.width = Math.round(cw * s); paper.height = Math.round(ch * s); e2 = paper.getContext('2d'); e2.setTransform(s, 0, 0, s, 0, 0); }
  const g = e2, w = eW / 4, h = hueOf(E.me.s), sky = g.createLinearGradient(0, 0, 0, eH), box = (x, a, ww, hh, r) => { g.beginPath(); g.roundRect(x, a, ww, Math.max(0, hh), Math.min(r, ww / 2, Math.max(0, hh / 2))); g.fill(); };
  sky.addColorStop(0, hsl(h, 52, 9)); sky.addColorStop(1, hsl(h + 24, 58, 19)); g.fillStyle = sky; g.fillRect(0, 0, eW, eH);
  const top = tOf(-40), low = tOf(eH + 40), div = E.div || 1;
  for (let i = spot(low); i + 1 < E.beats.length && E.beats[i] <= top; i++) for (let q = 0; q < div; q++) { const t = E.beats[i] + (E.beats[i + 1] - E.beats[i]) * q / div; if (t < 0 || t > E.dur) continue; g.fillStyle = q ? 'rgba(255,255,255,.13)' : 'rgba(255,255,255,.38)'; g.fillRect(0, yOf(t) - (q ? 0.5 : 1), eW, q ? 1 : 2); }
  g.fillStyle = 'rgba(0,0,0,.45)'; if (yOf(0) + 20 < eH) g.fillRect(0, yOf(0) + 20, eW, eH); if (yOf(E.dur) - 20 > 0) g.fillRect(0, 0, eW, yOf(E.dur) - 20);
  g.fillStyle = 'rgba(255,255,255,.16)'; for (let c = 1; c < 4; c++) g.fillRect(c * w - 0.5, 0, 1, eH);
  g.fillStyle = '#ffcf4a'; for (const n of E.me.maps.extreme) if (n.t > low && n.t < top) { box(0, yOf(n.t) - 2, 7, 4, 2); box(eW - 7, yOf(n.t) - 2, 7, 4, 2); }   // where the game heard a note
  const th = tall2(), tile = (n, sel) => {
    const b = yOf(n.t) + th / 2, a = yOf(n.t + n.len) - th / 2, x = (n.c + 0.12) * w, ww = w * 0.76; if (b < -50 || a > eH) return;
    if (n.path) {
      const to = yOf(n.t + n.len) - Math.max(0, th / 2 - 9), way = () => { g.beginPath(); g.moveTo((n.c + 0.5) * w, yOf(n.t)); n.path.forEach(([d], k) => { const m = half(n, k); for (let i = 0; i <= 12; i++) { const s = n.t + d - m + 2 * m * i / 12; g.lineTo((wayOf(n, s) + 0.5) * w, yOf(s)); } }); g.lineTo((endCol(n) + 0.5) * w, to); };
      g.lineCap = g.lineJoin = 'round'; way(); if (sel) { g.strokeStyle = '#fff'; g.lineWidth = ww * 0.5 + 8; g.stroke(); } const q = h + LANE[endCol(n)]; g.strokeStyle = hsl(q, 62, light(q) - 20); g.lineWidth = ww * 0.5; g.stroke(); g.strokeStyle = hsl(q, 100, 88); g.lineWidth = 3; g.stroke();
      if (sel) { g.fillStyle = '#fff'; box(x - 4, b - th - 4, ww + 8, th + 8, 13); }
    } else if (sel) { g.fillStyle = '#fff'; box(x - 4, a - 4, ww + 8, b - a + 8, 13); } const k = h + LANE[n.c], ex = (endCol(n) + 0.5) * w, l = light(k), mid = b - th / 2, bh = Math.max(4, Math.min(12, th * 0.34));
    if (n.len && !n.path) { g.fillStyle = hsl(k, 60, l - 24); box(x, a, ww, b - a, 10); g.fillStyle = hsl(k, 100, 86); box(x + ww / 2 - 2, a + 8, 4, mid - a - 8, 2); }
    const body = g.createLinearGradient(0, mid - th / 2, 0, mid + th / 2); body.addColorStop(0, hsl(k, 62, l - 26)); body.addColorStop(0.5, hsl(k, 86, l)); body.addColorStop(1, hsl(k, 66, l - 28)); g.fillStyle = body; box(x, mid - th / 2, ww, th, 10); g.fillStyle = '#fff'; box(x + 6, mid - bh / 2, ww - 12, bh, 6);   // the light, as in the game
    if (n.flick) { const q = Math.min(11, th * 0.42), e = n.flick > 0 ? x + ww : x; g.fillStyle = hsl(k, 100, 84); g.beginPath(); g.moveTo(e - 2 * n.flick, mid - q); g.lineTo(e + (q + 3) * n.flick, mid); g.lineTo(e - 2 * n.flick, mid + q); g.fill(); }
    if (sel) { const kx = ex, ky = a - KNOB; g.fillStyle = '#fff'; g.fillRect(kx - 2, ky, 4, KNOB - 4); g.beginPath(); g.arc(kx, ky, 13, 0, 7); g.fill(); g.strokeStyle = '#10202c'; g.lineWidth = 3; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(kx - 5, ky + 2); g.lineTo(kx, ky - 4); g.lineTo(kx + 5, ky + 2); g.stroke(); }
  };
  for (const n of E.notes) if (n !== E.sel && n.t < top && n.t + n.len > low) tile(n); if (E.sel) tile(E.sel, true);
  if (E.mode === 'rec') E.keys.forEach((k, c) => { if (!k) return; g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(c * w, 0, w, eH); tile(shape({ t: k.t, c, path: k.path.map(([at, to]) => [at - k.t, to]) }, Math.max(0, E.pos - k.t))); });
  g.fillStyle = E.mode === 'rec' ? '#ff7a66' : '#fff'; g.fillRect(0, edge() - 1.5, eW, 3);
  if (document.activeElement !== $('seek') || E.mode || E.fly || P) $('seek').value = E.pos; $('where').textContent = `${clock(Math.floor(Math.max(0, E.pos)))} / ${clock(Math.floor(E.dur))}`;
  if (E.mode || Math.abs(E.fly) > 12 || (P && P.mode === 'len')) ask2();
}
addEventListener('resize', () => at() === 'edit' && ask2());

// ---- fingers: tap = add, choose, or remove the chosen one; drag = move along the song, the chosen tile, or its end
const KNOB = 22; let P = null;
const spotAt = (e) => { const r = paper.getBoundingClientRect(); return { x: Math.max(0, Math.min(r.width - 1, e.clientX - r.left)), y: e.clientY - r.top }; }, colAt = (x) => Math.max(0, Math.min(3, Math.floor(x / eW * 4)));
function under(x, y) { const th = tall2(), more = Math.max(0, (30 - th) / 2), c = colAt(x); return E.notes.filter((n) => legs(n).some((l, i, all) => l.c === c && y <= yOf(l.a) + (i ? 0 : th / 2 + more) && y >= yOf(l.z) - (i < all.length - 1 ? 0 : th / 2 + more))).sort((a, b) => Math.abs(yOf(a.t) - y) - Math.abs(yOf(b.t) - y))[0]; }
const pens = new Map();
paper.addEventListener('pointerdown', (e) => {
  e.preventDefault(); if (document.activeElement) document.activeElement.blur(); const { x, y } = spotAt(e);
  if (E.mode === 'rec') { const c = colAt(x); pens.set(e.pointerId, c); press(c, touchAt(e)); return; }
  if (P) return; const n = E.sel, busy = !!E.mode || Math.abs(E.fly) > 60; if (E.mode) halt(); E.fly = 0; try { paper.setPointerCapture(e.pointerId); } catch {}
  const knob = n && Math.hypot(x - (endCol(n) + 0.5) * eW / 4, y - (yOf(n.t + n.len) - tall2() / 2 - KNOB)) < 28;
  P = { id: e.pointerId, x, y, x0: x, y0: y, t0: tOf(y), pos: E.pos, what: knob ? 'len' : n && under(x, y) === n ? 'move' : 'scroll', n, mode: '', busy, at: e.timeStamp, ly: y };
});
function drag() {
  const n = E.sel; if (P.mode === 'scroll') { E.pos = Math.max(0, Math.min(E.dur, P.pos + (P.y - P.y0) / E.v)); ask2(); return; }
  if (P.mode === 'len') {   // the end follows the finger; in another column it bends there, and going back takes the bend away
    const d = snap(P.n.t + P.n.len + tOf(P.y) - P.t0) - n.t, c = colAt(P.x), path = (n.path || []).filter(([q]) => q <= d + 0.001), last = () => (path.length ? path.at(-1)[1] : n.c);
    if (c !== last()) { if (path.length && d - path.at(-1)[0] < LEG * 0.9) { const at = path.pop()[0]; if (c !== last()) path.push([at, c]); } else if (d >= LEG * 0.9) path.push([d, c]); }
    resize(n, path.length ? Math.max(d, path.at(-1)[0] + LEG) : d, false, path); ask2(); return;
  }
  const by = colAt(P.x) - colAt(P.x0), lanes = [P.n.c, ...(P.n.path || []).map((q) => q[1])].map((c) => c + by); if (lanes.some((c) => c < 0 || c > 3)) return;
  const to = { ...n, c: lanes[0], ...(n.path && { path: P.n.path.map((q, i) => [q[0], lanes[i + 1]]) }), ...(n.flick && { flick: inward(lanes[0], P.n.flick) }), t: Math.abs(P.y - P.y0) < 12 ? P.n.t : snap(P.n.t + tOf(P.y) - P.t0) }; if ((to.c !== n.c || to.t !== n.t) && fits(to, n)) swap(n, to);
}
paper.addEventListener('pointermove', (e) => {
  if (E.mode === 'rec' && pens.has(e.pointerId)) { const k = E.keys[pens.get(e.pointerId)], x = spotAt(e).x / eW * 4 - 0.5; if (k) { const was = k.path.length ? k.path.at(-1)[1] : pens.get(e.pointerId); if (Math.abs(x - was) > 0.6) k.path.push([touchAt(e), Math.max(0, Math.min(3, Math.round(x)))]); } return; }
  if (!P || e.pointerId !== P.id) return; const { x, y } = spotAt(e); P.x = x; P.y = y;
  if (!P.mode) { if (Math.hypot(x - P.x0, y - P.y0) < 9) return; P.mode = P.what; if (P.mode !== 'scroll') { P.start = E.notes; } }
  if (P.mode === 'scroll') { const dt = (e.timeStamp - P.at) / 1000; if (dt > 0) E.fly = E.fly * 0.6 + (y - P.ly) / dt * 0.4; } P.at = e.timeStamp; P.ly = y; drag();
});
function lift2(e, gone) {
  if (pens.has(e.pointerId)) { release(pens.get(e.pointerId), touchAt(e)); pens.delete(e.pointerId); return; }
  if (!P || e.pointerId !== P.id) return; const p = P; P = null;
  if (p.mode) { if (p.start && p.start !== E.notes) { E.back.push(p.start); E.fwd = []; look(); } if (p.mode !== 'scroll' || e.timeStamp - p.at > 80 || calm) E.fly = 0; ask2(); return; }
  if (gone || p.busy) return; const n = under(p.x, p.y); if (n && n === E.sel) remove(); else if (n) { E.sel = n; look(); } else add({ t: snap(tOf(p.y)), c: colAt(p.x), len: 0 });
}
paper.addEventListener('pointerup', (e) => lift2(e)); paper.addEventListener('pointercancel', (e) => lift2(e, true)); paper.addEventListener('contextmenu', (e) => e.preventDefault()); paper.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
paper.addEventListener('wheel', (e) => { e.preventDefault(); halt(); E.fly = 0; E.pos = Math.max(0, Math.min(E.dur, E.pos - e.deltaY / E.v)); ask2(); }, { passive: false });
addEventListener('keydown', (e) => {
  if (at() !== 'edit' || $('begin').open || e.target.tagName === 'SELECT') return; const k = e.key.toLowerCase(), c = KEYS.indexOf(k);
  if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); (k === 'y' || e.shiftKey ? $('redo') : $('undo')).click(); }
  else if (E.mode === 'rec' && c >= 0 && !e.repeat) press(c, touchAt(e)); else if (k === 'delete' || k === 'backspace') remove(); else if (k === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('hear').click(); }
});
addEventListener('keyup', (e) => { const c = KEYS.indexOf(e.key.toLowerCase()); if (E.mode === 'rec' && c >= 0) release(c, touchAt(e)); });
