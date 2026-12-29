// Finding songs, keeping them, and moving between the screens. Playing itself is in game.js.
'use strict';
const VERSION = 44, $ = (id) => document.getElementById(id), LV = { easy: 'Easy', normal: 'Normal', hard: 'Hard', extreme: 'Extreme', mine: 'My map' };
const APP = window.KeyfallApp;   // inside the Android app (android/)
const about = (t) => ($('ver').textContent = 'Version ' + VERSION + (t ? ', ' + t : '')); about();

// ---- kept on this device: the list of songs, best scores, timing (localStorage) and music files (IndexedDB)
const DEMO = { id: 'demo', title: 'First Keys', artist: 'Comes with the game' };
let S = { songs: [DEMO], best: {}, offset: 0, speed: 1, level: 'easy', buzz: true };
try { S = { ...S, ...JSON.parse(localStorage.getItem('keyfall') || '{}') }; } catch {}
S.songs = S.songs.filter((s) => s.au || s.file || s.id === 'demo'); delete S.pending;   // version 5: only songs the game can hear
if (!S.v) { for (const k in S.best) if (k.endsWith('/hard')) { S.best[k.slice(0, -4) + 'extreme'] = S.best[k]; delete S.best[k]; } S.v = 1; try { localStorage.setItem('keyfall', JSON.stringify(S)); } catch {} }   // version 13: the old Hard is called Extreme
if (S.v < 2) { if (S.speed !== 1) S.speed = Math.max(0.4, Math.round(S.speed / 1.5 * 10) / 10) || 1; S.v = 2; try { localStorage.setItem('keyfall', JSON.stringify(S)); } catch {} }   // version 20: normal is what 1.5× was; a speed somebody chose stays as fast as it was
if (S.v < 3) {   // version 30: Audius is gone. Its downloaded songs are files on this device and stay; the others had their sound only there. They wait in S.away, so nothing about them is lost
  S.away = S.songs.filter((s) => s.au && !s.kept); S.songs = S.songs.filter((s) => !s.au || s.kept); for (const s of S.songs) if (s.au) { s.file = true; delete s.au; delete s.kept; delete s.page; delete s.art; }
  delete S.style; S.v = 3; try { localStorage.setItem('keyfall', JSON.stringify(S)); } catch {}
}
if (S.v < 4) { if (S.speed !== 1) S.speed = Math.max(0.3, Math.round(S.speed / 1.5 * 10) / 10) || 1; S.v = 4; try { localStorage.setItem('keyfall', JSON.stringify(S)); } catch {} }   // version 44: the same once more
const save = () => { try { localStorage.setItem('keyfall', JSON.stringify(S)); } catch {} };
const db = (mode, f) => new Promise((ok, no) => {
  const o = indexedDB.open('keyfall', 1); o.onupgradeneeded = () => o.result.createObjectStore('files'); o.onerror = () => no(o.error);
  o.onsuccess = () => { const t = o.result.transaction('files', mode), r = f(t.objectStore('files')); t.oncomplete = () => { o.result.close(); ok(r.result); }; t.onerror = t.onabort = () => { o.result.close(); no(t.error); }; };
});

// ---- screens; the phone's back button goes home, or pauses a game
const at = () => document.body.dataset.screen;
function go(s) { if (at() === 'home' && s !== 'home') history.pushState(1, ''); document.body.dataset.screen = s; scrollTo(0, 0); if (s === 'home') songsList(); }
const home = () => { if (history.state === 1) history.back(); else { leave(); go('home'); } };
const tint = (e, h) => { const C = inks(h); for (const k of ['song', 'deep', 'mid']) e.style.setProperty('--' + k, C[k]); }, paint = (s) => tint(document.documentElement, hueOf(s || S.songs[0] || DEMO));   // the home screen has the colour of the last song
const hueOf = (s) => s.hue ?? (s.id === 'demo' ? 200 : [...s.title].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 360, 40));
function leave() { trial = drill = null; paint(); stopGame(); if (ctx) ctx.suspend(); want = null; }
addEventListener('popstate', () => { if (at() === 'edit') { history.pushState(1, ''); closeEditor(); } else if (at() === 'practice') { history.pushState(1, ''); go('song'); } else if (at() === 'game' && drill && (!G.on || !$('paused').hidden)) { history.pushState(1, ''); drilled(); } else if (at() === 'game' && trial !== null && !$('paused').hidden) { history.pushState(1, ''); tried(); } else if (at() === 'game' && G.on && $('paused').hidden) { history.pushState(1, ''); pauseGame(); } else { leave(); document.body.dataset.screen = 'home'; songsList(); fresh(); } });
document.querySelectorAll('.back').forEach((b) => (b.onclick = home));
const say = (id, t) => { $(id).textContent = t || ''; $(id).hidden = !t; };

function pic(s) {   // a song's cover: a small piece of a map, its own for each song
  const p = document.createElement('span'), NS = 'http://www.w3.org/2000/svg', g = document.createElementNS(NS, 'svg'); p.className = 'pic'; tint(p, hueOf(s)); g.setAttribute('viewBox', '0 0 100 100'); g.setAttribute('aria-hidden', 'true');
  let q = [...s.title].reduce((h, c) => Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0, 2166136261); const any = (n) => { q = Math.imul(q ^ (q >>> 15), 2246822519) >>> 0; q = (q ^ (q >>> 13)) >>> 0; return q % n; }, white = any(4);
  for (let c = 0; c < 4; c++) for (let y = -any(24), k = 0, one = 1 + any(2); y < 100; k++) { const h = [16, 16, 30, 48][any(4)], r = document.createElementNS(NS, 'rect'); for (const [a, v] of [['x', 9 + c * 21.5], ['y', y], ['width', 17.5], ['height', h], ['rx', 3]]) r.setAttribute(a, v); if (k === one) r.setAttribute('class', c === white ? 'b' : 'a'); g.append(r); y += h + 5 + any(3) * 9; }
  p.append(g); return p;
}
function row(s, side, tap) {
  const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('span'), n = document.createElement('b'), a = document.createElement('span'), e = document.createElement('em');
  t.className = 't'; n.textContent = s.title; n.dir = a.dir = 'auto'; a.textContent = s.artist; e.textContent = side; t.append(n, a); b.append(pic(s), t, e); b.onclick = tap; li.append(b); return li;
}
const FL = '+flicks', bestOf = (s) => ['mine', 'extreme', 'hard', 'normal', 'easy'].map((l) => [l, Math.max(S.best[s.id + '/' + l] || 0, S.best[s.id + '/' + l + FL] || 0)]).find((x) => x[1]);
function songsList() { if (typeof daresList === 'function') daresList(); $('songs').replaceChildren(...S.songs.map((s) => { const b = bestOf(s); return row(s, b ? `${LV[b[0]]} ${b[1].toLocaleString('en')}` : '', () => openSong(s)); })); }

// ---- finding a song: on Newgrounds. Its site opens, and the downloaded file comes back here
async function json(u) { const c = new AbortController(), t = setTimeout(() => c.abort(), 12000); try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw Object.assign(new Error('answer ' + r.status), { status: r.status }); return await r.json(); } finally { clearTimeout(t); } }
let asked = 0;
const typed = () => { asked++; $('clear').hidden = !$('q').value.trim(); $('ng').hidden = true; say('homeMsg'); };   // other words: what was said about the old ones goes
$('q').oninput = typed;
$('clear').onclick = () => { $('q').value = ''; typed(); $('q').focus(); };
// Newgrounds lets people download, but not other sites
const NG = 'https://www.newgrounds.com', ngId = (t) => /^#?\d{5,7}$/.test(t);   // a song's number, as in Geometry Dash
function newgrounds(url, go) { say('homeMsg'); $('ngGo').href = url; $('ng').hidden = false; if (go) { if (APP) APP.newgrounds(url); else window.open(url, '_blank', 'noopener'); } }
$('ngGo').onclick = (e) => { if (APP) { e.preventDefault(); APP.newgrounds($('ngGo').href); } };
const isLink = (t) => /https?:|spotify:/i.test(t);
const find = (text) => `${NG}/search/conduct/audio?terms=${encodeURIComponent(text)}`;
$('find').onsubmit = (e) => { e.preventDefault(); $('q').blur(); const t = $('q').value.trim(); if (!t) $('q').focus(); else if (isLink(t)) link(t); else newgrounds(ngId(t) ? `${NG}/audio/listen/${t.replace('#', '')}` : find(t), true); };

// ---- links: Newgrounds opens by itself, Spotify only says the song's name
async function link(text) {
  if (/#c=[\w-]+/.test(text)) { $('q').value = ''; typed(); takeDare(text); return; }   // a friend's challenge (dare.js)
  const me = ++asked, sp = text.match(/(https?:\/\/\S*(?:spotify\.(?:com|link)|spoti\.fi)\/\S+|spotify:\w+:\w+)/i);
  const ng = text.match(/https?:\/\/(?:[\w-]+\.)?newgrounds\.com\/\S*/i); if (ng) { newgrounds(ng[0], true); return; }
  if (!sp) { say('homeMsg', /youtu\.?be/i.test(text) ? 'YouTube links are not used any more. Type the song name instead.' : 'Only Newgrounds and Spotify links and challenges from friends work here. You can also type the song name.'); return; }
  const kind = (sp[0].match(/(track|album|playlist|artist|episode|show)[/:]/) || [])[1]; if (kind && kind !== 'track') { say('homeMsg', `That link is a Spotify ${kind}. Open one song in Spotify, then Share, Copy link.`); return; }
  say('homeMsg', 'Asking Spotify which song this is…');
  try { const r = await json('https://open.spotify.com/oembed?url=' + encodeURIComponent(sp[0])); if (me !== asked) return; $('q').value = r.title.replace(/\s*[([](feat|ft|with)\b.*?[)\]]/gi, '').replace(/ - .*(remaster|version|edit|mix|live|mono|stereo).*$/i, ''); typed(); newgrounds(find($('q').value), !!APP); }   // a browser opens a new page only right after a tap: there the button does it
  catch (e) { if (me === asked) say('homeMsg', navigator.onLine ? 'Spotify did not recognise this link, or the internet is not working. Copy the link again, or type the song name.' : 'You are offline. Your songs still work.'); }
}

// ---- music files
$('pick').onclick = $('ngFile').onclick = () => $('file').click();
$('file').onchange = () => { const f = $('file').files[0]; $('file').value = ''; if (f) addFile(f, at() === 'dare' ? shown : null); };
const fileTitle = (n) => { n = n.replace(/\.\w+$/, ''); return (/^\d{3,}_/.test(n) ? n.replace(/^\d+_/, '').replace(/-{2,}/g, ' – ').replace(/-/g, ' ') : n).replace(/_/g, ' ').trim() || 'Song'; };   // Newgrounds names: 899197_Aqua-Regia.mp3
async function known(f) {   // the same song again, also when its file came under another name, like "Song (1).mp3"
  const like = [...S.songs, ...[...making.values()].map((M) => M.s)].filter((s) => s.file && s.size === f.size), name = like.find((s) => s.title === fileTitle(f.name)); if (name || !like.length) return name;
  const a = new Uint8Array(await f.arrayBuffer());
  for (const s of like) { const b = (making.get(s.id) || {}).file || (await db('readonly', (t) => t.get(s.id)).catch(() => null)); if (!b) continue; const c = new Uint8Array(await b.arrayBuffer()); if (c.length === a.length && c.every((v, i) => v === a[i])) return s; }
}
const newFile = (f) => ({ id: 'f' + Date.now(), title: fileTitle(f.name), artist: 'From this device', file: true, size: f.size });
async function addFile(f, D) { openSong((await known(f).catch(() => null)) || newFile(f), f, D); }
async function takeShared() {   // a file from the phone's Share menu, left by sw.js
  try { const c = await caches.open('share-in'), r = await c.match('song'); if (!r) throw 0; const f = new File([await r.blob()], decodeURIComponent(r.headers.get('x-name'))); await c.delete('song'); addFile(f); }
  catch { say('homeMsg', 'The shared song did not arrive. Try again, or use Open a music file.'); }
}
if (/Android/.test(navigator.userAgent) && !APP) $('ngShare').hidden = $('app').hidden = false;
if (APP) $('ngFile').hidden = true;
// what the Android app tells the page: a song is coming from Newgrounds or from the Share menu, or a link was shared
const fromPhone = {
  name: '', off: new Set(),   // off = cancelled ones: the app cannot stop them, so they are thrown away when they arrive
  loading(name, p) { if (p === 0) this.off.delete(name); if (this.off.has(name)) return; $('ng').hidden = true; this.name = name; phoneLoad = `Downloading ${fileTitle(name)}… ${p}%`; loadLook(); },
  cancel() { this.off.add(this.name); phoneLoad = ''; loadLook(); },
  failed(name, why) { if (this.off.delete(name)) return; phoneLoad = ''; loadLook(); say('homeMsg', `“${fileTitle(name)}” did not arrive. ${why}`); },
  text(t) { if (at() !== 'home') return; $('q').value = (t.match(/https?:\/\/\S+/) || [t])[0]; $('find').requestSubmit(); },
  async song(name, file) {
    if (this.off.delete(name)) { APP.done(file); return; }
    let f; try { const r = await fetch('from-phone/' + file); if (!r.ok) throw 0; f = new File([await r.blob()], name); } catch { this.failed(name, 'Try again.'); return; }
    if (this.off.delete(name)) { APP.done(file); return; }
    APP.done(file); phoneLoad = ''; loadLook(); if (at() !== 'game' && at() !== 'edit') { addFile(f); return; }
    const s = newFile(f);   // never in the middle of a game or of editing: it waits in Your songs
    if (!(await known(f).catch(() => null))) try { await db('readwrite', (t) => t.put(f, s.id)); S.songs.unshift(s); save(); } catch { say('homeMsg', 'There is not enough room on this device for the song.'); }
  },
};

// ---- the song page: get the sound, make the maps
const TILES = 18;   // a change in analyze.js or demo.js that gives other tiles = a new number, so saved ones are made again
let cur = null, want = null, level = S.level;
// Making the tiles goes on when you leave the song, and is kept, so it happens once for each song. Opening it again meanwhile waits for the same work.
const making = new Map();
function make(s, buf, file) {
  const old = making.get(s.id); if (old) return old.done;
  if (making.size > 1) making.values().next().value.stop();   // two at a time is enough for a phone
  let w, fail; const M = { s, file, stop() { if (w) w.terminate(); fail(new Error('stopped')); making.delete(s.id); } }, stopped = new Promise((_, no) => (fail = no)); stopped.catch(() => {}); making.set(s.id, M);
  const work = async () => {
    const x = await mono(buf, 22050); if (making.get(s.id) !== M) throw new Error('stopped');
    const m = await new Promise((ok, no) => { w = new Worker('analyze.js'); w.onmessage = (e) => (e.data.error ? no(new Error(e.data.error)) : ok(e.data)); w.onerror = () => no(new Error('worker')); w.postMessage(x, [x.buffer]); }).finally(() => w.terminate());
    if (making.get(s.id) !== M) throw new Error('stopped');
    if (m.maps.hard.length >= 8) try { await db('readwrite', (t) => t.put({ v: TILES, dur: buf.duration, maps: m.maps, flicks: m.flicks, beats: m.beats }, 'tiles:' + s.id)); lasting(); } catch (e) { console.warn(e); m.lost = true; }
    return m;
  };
  return (M.done = Promise.race([work(), stopped]).finally(() => { if (making.get(s.id) === M) making.delete(s.id); offer(); }));
}
const lasting = () => { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); };   // asks the browser not to clear what is kept
async function mono(buf, rate) {   // one channel at the rate analyze.js wants
  const o = new OfflineAudioContext(1, Math.ceil(buf.duration * rate), rate), s = o.createBufferSource(); s.buffer = buf; s.connect(o.destination); s.start(); return (await o.startRendering()).getChannelData(0).slice();
}
let phoneLoad = '';   // what the Android app is getting from Newgrounds
async function bytesOf(s, file) { const b = file || (await db('readonly', (t) => t.get(s.id))); if (!b) throw new Error('gone'); return b; }
$('loading').lastElementChild.onclick = () => fromPhone.cancel();
function loadLook() { offer(); $('loading').hidden = !phoneLoad; $('loading').firstElementChild.textContent = phoneLoad; }
function head(s) {
  $('title').textContent = s.title; $('artist').textContent = s.artist; $('title').dir = $('artist').dir = 'auto'; $('art').replaceChildren(pic(s)); paint(s);
  $('forget').hidden = s.id === 'demo' || !S.songs.some((q) => q.id === s.id); $('play').disabled = $('toEdit').disabled = true; $('toEdit').textContent = 'Make my own map'; levels(); timing();
}
async function openSong(s, file, D) {   // D = a friend's challenge to play on it
  const me = (want = Symbol()); cur = { s }; $('q').value = ''; typed(); go('song'); head(s);
  try {
    let buf; const c = sound();
    say('songMsg', s.id === 'demo' ? 'Getting the tune ready…' : 'Opening the file…');
    if (s.id === 'demo') { await new Promise((z) => setTimeout(z, 30)); const d = demoTune(); buf = c.createBuffer(1, d.x.length, d.rate); buf.copyToChannel(d.x, 0); }
    else {
      const f = await bytesOf(s, file), b = await f.arrayBuffer(); if (want !== me && !file) return;   // a new file is kept also when you leave
      if (!s.h) { s.h = await print8(b).catch(() => undefined); s.size = f.size; s.g = +(/^(\d{5,7})_/.exec(f.name || '') || [])[1] || 0; }
      if (file && !D) D = S.dares.find((q) => q.h === s.h && !(q.mine > q.s));   // it came because of a challenge
      try { buf = await c.decodeAudioData(b); } catch { throw new Error('format'); }
      if (buf.duration > 15 * 60) throw new Error('long');
    }
    if (want !== me && !file) return; let m = await db('readonly', (t) => t.get('tiles:' + s.id)).catch(() => null); if (want !== me && !file) return;
    if (!m || m.v !== TILES || Math.abs(m.dur - buf.duration) > 0.1) {   // made once, then kept
      if (want === me) say('songMsg', 'Making the tiles, only the first time…'); m = await make(s, buf, file);
    }
    if (m.maps.hard.length < 8) throw new Error('quiet');
    const own = await db('readonly', (t) => t.get('mine:' + s.id)).catch(() => null);
    const on = D && D.l !== 'map' ? dareFlicks(D) : !!(S.flicky || {})[s.id], M = { maps: { ...(on ? m.flicks : m.maps), ...(own && { mine: own.notes }) } }, note = D ? await joinDare(D, s, M, buf.duration) : '';
    if (want === me) { cur = { s, buf, maps: M.maps, both: [m.maps, m.flicks], flicks: on, beats: m.beats, D: note === null ? null : D }; level = cur.D ? dareLevel(D) : own && s.mine ? 'mine' : S.level; say('songMsg', note === null ? `This is not the recording that ${D.n} played, so the challenge cannot start on it.` : note ? note : m.lost ? 'The tiles could not be kept on this device, so they will be made again next time.' : ''); levels(); $('play').disabled = $('toEdit').disabled = $('toDrill').disabled = false; }
    if (file) { try { await db('readwrite', (t) => t.put(file, s.id)); lasting(); } catch { if (want === me) say('songMsg', 'You can play it now, but there was no room to keep the file for next time.'); return; } }
    if (want !== me && !file) return; S.songs = [s, ...S.songs.filter((q) => q.id !== s.id)]; save(); if (want === me) $('forget').hidden = s.id === 'demo'; else if (at() === 'home') songsList();
  } catch (e) {
    if (want !== me) return; console.warn(e);
    say('songMsg', { format: 'This file cannot be played here. Try an MP3 or M4A file.', long: 'This file is over 15 minutes long. Pick a shorter one.', quiet: 'No clear notes were heard in this one. Try another song.', gone: 'The file is no longer on this device. Open it again.' }[e.message] || 'This song did not open. Try again.');
  }
}
function levels() {
  const own = !!(cur && cur.maps && cur.maps.mine), D = cur && cur.D, theirs = !!(cur && cur.maps && cur.maps.dare); if ((level === 'mine' && !own) || (level === 'dare' && !theirs)) level = S.level; $('toEdit').textContent = own ? 'Edit my map' : 'Make my own map'; document.querySelector('[data-l=mine]').hidden = !own; { const b = document.querySelector('[data-l=dare]'); b.hidden = !theirs; if (theirs) b.firstChild.textContent = LV.dare = dareName(D); }
  { const c = $('flicky').firstElementChild; c.checked = cur && cur.both ? cur.flicks : !!(cur && (S.flicky || {})[cur.s.id]); c.disabled = !(cur && cur.both); $('flicky').hidden = !SCALES.includes(level); }   // a map somebody made is played as it was made
  $('sendMap').hidden = !(own && level === 'mine'); { const on = !!dared(); $('beat').hidden = !(on && D.s); if (on && D.s) $('beat').textContent = `Beat ${D.n}: ${D.s.toLocaleString('en')} points`; }
  document.querySelectorAll('#levels button').forEach((b) => { const l = b.dataset.l, best = cur && S.best[keyOf(l)]; b.setAttribute('aria-checked', l === level); b.querySelectorAll('.mark').forEach((e) => e.remove()); b.lastChild.textContent = best ? 'Best ' + best.toLocaleString('en') : cur && cur.maps && cur.maps[l] ? cur.maps[l].length + ' tiles' : ''; if (cur && S.won && S.won[keyOf(l)]) b.append(markOf(keyOf(l))); b.onclick = () => { level = l; if (SCALES.includes(l)) S.level = l; if (cur && l !== 'dare') cur.s.mine = l === 'mine'; save(); levels(); }; });
}
// Flick notes: off, unless the player turns them on for this song. The scores with them are kept apart, as a flick gives extra points
$('flicky').firstElementChild.onchange = (e) => { if (!cur || !cur.both) return; const on = (cur.flicks = e.target.checked); Object.assign(cur.maps, cur.both[+on]); S.flicky = { ...S.flicky, [cur.s.id]: on }; if (!on) delete S.flicky[cur.s.id]; save(); levels(); };
const timing = () => document.querySelectorAll('.off').forEach((e) => (e.textContent = !S.offset ? 'normal' : `${Math.abs(S.offset)} ms ${S.offset < 0 ? 'earlier' : 'later'}`));
const nudge = (d) => { S.offset = Math.max(-500, Math.min(500, S.offset + d)); save(); timing(); if (G.on) G.offset = S.offset / 1000; };   // also in the middle of a paused game
// how fast the tiles fall: the player's choice, for all songs; the notes stay on the beat
const pace = (d = 0) => { S.speed = Math.max(0.3, Math.min(2, Math.round((S.speed + d) * 10) / 10)) || 1; G.fast = S.speed; document.querySelectorAll('.fast').forEach((e) => (e.textContent = S.speed === 1 ? 'normal' : S.speed + '×')); if (d) save(); };
pace(); document.querySelectorAll('.slower').forEach((b) => (b.onclick = () => pace(-0.1))); document.querySelectorAll('.faster').forEach((b) => (b.onclick = () => pace(0.1)));
document.querySelectorAll('.less').forEach((b) => (b.onclick = () => nudge(-20))); document.querySelectorAll('.more').forEach((b) => (b.onclick = () => nudge(20)));
G.knows = { slide: !!S.slides, flick: !!S.flicks }; G.learnt = (k) => { S[k + 's'] = true; save(); };   // the first slide and the first flick are explained
const shake = () => { G.buzz = S.buzz; $('shake').querySelector('b').textContent = S.buzz ? 'on' : 'off'; $('shake').querySelector('button').textContent = S.buzz ? 'Turn off' : 'Turn on'; };
$('shake').querySelector('button').onclick = () => { S.buzz = !S.buzz; save(); shake(); buzz(30); }; $('shake').hidden = !navigator.vibrate; shake();
$('forget').onclick = async () => { const s = cur.s, b = $('forget'); if (b.textContent === 'Remove') { b.textContent = cur.maps && cur.maps.mine ? 'Tap again to remove it and your map' : 'Tap again to remove'; setTimeout(() => (b.textContent = 'Remove'), 2500); return; } b.textContent = 'Remove'; S.songs = S.songs.filter((q) => q.id !== s.id); if (S.flicky) delete S.flicky[s.id]; for (const l in LV) for (const k of [s.id + '/' + l, s.id + '/' + l + FL]) for (const q of [S.best, S.slips, S.won]) if (q) delete q[k]; save(); if (making.has(s.id)) making.get(s.id).stop(); await db('readwrite', (t) => { t.delete('tiles:' + s.id); t.delete('mine:' + s.id); return t.delete(s.id); }).catch(() => {}); home(); };

// ---- play and the result
function play() { if (!cur || !cur.maps) return; go('game'); startGame({ hue: hueOf(cur.s), buffer: cur.buf, notes: cur.maps[level], level: level === 'dare' ? 'mine' : level, offset: S.offset / 1000, onEnd: result }).catch(() => { stopGame(); go('song'); say('songMsg', 'The sound could not start. Tap Play again.'); }); }
$('play').onclick = $('again').onclick = play; $('again1').onclick = () => (drill ? startRound() : trial === null ? play() : tryOut()); $('pause').onclick = pauseGame; $('resume').onclick = resumeGame; $('quit').onclick = () => (drill ? drilled() : trial === null ? home() : tried()); $('done').onclick = home;
function countUp(to) {   // the score runs up to its number, then lands
  const e = $('endScore'), me = (e.me = Symbol()), t0 = performance.now(), show = (n) => (e.textContent = n.toLocaleString('en')); e.classList.remove('done'); if (calm) { show(to); return; }
  const step = () => { if (e.me !== me) return; const p = Math.min(1, (performance.now() - t0) / 1000); show(Math.round(to * (1 - (1 - p) ** 3))); if (p < 1) requestAnimationFrame(step); else { e.classList.add('done'); buzz(20); } }; step();
}
function result(r) {
  const k = keyOf(level), old = S.best[k] || 0, all = r.tally[3] === 0, n = STARS.filter((x) => r.share >= x).length;
  if (r.score > old) { S.best[k] = r.score; save(); } const medal = wonNow(k, n, r.tally), gold = all && r.tally[0] > 0 && !r.tally[1] && !r.tally[2];
  $('endSong').textContent = `${cur.s.title}, ${LV[level]}${flicking() ? ' with flicks' : ''}`; countUp(r.score);
  $('stars').replaceChildren(...[0, 1, 2].map((i) => { const e = document.createElement('i'); if (i < n) e.className = 'on'; return e; })); $('stars').setAttribute('aria-label', n + ' of 3 stars');
  $('best').className = gold ? 'gold' : all ? 'full' : ''; $('best').textContent = gold ? `Every tile Perfect!${medal ? ' New medal' : ''}` : all ? `Every tile hit!${medal ? ' New medal' : ''}` : r.score > old ? (old ? 'New best score' : '') : 'Best ' + old.toLocaleString('en');
  const D = dared(); $('versus').hidden = !(D && D.s); if (D) { if (D.s) $('versus').textContent = r.score > D.s ? `You beat ${D.n} by ${(r.score - D.s).toLocaleString('en')} points!` : r.score === D.s ? `The same score as ${D.n}!` : `${D.n} is ${(D.s - r.score).toLocaleString('en')} points ahead`; D.mine = Math.max(D.mine || 0, r.score); save(); }
  $('challenge').textContent = D && D.s ? 'Send your score back' : 'Challenge a friend'; { const c = dareOf(r.score); $('challenge').hidden = !r.score; $('challenge').onclick = () => askName(c); }
  $('tally').replaceChildren(...['Perfect', 'Great', 'Good', 'Missed'].map((t, i) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = t; b.textContent = r.tally[i]; d.append(a, b); return d; }));
  const e = [...r.errs].sort((a, b) => a - b), mid = e.length ? Math.round(e[e.length >> 1] * 1000) : 0, show = e.length >= 15 && Math.abs(mid) >= 20;   // always early or late = the sound's delay, not the player
  $('late').hidden = !show; if (show) { $('late').firstElementChild.textContent = `Your taps were usually ${Math.abs(mid)} ms ${mid > 0 ? 'late' : 'early'}.`; $('late').lastElementChild.onclick = () => { nudge(mid); $('late').hidden = true; }; }
  { const i = hardest(r.missed); $('drillHard').hidden = i < 0; $('drillHard').onclick = () => practise(i, 0); }
  go('end'); if (ctx) ctx.suspend(); fresh();
}

// ---- installing, new versions, and links shared from Spotify
let ask = null; const inApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone, ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; if ($('app').hidden) $('install').hidden = false; }); addEventListener('appinstalled', () => ($('install').hidden = true));
if (ios && !inApp) $('install').hidden = false;
$('install').onclick = () => { if (ask) { ask.prompt(); ask = null; $('install').hidden = true; return; } $('how').querySelector('ol').replaceChildren(...['Open this page in Safari.', 'Tap the Share button.', 'Choose Add to Home Screen, then Add.'].map((t) => { const l = document.createElement('li'); l.textContent = t; return l; })); $('how').showModal(); };
$('about').onclick = () => $('info').showModal(); $('info').querySelector('button').onclick = () => $('info').close();
$('how').querySelector('button').onclick = () => $('how').close();
// a new version switches by itself on a quiet home screen; when you are in the middle of something, a button offers it. Never during a download or while tiles are made
let newer = false; const coming = () => !!phoneLoad || !!making.size, offer = () => { $('update').hidden = !newer || coming(); };
const fresh = () => { offer(); if (newer && at() === 'home' && !coming() && !$('q').value && $('ng').hidden) location.reload(); };
$('update').onclick = () => location.reload();
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller; let reg = null, again = 0, tries = 0;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { about(); bar(); newer = true; fresh(); } });
  const later = () => { clearTimeout(again); again = setTimeout(look, Math.min(600, 20 * 2 ** tries++) * 1000); };   // 20 seconds, 40, 80... up to 10 minutes
  const bar = (t, part) => { $('coming').hidden = !t; if (t) $('coming').firstElementChild.textContent = t; if (part !== undefined) $('coming').lastElementChild.value = part; };
  navigator.serviceWorker.addEventListener('message', (e) => { if (had && !newer && reg && reg.installing && e.data && e.data.update >= 0) bar(`Getting the new version… ${Math.round(e.data.update * 100)}%`, e.data.update); });
  const watch = (w) => { if (!w || !had) return; about('getting an update…'); bar('Getting the new version…', 0); w.addEventListener('statechange', () => { if (w.state === 'redundant' && !newer) { about('the update did not arrive, trying again soon'); bar('The internet is weak. The update goes on by itself soon.'); later(); } else if (w.state === 'activated') { tries = 0; about(); bar(); } }); };
  const look = async (asked) => { if (!reg || document.hidden) return; if (reg.installing) return; if (asked) about('looking for an update…'); try { await reg.update(); if (!reg.installing && asked && !newer) about('this is the newest'); } catch { if (reg.installing) return; if (asked) about('no answer from the internet'); later(); } };
  navigator.serviceWorker.register('sw.js').then((r) => { reg = r; watch(r.installing); r.addEventListener('updatefound', () => watch(r.installing)); }).catch(() => {});
  document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); }); addEventListener('online', () => look()); $('ver').onclick = () => look(true);   // also when you come back to an app that stayed open
}
function start() {   // called by dare.js, when every part is there
  paint(); songsList(); const p = new URLSearchParams(location.search), t = ['url', 'text', 'title'].map((k) => p.get(k) || '').find((v) => v); history.replaceState(null, '', location.pathname + location.hash); if (p.has('shared')) takeShared(); else if (t) { $('q').value = (t.match(/https?:\/\/\S+/) || [t])[0]; $('find').requestSubmit(); }
  if (APP) APP.ready();
}
