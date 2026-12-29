// Challenging a friend: a link that carries a score, and for a map somebody made also its tiles. No server: everything is in the link,
// after its #, a part that browsers do not send to any site. The sound is not in it; the friend needs the same music file.
'use strict';
const fnv = (list) => { let h = 2166136261; for (const v of list) h = Math.imul(h ^ (v & 255), 16777619); return (h >>> 0).toString(36); };
const print8 = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].slice(0, 6).map((v) => v.toString(16).padStart(2, '0')).join('');   // tells one music file from another
const looks = (notes) => notes.length + '.' + fnv(notes.flatMap((n) => [n.c + 4 * (n.len ? 1 : 0) + 8 * ((n.flick || 0) + 1), ...(n.path || []).map((q) => 100 + q[1])]));   // the same tiles? Without the times: those may differ by a hair between phones

// ---- tiles as bytes: all the times, then the kinds, the lengths and the bends
function pack(notes) {
  const out = [], put = (v) => { v = Math.max(0, Math.round(v)); while (v > 127) { out.push((v & 127) | 128); v >>>= 7; } out.push(v); }; put(notes.length); let was = 0;
  for (const n of notes) { const t = Math.round(n.t * 1000); put(t - was); was = t; } for (const n of notes) put(n.c + 4 * ((n.flick || 0) + 1) + 12 * (n.path || []).length);
  for (const n of notes) put(n.len * 1000); for (const n of notes) { let d0 = 0; for (const [d, c] of n.path || []) { const d1 = Math.round(d * 1000); put((d1 - d0) * 4 + c); d0 = d1; } } return out;
}
function unpack(b) {
  let i = 0; const bad = () => { throw new Error('tiles'); }, get = () => { let v = 0, s = 0; for (;;) { if (i >= b.length || s > 28) bad(); const x = b[i++]; v += (x & 127) * 2 ** s; if (x < 128) return v; s += 7; } }, n = get(); if (!n || n > 6000) bad();
  const notes = []; let t = 0; for (let k = 0; k < n; k++) { t += get(); notes.push({ t: t / 1000 }); } for (const o of notes) { const v = get(); o.c = v % 4; const f = Math.floor(v / 4) % 3 - 1; if (f) o.flick = f; o.bends = Math.floor(v / 12); if (o.bends > 40) bad(); }
  for (const o of notes) { o.len = get() / 1000; if (o.len > 60 || o.t > 900) bad(); } for (const o of notes) { if (o.bends) { let d = 0; o.path = []; for (let k = 0; k < o.bends; k++) { const v = get(); d += Math.floor(v / 4); o.path.push([d / 1000, v % 4]); } if (d / 1000 > o.len || o.flick) bad(); } else if (o.flick && o.len) bad(); delete o.bends; } return notes;
}

// ---- the link
const flow = async (bytes, way, most) => { const r = new Blob([bytes]).stream().pipeThrough(way).getReader(), out = []; let n = 0; for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > most) { r.cancel(); throw new Error('size'); } out.push(value); } return new Uint8Array(await new Blob(out).arrayBuffer()); };
async function linkOf(D) {
  const text = new TextEncoder().encode(JSON.stringify([D.n, D.t, D.g || 0, D.z || 0, D.h, Math.round(D.dur * 100), D.l, D.v, D.k, D.s, D.f ? 1 : 0])), b = new Uint8Array([text.length >> 8, text.length & 255, ...text, ...(D.notes ? pack(D.notes) : [])]);
  let small = null; try { small = await flow(b, new CompressionStream('deflate-raw'), 1e6); } catch {} const zip = small && small.length < b.length, all = zip ? small : b; let s = ''; for (const v of all) s += String.fromCharCode(v);
  return location.origin + location.pathname + '#c=' + (zip ? 1 : 0) + btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const SCALES = ['easy', 'normal', 'hard', 'extreme'], cut = (t, n) => String(t).replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, n);
async function readLink(code) {   // everything in it was written by somebody else, so everything is checked
  let b = Uint8Array.from(atob(code.slice(1).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)); if (code[0] === '1') b = await flow(b, new DecompressionStream('deflate-raw'), 2e5);
  const len = b[0] * 256 + b[1], a = JSON.parse(new TextDecoder().decode(b.slice(2, 2 + len))), num = (v, most) => { if (!Number.isInteger(v) || v < 0 || v > most) throw new Error('number'); return v; };
  const D = { id: fnv(new TextEncoder().encode(code)), n: cut(a[0], 20) || 'Your friend', t: cut(a[1], 90) || 'Song', g: num(a[2], 9999999), z: num(a[3], 1e9), h: cut(a[4], 12), dur: num(a[5], 90000) / 100, l: a[6], v: num(a[7], 1e6), k: cut(a[8], 14), s: num(a[9], 1e8), ...(a.length > 10 && { f: num(a[10], 1) }), at: Date.now() };
  if (D.l === 'map') D.notes = unpack(b.slice(2 + len)); else if (!SCALES.includes(D.l)) throw new Error('level'); return D;
}

// ---- what friends sent; the tiles of their maps are in IndexedDB as 'dare:' + id
S.dares ||= [];
const dareLevel = (D) => (D.l === 'map' ? 'dare' : D.l), dareName = (D) => (D.l === 'map' ? `${D.n}’s map` : LV[D.l] + (dareFlicks(D) ? ' with flicks' : '')), flicking = (l = level) => !!cur.flicks && SCALES.includes(l), keyOf = (l) => cur.s.id + '/' + (l === 'dare' ? 'dare' + (cur.D ? cur.D.id : '') : l) + (flicking(l) ? FL : '');
const dareFlicks = (D) => D.l !== 'map' && !!(D.f ?? D.v < 17), dared = () => (cur && cur.D && level === dareLevel(cur.D) && ((D) => D.l === 'map' || dareFlicks(D) === !!cur.flicks)(cur.D) ? cur.D : null);   // up to version 40 (tiles 16) every map had flicks
async function takeDare(text) {
  let D; try { D = await readLink(text.match(/#c=([\w-]+)/)[1]); } catch (e) { console.warn(e); say('homeMsg', 'This challenge link is damaged. Ask your friend to send it again.'); return; }
  const old = S.dares.find((q) => q.id === D.id);
  if (!old) { if (D.notes) { try { await db('readwrite', (t) => t.put(D.notes, 'dare:' + D.id)); } catch { say('homeMsg', 'There is not enough room on this device for this challenge.'); return; } delete D.notes; } S.dares.unshift(D); for (const q of S.dares.splice(30)) forgetDare(q); save(); }
  daresList(); if (at() !== 'game' && at() !== 'edit') showDare(old || D);   // never in the middle of something: then it waits on the home screen
}
const forgetDare = (D) => { S.dares = S.dares.filter((q) => q !== D); save(); db('readwrite', (t) => t.delete('dare:' + D.id)).catch(() => {}); };
function daresList() {
  $('daresHome').hidden = !S.dares.length; $('dares').replaceChildren(...S.dares.map((D) => row({ id: D.id, title: D.t, artist: `${D.n}, ${dareName(D)}` }, !D.s ? '' : D.mine > D.s ? 'You won' : D.s.toLocaleString('en'), () => showDare(D))));
}
async function songOf(D) {   // the same music file, if it is here
  if (D.h === 'demo') return DEMO; const have = S.songs.find((s) => s.h === D.h); if (have) return have;
  for (const s of S.songs) if (s.file && !s.h && (!s.size || s.size === D.z)) { const b = await db('readonly', (t) => t.get(s.id)).catch(() => null); if (!b || b.size !== D.z) continue; s.h = await print8(await b.arrayBuffer()); save(); if (s.h === D.h) return s; }
}
let shown = null;   // the challenge on the screen
async function showDare(D) {
  shown = D; $('q').value = ''; typed(); if (at() !== 'dare') go('dare'); const like = { title: D.t, id: D.id }; paint(like); $('dareArt').replaceChildren(pic(like)); $('dareFrom').textContent = D.s ? `${D.n} challenges you` : `${D.n} made a map for you`; $('dareSong').textContent = D.t; $('dareSong').dir = $('dareFrom').dir = 'auto';
  $('dareLevel').textContent = D.s ? dareName(D) : ''; $('dareScore').textContent = D.s ? D.s.toLocaleString('en') : ''; $('dareBeat').textContent = !D.s ? '' : D.mine > D.s ? `You won with ${D.mine.toLocaleString('en')}` : D.mine ? `points to beat. Your best: ${D.mine.toLocaleString('en')}` : 'points to beat';
  for (const i of ['darePlay', 'dareGet', 'dareFile', 'dareMsg']) $(i).hidden = true; const s = await songOf(D); if (shown !== D || at() !== 'dare') return;
  if (s) { $('darePlay').hidden = false; $('darePlay').onclick = () => openSong(s, null, D); return; }
  const url = D.g ? `${NG}/audio/listen/${D.g}` : find(D.t); say('dareMsg', D.g ? 'First you need the song. It is free to download on Newgrounds.' : `First you need the same music file. Ask ${D.n} for it, or look for it on Newgrounds.`);
  $('dareGet').textContent = (APP ? '' : '1. ') + (D.g ? 'Download the song' : 'Search on Newgrounds'); $('dareGet').onclick = () => { if (APP) APP.newgrounds(url); else window.open(url, '_blank', 'noopener'); }; $('dareFile').textContent = (APP ? '' : '2. ') + 'Open the downloaded file'; $('dareGet').hidden = false; $('dareFile').hidden = !!APP && !!D.g;
}
$('dareFile').onclick = () => $('file').click();
$('dareGone').onclick = () => { forgetDare(shown); home(); };
// Does the challenge fit the song that was opened? Gives what to tell the player, or null when it is another recording
async function joinDare(D, s, m, dur) {
  const same = D.h === (s.id === 'demo' ? 'demo' : s.h); if (!same && Math.abs(dur - D.dur) > 0.3) return null;
  if (D.l === 'map') { const notes = await db('readonly', (t) => t.get('dare:' + D.id)).catch(() => null); if (!notes || notes.at(-1).t > dur) return null; m.maps.dare = notes; return same ? '' : 'This is not exactly the same file, so the tiles may come a little early or late.'; }
  const mine = m.maps[D.l]; if (looks(mine) === D.k) return ''; if (!same && !(Math.abs(mine.length - parseInt(D.k, 10)) <= 0.03 * mine.length)) return null;
  return D.v !== TILES ? `The game makes some tiles differently than when ${D.n} played.` : `A few tiles are different here than on ${D.n}’s phone.`;
}

// ---- sending
let sending = null;
function dareOf(score) {
  const s = cur.s, map = level === 'mine' || level === 'dare', notes = cur.maps[level];
  return { t: s.title, g: s.g || 0, z: s.size || 0, h: s.id === 'demo' ? 'demo' : s.h || '', dur: cur.buf.duration, l: map ? 'map' : level, v: TILES, k: looks(notes), f: flicking() ? 1 : 0, s: score, notes: map ? notes : null };
}
function askName(D) {
  sending = D; $('whoText').textContent = D.s ? `Your friend gets a link with your ${D.s.toLocaleString('en')} points on ${D.t}, and plays the same tiles.` : `Your friend gets a link with your map of ${D.t}.`; $('whoSong').hidden = D.h === 'demo' || !!D.g; $('whoMsg').hidden = true; $('whoSend').textContent = 'Send'; $('name').value = S.name || ''; $('who').showModal(); if (!S.name) $('name').focus();
}
async function copy(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch {} const a = document.createElement('textarea'); a.value = t; a.readOnly = true; $('who').append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} a.remove(); return ok;
}
$('whoForm').onsubmit = async (e) => {
  e.preventDefault(); const D = sending, n = cut($('name').value, 20); if (!n) { $('name').focus(); return; } S.name = n; save();
  const url = await linkOf({ ...D, n }), text = D.s ? `${n} scored ${D.s.toLocaleString('en')} on “${D.t}” (${D.l === 'map' ? 'own map' : dareName(D)}) in Keyfall. Can you beat it?` : `${n} made a Keyfall map for “${D.t}”. Can you play it?`;
  if (navigator.share) try { await navigator.share({ text, url }); $('who').close(); return; } catch (x) { if (x.name === 'AbortError') return; }
  say('whoMsg', (await copy(text + ' ' + url)) ? 'The link is copied. Paste it in a chat with your friend.' : 'The link could not be copied on this device.');
};
$('whoNo').onclick = () => $('who').close();
$('sendMap').onclick = () => askName(dareOf(S.best[keyOf(level)] || 0));
addEventListener('hashchange', () => { if (/^#c=/.test(location.hash)) { const t = location.hash; history.replaceState(history.state, '', location.pathname); takeDare(t); } });
start(); if (/^#c=/.test(location.hash)) { const t = location.hash; history.replaceState(null, '', location.pathname); takeDare(t); }
