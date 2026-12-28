// Finding songs, keeping them, and moving between the screens. Playing itself is in game.js.
'use strict';
const VERSION = 28, $ = (id) => document.getElementById(id), LV = { easy: 'Easy', normal: 'Normal', hard: 'Hard', extreme: 'Extreme', mine: 'My map' };
const APP = window.KeyfallApp;   // inside the Android app (android/)
const about = (t) => ($('ver').textContent = 'Version ' + VERSION + (t ? ', ' + t : '')); about();

// ---- kept on this device: the list of songs, best scores, timing (localStorage) and music files (IndexedDB)
const DEMO = { id: 'demo', title: 'First Keys', artist: 'Comes with the game' };
let S = { songs: [DEMO], best: {}, offset: 0, speed: 1, level: 'easy', buzz: true };
try { S = { ...S, ...JSON.parse(localStorage.getItem('keyfall') || '{}') }; } catch {}
S.songs = S.songs.filter((s) => s.au || s.file || s.id === 'demo'); delete S.pending;   // version 5: only songs the game can hear
if (!S.v) { for (const k in S.best) if (k.endsWith('/hard')) { S.best[k.slice(0, -4) + 'extreme'] = S.best[k]; delete S.best[k]; } S.v = 1; try { localStorage.setItem('keyfall', JSON.stringify(S)); } catch {} }   // version 13: the old Hard is called Extreme
if (S.v < 2) { if (S.speed !== 1) S.speed = Math.max(0.4, Math.round(S.speed / 1.5 * 10) / 10) || 1; S.v = 2; try { localStorage.setItem('keyfall', JSON.stringify(S)); } catch {} }   // version 20: normal is what 1.5× was; a speed somebody chose stays as fast as it was
const save = () => { try { localStorage.setItem('keyfall', JSON.stringify(S)); } catch {} };
const db = (mode, f) => new Promise((ok, no) => {
  const o = indexedDB.open('keyfall', 1); o.onupgradeneeded = () => o.result.createObjectStore('files'); o.onerror = () => no(o.error);
  o.onsuccess = () => { const t = o.result.transaction('files', mode), r = f(t.objectStore('files')); t.oncomplete = () => { o.result.close(); ok(r.result); }; t.onerror = t.onabort = () => { o.result.close(); no(t.error); }; };
});

// ---- screens; the phone's back button goes home, or pauses a game
const at = () => document.body.dataset.screen;
function go(s) { if (at() === 'home' && s !== 'home') history.pushState(1, ''); document.body.dataset.screen = s; scrollTo(0, 0); if (s === 'home') songsList(); }
const home = () => { if (history.state === 1) history.back(); else { leave(); go('home'); } };
const tint = (e, h) => { e.style.setProperty('--h', h); e.style.setProperty('--r', dusk(h)); }, paint = (s) => tint(document.documentElement, hueOf(s || S.songs[0] || DEMO));   // the home screen has the colour of the last song
const hueOf = (s) => s.hue ?? (s.id === 'demo' ? 200 : [...s.title].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 360, 40));
function leave() { trial = null; paint(); stopGame(); if (ctx) ctx.suspend(); want = null; drop(); }
addEventListener('popstate', () => { if (at() === 'edit') { history.pushState(1, ''); closeEditor(); } else if (at() === 'game' && trial !== null && !$('paused').hidden) { history.pushState(1, ''); tried(); } else if (at() === 'game' && G.on && $('paused').hidden) { history.pushState(1, ''); pauseGame(); } else { leave(); document.body.dataset.screen = 'home'; songsList(); fresh(); } });
document.querySelectorAll('.back').forEach((b) => (b.onclick = home));
const say = (id, t) => { $(id).textContent = t || ''; $(id).hidden = !t; };

function pic(s) { const p = document.createElement(s.art ? 'img' : 'span'); p.className = 'pic'; if (s.art) { p.src = s.art; p.alt = ''; p.loading = 'lazy'; p.onerror = () => p.replaceWith(pic({ ...s, art: '', hue: hueOf(s) })); } tint(p, hueOf(s)); return p; }
function row(s, side, tap) {
  const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('span'), n = document.createElement('b'), a = document.createElement('span'), e = document.createElement('em');
  t.className = 't'; n.textContent = s.title; n.dir = a.dir = 'auto'; a.textContent = s.artist + (s.kept ? ' · Downloaded' : ''); e.textContent = side; t.append(n, a); b.append(pic(s), t, e); b.onclick = tap; li.append(b);
  if (s.au && side.includes(':')) { const d = document.createElement('button'); d.className = 'dl'; d.dataset.id = s.id; d.dataset.name = s.title; d.onclick = () => getOrCancel(s); li.append(d); } return li;
}
const bestOf = (s) => ['mine', 'extreme', 'hard', 'normal', 'easy'].map((l) => [l, S.best[s.id + '/' + l]]).find((x) => x[1]);
function songsList() { $('songs').replaceChildren(...S.songs.map((s) => { const b = bestOf(s); return row(s, b ? `${LV[b[0]]} ${b[1].toLocaleString('en')}` : '', () => openSong(s)); })); }

// ---- finding a song. Audius (a free music site) gives whole songs as sound, so every tile sits on a note that was heard.
const AUDIUS = 'https://api.audius.co/v1', SHORT = 60, LONG = 8 * 60;   // seconds: no snippets, no hour-long mixes
async function json(u) { const c = new AbortController(), t = setTimeout(() => c.abort(), 12000); try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw Object.assign(new Error('answer ' + r.status), { status: r.status }); return await r.json(); } finally { clearTimeout(t); } }
const audius = async (path, o = {}) => (await json(`${AUDIUS}/${path}?${new URLSearchParams({ ...o, app_name: 'Keyfall' })}`)).data;
const norm = (t) => t.toLowerCase().normalize('NFKD').replace(/[\p{M}'’`"“”״׳]/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const playable = (r) => r && r.is_streamable && !r.is_delete && !r.is_unlisted && !r.is_stream_gated && (!r.access || r.access.stream) && r.duration >= SHORT && r.duration <= LONG;
const song = (r) => ({ id: 'u' + r.id, au: r.id, title: r.title.trim(), artist: r.user.name.trim(), art: (r.artwork && (r.artwork['480x480'] || r.artwork['150x150'])) || '', page: r.permalink ? 'https://audius.co' + r.permalink : '', len: r.duration });
async function search(text) {   // a singer's own songs first, then everything that fits the words
  const q = norm(text), [tracks, own] = await Promise.all([audius('tracks/search', { query: text, limit: 40 }),
    audius('users/search', { query: text, limit: 8 }).then((us) => { const u = us.filter((u) => norm(u.name) === q && u.track_count).sort((a, b) => b.is_verified - a.is_verified || b.follower_count - a.follower_count)[0]; return u ? audius(`users/${u.id}/tracks`, { sort: 'plays', limit: 20 }) : []; }).catch(() => [])]), seen = new Set();
  return [...own, ...tracks].filter((r) => playable(r) && !seen.has(r.id) && seen.add(r.id)).map(song);
}
const clock = (sec) => Math.floor(sec / 60) + ':' + String(Math.round(sec) % 60).padStart(2, '0');
const tiny = (src) => new Promise((ok) => { const i = new Image(); i.crossOrigin = 'anonymous'; const t = setTimeout(() => ok(null), 6000); i.onerror = () => { clearTimeout(t); ok(null); }; i.onload = () => { clearTimeout(t); try {   // averaged here, not by the browser: each browser shrinks pictures in its own way
    const w = i.naturalWidth, h = i.naturalHeight, c = document.createElement('canvas'), o = new Float32Array(300), n = new Float32Array(100); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = Math.floor(y * 10 / h) * 10 + Math.floor(x * 10 / w), q = (y * w + x) * 4; n[k]++; for (let m = 0; m < 3; m++) o[k * 3 + m] += d[q + m]; }
    ok(o.map((v, k) => v / n[Math.floor(k / 3)]));
  } catch { ok(null); } }; i.src = src; });
function trouble(e) { return !navigator.onLine ? 'You are offline. Downloaded songs, music files and First Keys still work.' : e.status === 403 || e.status === 429 ? 'Too many searches in a short time. Wait a minute and try again.' : e.status ? 'The song search is not working right now. Try again in a few minutes.' : 'No answer from the internet. Check the connection and try again. Downloaded songs, music files and First Keys work without it.'; }

let asked = 0, typing = 0;
$('q').oninput = () => { clearTimeout(typing); typing = setTimeout(typed, 300); if (!$('q').value.trim()) typed(); };
$('clear').onclick = () => { $('q').value = ''; typed(); $('q').focus(); };
// Newgrounds lets people download, but not other sites: open the song there, then its file comes back here
const NG = 'https://www.newgrounds.com', ngId = (t) => /^#?\d{5,7}$/.test(t);   // a song's number, as in Geometry Dash
function newgrounds(url, go) { say('homeMsg'); $('ngFind').hidden = true; $('ngGo').href = url; $('ng').hidden = false; if (go) { if (APP) APP.newgrounds(url); else window.open(url, '_blank', 'noopener'); } }
$('ngFind').onclick = (e) => { if (APP) { e.preventDefault(); APP.newgrounds($('ngFind').href); return; } $('ngGo').href = $('ngFind').href; $('ng').hidden = false; };
$('ngGo').onclick = (e) => { if (APP) { e.preventDefault(); APP.newgrounds($('ngGo').href); } };
const isLink = (t) => /https?:|spotify:/i.test(t);
async function typed() {
  clearTimeout(typing); const text = $('q').value.trim(), me = ++asked; $('clear').hidden = !text; $('ng').hidden = $('ngFind').hidden = true; say('homeMsg');
  if (!text || isLink(text)) { $('listed').replaceChildren(); $('matches').hidden = true; $('mine').hidden = false; return; }
  if (ngId(text)) { $('listed').replaceChildren(); $('matches').hidden = true; $('mine').hidden = false; newgrounds(`${NG}/audio/listen/${text.replace('#', '')}`); return; }
  if (text.length < 2) return; let hits; $('ngFind').textContent = `Find “${text}” on Newgrounds`; $('ngFind').href = `${NG}/search/conduct/audio?terms=${encodeURIComponent(text)}`; $('ngFind').hidden = false;
  if (!$('listed').children.length) say('homeMsg', 'Searching…');
  try { hits = await search(text); } catch (e) { if (me === asked) { $('listed').replaceChildren(); say('homeMsg', trouble(e)); } return; }
  if (me !== asked) return; $('mine').hidden = !!hits.length; $('matches').hidden = !hits.length; $('listed').dir = /[\u0590-\u05ff]/.test(text) ? 'rtl' : 'ltr';
  $('listed').replaceChildren(...hits.map((s) => row(s, clock(s.len), () => choose(s)))); loadLook();
  say('homeMsg', hits.length ? '' : `“${text}” is not on Audius, the free music site this game plays from. If you have the song as a music file, you can open it here.`);
}
const choose = (s) => openSong(S.songs.find((q) => q.id === s.id) || s);
$('find').onsubmit = (e) => { e.preventDefault(); $('q').blur(); clearTimeout(typing); const t = $('q').value.trim(); if (!t) $('q').focus(); else if (isLink(t)) link(t); else if (ngId(t)) newgrounds(`${NG}/audio/listen/${t.replace('#', '')}`, true); else typed(); };
const STYLES = ['Electronic', 'Dubstep', 'House', 'Drum & Bass', 'Techno', 'Trance', 'Hardstyle', 'Future Bass', 'Trap', 'Glitch Hop'], hot = {};
if (!STYLES.includes(S.style)) S.style = STYLES[0];
$('styles').replaceChildren(...STYLES.map((g) => { const b = document.createElement('button'); b.className = 'small'; b.textContent = g; b.onclick = () => { S.style = g; save(); popular(); }; return b; }));
async function popular() {   // something to play before you know what to look for
  const g = S.style; [...$('styles').children].forEach((b) => b.setAttribute('aria-pressed', b.textContent === g)); say('popularMsg', hot[g] ? '' : 'Getting the songs…'); if (!hot[g]) $('popular').replaceChildren();
  try { hot[g] ||= (await audius('tracks/trending', { time: 'allTime', genre: g, limit: 50 })).filter(playable).map(song); } catch (e) { if (g === S.style) say('popularMsg', trouble(e)); return; }
  if (g !== S.style) return; say('popularMsg'); $('popular').replaceChildren(...hot[g].slice(0, 30).map((s) => row(s, clock(s.len), () => choose(s)))); loadLook();
}
addEventListener('online', popular);

// ---- links: Audius opens the song itself, Spotify only says its name
async function link(text) {
  const me = ++asked, one = text.match(/https?:\/\/(?:www\.)?audius\.co\/\S+/i), sp = text.match(/(https?:\/\/\S*(?:spotify\.(?:com|link)|spoti\.fi)\/\S+|spotify:\w+:\w+)/i);
  if (one) { say('homeMsg', 'Opening the song…'); try { const r = await audius('resolve', { url: one[0].split('?')[0] }); if (me !== asked) return; if (!r.title || !r.user) say('homeMsg', 'That Audius link is not one song.'); else if (!playable(r)) say('homeMsg', 'This one cannot be played here. Songs must be free to play, and between 1 and 8 minutes long.'); else choose(song(r)); } catch (e) { if (me === asked) say('homeMsg', e.status && e.status < 500 ? 'Audius does not know this link. Copy it again, or type the song name.' : trouble(e)); } return; }
  const ng = text.match(/https?:\/\/(?:[\w-]+\.)?newgrounds\.com\/\S*/i); if (ng) { newgrounds(ng[0], true); return; }
  if (!sp) { say('homeMsg', /youtu\.?be/i.test(text) ? 'YouTube links are not used any more. Type the song name instead.' : 'Only Newgrounds, Audius and Spotify links work here. You can also type the song name.'); return; }
  const kind = (sp[0].match(/(track|album|playlist|artist|episode|show)[/:]/) || [])[1]; if (kind && kind !== 'track') { say('homeMsg', `That link is a Spotify ${kind}. Open one song in Spotify, then Share, Copy link.`); return; }
  say('homeMsg', 'Asking Spotify which song this is…');
  try { const r = await json('https://open.spotify.com/oembed?url=' + encodeURIComponent(sp[0])); if (me !== asked) return; $('q').value = r.title.replace(/\s*[([](feat|ft|with)\b.*?[)\]]/gi, '').replace(/ - .*(remaster|version|edit|mix|live|mono|stereo).*$/i, ''); typed(); }
  catch (e) { if (me === asked) say('homeMsg', navigator.onLine ? 'Spotify did not recognise this link. Copy it again, or type the song name.' : trouble(e)); }
}

// ---- music files
$('pick').onclick = $('ngFile').onclick = () => $('file').click();
$('file').onchange = () => { const f = $('file').files[0]; $('file').value = ''; if (f) addFile(f); };
const fileTitle = (n) => { n = n.replace(/\.\w+$/, ''); return (/^\d{3,}_/.test(n) ? n.replace(/^\d+_/, '').replace(/-{2,}/g, ' – ').replace(/-/g, ' ') : n).replace(/_/g, ' ').trim() || 'Song'; };   // Newgrounds names: 899197_Aqua-Regia.mp3
async function known(f) {   // the same song again, also when its file came under another name, like "Song (1).mp3"
  const like = [...S.songs, ...[...making.values()].map((M) => M.s)].filter((s) => s.file && s.size === f.size), name = like.find((s) => s.title === fileTitle(f.name)); if (name || !like.length) return name;
  const a = new Uint8Array(await f.arrayBuffer());
  for (const s of like) { const b = (making.get(s.id) || {}).file || (await db('readonly', (t) => t.get(s.id)).catch(() => null)); if (!b) continue; const c = new Uint8Array(await b.arrayBuffer()); if (c.length === a.length && c.every((v, i) => v === a[i])) return s; }
}
const newFile = (f) => ({ id: 'f' + Date.now(), title: fileTitle(f.name), artist: 'From this device', file: true, size: f.size });
async function addFile(f) { openSong((await known(f).catch(() => null)) || newFile(f), f); }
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
const TILES = 7;   // a change in analyze.js or demo.js that gives other tiles = a new number, so saved ones are made again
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
    if (m.maps.hard.length >= 8) try { await db('readwrite', (t) => t.put({ v: TILES, dur: buf.duration, maps: m.maps, beats: m.beats }, 'tiles:' + s.id)); lasting(); } catch (e) { console.warn(e); m.lost = true; }
    return m;
  };
  return (M.done = Promise.race([work(), stopped]).finally(() => { if (making.get(s.id) === M) making.delete(s.id); offer(); }));
}
const lasting = () => { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); };   // asks the browser not to clear what is kept
async function mono(buf, rate) {   // one channel at the rate analyze.js wants
  const o = new OfflineAudioContext(1, Math.ceil(buf.duration * rate), rate), s = o.createBufferSource(); s.buffer = buf; s.connect(o.destination); s.start(); return (await o.startRendering()).getChannelData(0).slice();
}
// Getting a song from Audius. One transfer per song, shared by opening it and downloading it. A download goes on while
// you do other things in the game; a song that was only opened stops when you leave it.
const loads = new Map(); let got = null, phoneLoad = '';   // got = the last song that arrived, so Download needs no second transfer
function load(s) {
  const old = loads.get(s.id); if (old) return old;
  const L = { s, pct: 0, keep: false, stop: new AbortController() }; loads.set(s.id, L);
  L.done = (async () => {
    let quiet = setTimeout(() => L.stop.abort(), 20000);   // gives up after 20 silent seconds, not on a slow but moving one
    try {
      const r = await fetch(`${AUDIUS}/tracks/${s.au}/stream?app_name=Keyfall`, { signal: L.stop.signal }); if (!r.ok) throw Object.assign(new Error('song ' + r.status), { status: r.status });
      const all = +r.headers.get('content-length') || 0, parts = [], from = r.body.getReader(); let n = 0;
      for (;;) { const { done, value } = await from.read(); if (done) break; clearTimeout(quiet); quiet = setTimeout(() => L.stop.abort(), 20000); parts.push(value); n += value.length; const p = all ? Math.min(99, Math.floor(n / all * 100)) : 0; if (p !== L.pct) { L.pct = p; loadLook(); } }
      if (all && n < all) throw new Error('cut off'); return (got = { id: s.id, blob: new Blob(parts) }).blob;
    } finally { clearTimeout(quiet); if (loads.get(s.id) === L && !L.keep) loads.delete(s.id); }
  })(); L.done.catch(() => {}); return L;
}
const drop = (but) => { for (const [id, L] of loads) if (!L.keep && id !== but) { loads.delete(id); L.stop.abort(); } };
async function bytesOf(s, file) {
  if (s.file) { const b = file || (await db('readonly', (t) => t.get(s.id))); if (!b) throw new Error('gone'); return b.arrayBuffer(); }
  if (s.kept) { const b = await db('readonly', (t) => t.get(s.id)).catch(() => null); if (b) return b.arrayBuffer(); delete s.kept; save(); }   // the browser may have cleared it: get it again
  return (await (got && got.id === s.id ? got.blob : load(s).done)).arrayBuffer();
}
async function download(s) {
  s = S.songs.find((q) => q.id === s.id) || s; if (s.kept || (loads.get(s.id) || {}).keep) return;
  let L = loads.get(s.id); if (!L && got && got.id === s.id) { L = { s, pct: 99, done: Promise.resolve(got.blob), stop: new AbortController() }; loads.set(s.id, L); } L = L || load(s); const mine = (L.keep = { at: performance.now() }), off = () => L.keep !== mine; loadLook(); say('homeMsg');   // off = cancelled meanwhile
  try {
    const b = await L.done; if (off()) { if (!L.keep && loads.get(s.id) === L) loads.delete(s.id); return; }
    try { await db('readwrite', (t) => t.put(b, s.id)); } catch { throw new Error('room'); }
    if (off()) { if (!L.keep) await db('readwrite', (t) => t.delete(s.id)).catch(() => {}); return; }
    s.kept = true; if (!S.songs.some((q) => q.id === s.id)) S.songs.unshift(s); save(); lasting();
  } catch (e) { if (off()) return; const why = `“${s.title}” did not download. ` + (e.message === 'room' ? 'There is not enough room on this device.' : trouble(e)); say('homeMsg', why); if (at() === 'song' && cur.s.id === s.id) say('songMsg', why); }
  if (loads.get(s.id) === L) loads.delete(s.id); loadLook(); if (at() === 'home') songsList();
  if (s.kept && at() === 'home' && ![...loads.values()].some((x) => x.keep) && document.activeElement !== $('q')) openSong(s);   // ready: straight to its Play button, unless you are busy
}
function cancel(id) {   // a song that is being opened right now still needs its transfer: then only the keeping stops
  const L = loads.get(id); if (!L) return; L.keep = false; if (at() !== 'song' || cur.s.id !== id || cur.buf) { loads.delete(id); L.stop.abort(); } loadLook();
}
const getOrCancel = (s) => { const L = loads.get(s.id); if (!L || !L.keep) download(s); else if (performance.now() - L.keep.at > 600) cancel(s.id); };   // one button; the second tap of a double tap does not cancel
$('loading').lastElementChild.onclick = () => { const on = [...loads.values()].filter((L) => L.keep); if (on.length) on.forEach((L) => cancel(L.s.id)); else if (phoneLoad) fromPhone.cancel(); };
function loadLook() {   // every place that shows a download
  offer();
  for (const b of document.querySelectorAll('.dl')) { const L = loads.get(b.dataset.id), kept = S.songs.some((q) => q.id === b.dataset.id && q.kept), on = L && L.keep; b.className = 'dl' + (kept ? ' done' : on ? ' on' : ''); b.textContent = on ? L.pct + '%' : ''; b.disabled = kept; b.setAttribute('aria-label', (kept ? 'Downloaded: ' : on ? `Cancel download, ${L.pct}%: ` : 'Download: ') + b.dataset.name); }
  const on = [...loads.values()].filter((L) => L.keep); $('loading').hidden = !on.length && !phoneLoad; $('loading').lastElementChild.textContent = on.length > 1 ? 'Cancel all' : 'Cancel'; $('loading').firstElementChild.textContent = phoneLoad && !on.length ? phoneLoad : on.length > 1 ? `Downloading ${on.length} songs… ${Math.round(on.reduce((n, L) => n + L.pct, 0) / on.length)}%` : on.length ? `Downloading ${on[0].s.title}… ${on[0].pct}%` : '';
  if (at() !== 'song' || !cur) return; const s = cur.s, L = loads.get(s.id), kept = s.kept; $('keep').textContent = kept ? 'Downloaded, works offline' : L && L.keep ? `Cancel download, ${L.pct}%` : 'Download'; $('keep').disabled = !!kept;
  if (L && !cur.maps && /^Getting the song/.test($('songMsg').textContent)) say('songMsg', `Getting the song… ${L.pct}%`);
}
$('keep').onclick = () => getOrCancel(cur.s);
function head(s) {
  $('title').textContent = s.title; $('artist').textContent = s.artist; $('title').dir = $('artist').dir = 'auto'; $('art').replaceChildren(pic(s)); paint(s);
  $('glow').hidden = !s.art; $('glow').onerror = () => ($('glow').hidden = true); if (s.art) $('glow').src = s.art; $('page').hidden = !s.page; if (s.page) $('page').href = s.page;
  $('forget').hidden = s.id === 'demo' || !S.songs.some((q) => q.id === s.id); $('play').disabled = $('toEdit').disabled = true; $('toEdit').textContent = 'Make my own map'; $('keep').hidden = !s.au; loadLook(); levels(); timing();
}
async function openSong(s, file) {
  const me = (want = Symbol()); drop(s.id); cur = { s }; $('q').value = ''; typed(); go('song'); head(s);
  if (s.hue === undefined && s.art) tiny(s.art).then((d) => { if (!d) return; let best = 0; for (let i = 0; i < 300; i += 3) { const [r, g, b] = d.slice(i, i + 3), hi = Math.max(r, g, b), c = hi - Math.min(r, g, b); if (c > best) { best = c; s.hue = Math.round(60 * (hi === r ? (g - b) / c : hi === g ? 2 + (b - r) / c : 4 + (r - g) / c) + 360) % 360; } } if (best < 24) s.hue = 205; save(); if (cur && cur.s === s && at() !== 'home') paint(s); });
  try {
    let buf; const c = sound();
    say('songMsg', s.id === 'demo' ? 'Getting the tune ready…' : s.file ? 'Opening the file…' : 'Getting the song…');
    if (s.id === 'demo') { await new Promise((z) => setTimeout(z, 30)); const d = demoTune(); buf = c.createBuffer(1, d.x.length, d.rate); buf.copyToChannel(d.x, 0); }
    else {
      const b = await bytesOf(s, file); if (want !== me && !file) return;   // a new file is kept also when you leave
      try { buf = await c.decodeAudioData(b); } catch { throw new Error('format'); }
      if (buf.duration > 15 * 60) throw new Error('long');
    }
    if (want !== me && !file) return; let m = await db('readonly', (t) => t.get('tiles:' + s.id)).catch(() => null); if (want !== me && !file) return;
    if (!m || m.v !== TILES || Math.abs(m.dur - buf.duration) > 0.1) {   // made once, then kept
      if (want === me) say('songMsg', 'Making the tiles, only the first time…'); m = await make(s, buf, file);
    }
    if (m.maps.hard.length < 8) throw new Error('quiet');
    const own = await db('readonly', (t) => t.get('mine:' + s.id)).catch(() => null);
    if (want === me) { cur = { s, buf, maps: own ? { ...m.maps, mine: own.notes } : m.maps, beats: m.beats }; level = own && s.mine ? 'mine' : S.level; say('songMsg', m.lost ? 'The tiles could not be kept on this device, so they will be made again next time.' : ''); levels(); $('play').disabled = $('toEdit').disabled = false; }
    if (file) { try { await db('readwrite', (t) => t.put(file, s.id)); lasting(); } catch { if (want === me) say('songMsg', 'You can play it now, but there was no room to keep the file for next time.'); return; } }
    if (want !== me && !file) return; S.songs = [s, ...S.songs.filter((q) => q.id !== s.id)]; save(); if (want === me) $('forget').hidden = s.id === 'demo'; else if (at() === 'home') songsList();
  } catch (e) {
    if (want !== me) return; console.warn(e);
    say('songMsg', { format: 'This file cannot be played here. Try an MP3 or M4A file.', long: 'This file is over 15 minutes long. Pick a shorter one.', quiet: 'No clear notes were heard in this one. Try another song.', gone: 'The file is no longer on this device. Open it again.' }[e.message] || trouble(e));
  }
}
function levels() { const own = !!(cur && cur.maps && cur.maps.mine); if (level === 'mine' && !own) level = S.level; $('toEdit').textContent = own ? 'Edit my map' : 'Make my own map'; document.querySelector('[data-l=mine]').hidden = !own; document.querySelectorAll('#levels button').forEach((b) => { const l = b.dataset.l, best = cur && S.best[cur.s.id + '/' + l]; b.setAttribute('aria-checked', l === level); b.lastChild.textContent = best ? 'Best ' + best.toLocaleString('en') : cur && cur.maps && cur.maps[l] ? cur.maps[l].length + ' tiles' : ''; b.onclick = () => { level = l; if (l !== 'mine') S.level = l; if (cur) cur.s.mine = l === 'mine'; save(); levels(); }; }); }
const timing = () => document.querySelectorAll('.off').forEach((e) => (e.textContent = !S.offset ? 'normal' : `${Math.abs(S.offset)} ms ${S.offset < 0 ? 'earlier' : 'later'}`));
const nudge = (d) => { S.offset = Math.max(-500, Math.min(500, S.offset + d)); save(); timing(); if (G.on) G.offset = S.offset / 1000; };   // also in the middle of a paused game
// how fast the tiles fall: the player's choice, for all songs; the notes stay on the beat
const pace = (d = 0) => { S.speed = Math.max(0.4, Math.min(2, Math.round((S.speed + d) * 10) / 10)) || 1; G.fast = S.speed; document.querySelectorAll('.fast').forEach((e) => (e.textContent = S.speed === 1 ? 'normal' : S.speed + '×')); if (d) save(); };
pace(); document.querySelectorAll('.slower').forEach((b) => (b.onclick = () => pace(-0.1))); document.querySelectorAll('.faster').forEach((b) => (b.onclick = () => pace(0.1)));
document.querySelectorAll('.less').forEach((b) => (b.onclick = () => nudge(-20))); document.querySelectorAll('.more').forEach((b) => (b.onclick = () => nudge(20)));
G.knows = { slide: !!S.slides, flick: !!S.flicks }; G.learnt = (k) => { S[k + 's'] = true; save(); };   // the first slide and the first flick are explained
const shake = () => { G.buzz = S.buzz; $('shake').querySelector('b').textContent = S.buzz ? 'on' : 'off'; $('shake').querySelector('button').textContent = S.buzz ? 'Turn off' : 'Turn on'; };
$('shake').querySelector('button').onclick = () => { S.buzz = !S.buzz; save(); shake(); buzz(30); }; $('shake').hidden = !navigator.vibrate; shake();
$('forget').onclick = async () => { const s = cur.s, b = $('forget'); if (b.textContent === 'Remove') { b.textContent = cur.maps && cur.maps.mine ? 'Tap again to remove it and your map' : 'Tap again to remove'; setTimeout(() => (b.textContent = 'Remove'), 2500); return; } b.textContent = 'Remove'; S.songs = S.songs.filter((q) => q.id !== s.id); for (const l in LV) delete S.best[s.id + '/' + l]; save(); { const L = loads.get(s.id); if (L) { L.keep = false; loads.delete(s.id); L.stop.abort(); } } delete s.kept; if (making.has(s.id)) making.get(s.id).stop(); await db('readwrite', (t) => { t.delete('tiles:' + s.id); t.delete('mine:' + s.id); return t.delete(s.id); }).catch(() => {}); home(); };

// ---- play and the result
function play() { if (!cur || !cur.maps) return; go('game'); startGame({ hue: hueOf(cur.s), art: cur.s.art, buffer: cur.buf, notes: cur.maps[level], level, offset: S.offset / 1000, onEnd: result }).catch(() => { stopGame(); go('song'); say('songMsg', 'The sound could not start. Tap Play again.'); }); }
$('play').onclick = $('again').onclick = play; $('again1').onclick = () => (trial === null ? play() : tryOut()); $('pause').onclick = pauseGame; $('resume').onclick = resumeGame; $('quit').onclick = () => (trial === null ? home() : tried()); $('done').onclick = home;
function countUp(to) {   // the score runs up to its number, then lands
  const e = $('endScore'), me = (e.me = Symbol()), t0 = performance.now(), show = (n) => (e.textContent = n.toLocaleString('en')); e.classList.remove('done'); if (calm) { show(to); return; }
  const step = () => { if (e.me !== me) return; const p = Math.min(1, (performance.now() - t0) / 1000); show(Math.round(to * (1 - (1 - p) ** 3))); if (p < 1) requestAnimationFrame(step); else { e.classList.add('done'); buzz(20); } }; step();
}
function result(r) {
  const k = cur.s.id + '/' + level, old = S.best[k] || 0, all = r.tally[3] === 0, n = STARS.filter((x) => r.share >= x).length;
  if (r.score > old) { S.best[k] = r.score; save(); }
  $('endSong').textContent = `${cur.s.title}, ${LV[level]}`; countUp(r.score);
  $('stars').replaceChildren(...[0, 1, 2].map((i) => { const e = document.createElement('i'); if (i < n) e.className = 'on'; return e; })); $('stars').setAttribute('aria-label', n + ' of 3 stars');
  $('best').textContent = all ? 'Every tile hit!' : r.score > old ? (old ? 'New best score' : '') : 'Best ' + old.toLocaleString('en');
  $('tally').replaceChildren(...['Perfect', 'Great', 'Good', 'Missed'].map((t, i) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = t; b.textContent = r.tally[i]; d.append(a, b); return d; }));
  const e = [...r.errs].sort((a, b) => a - b), mid = e.length ? Math.round(e[e.length >> 1] * 1000) : 0, show = e.length >= 15 && Math.abs(mid) >= 20;   // always early or late = the sound's delay, not the player
  $('late').hidden = !show; if (show) { $('late').firstElementChild.textContent = `Your taps were usually ${Math.abs(mid)} ms ${mid > 0 ? 'late' : 'early'}.`; $('late').lastElementChild.onclick = () => { nudge(mid); $('late').hidden = true; }; }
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
let newer = false; const coming = () => !!phoneLoad || !!making.size || [...loads.values()].some((L) => L.keep), offer = () => { $('update').hidden = !newer || coming(); };
const fresh = () => { offer(); if (newer && at() === 'home' && !coming() && !$('q').value && $('ng').hidden) location.reload(); };
$('update').onclick = () => location.reload();
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller; let reg = null, again = 0, tries = 0;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { about(); bar(); newer = true; fresh(); } });
  const later = () => { clearTimeout(again); again = setTimeout(look, Math.min(600, 20 * 2 ** tries++) * 1000); };   // 20 seconds, 40, 80... up to 10 minutes
  const bar = (t, part) => { $('coming').hidden = !t; if (t) $('coming').firstElementChild.textContent = t; if (part !== undefined) $('coming').lastElementChild.value = part; };
  navigator.serviceWorker.addEventListener('message', (e) => { if (had && !newer && e.data && e.data.update >= 0) bar(`Getting the new version… ${Math.round(e.data.update * 100)}%`, e.data.update); });
  const watch = (w) => { if (!w || !had) return; about('getting an update…'); bar('Getting the new version…', 0); w.addEventListener('statechange', () => { if (w.state === 'redundant' && !newer) { about('the update did not arrive, trying again soon'); bar('The internet is weak. The update goes on by itself soon.'); later(); } else if (w.state === 'activated') { tries = 0; about(); bar(); } }); };
  const look = async (asked) => { if (!reg || document.hidden) return; if (reg.installing) return; if (asked) about('looking for an update…'); try { await reg.update(); if (!reg.installing && asked && !newer) about('this is the newest'); } catch { if (reg.installing) return; if (asked) about('no answer from the internet'); later(); } };
  navigator.serviceWorker.register('sw.js').then((r) => { reg = r; watch(r.installing); r.addEventListener('updatefound', () => watch(r.installing)); }).catch(() => {});
  document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); }); addEventListener('online', () => look()); $('ver').onclick = () => look(true);   // also when you come back to an app that stayed open
}
paint(); songsList(); popular();
{ const p = new URLSearchParams(location.search), t = ['url', 'text', 'title'].map((k) => p.get(k) || '').find((v) => v); history.replaceState(null, '', location.pathname); if (p.has('shared')) takeShared(); else if (t) { $('q').value = (t.match(/https?:\/\/\S+/) || [t])[0]; $('find').requestSubmit(); } }
if (APP) APP.ready();
