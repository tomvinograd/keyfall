// Finding songs, keeping them, and moving between the screens. Playing itself is in game.js.
'use strict';
const VERSION = 4, $ = (id) => document.getElementById(id), LV = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
$('ver').textContent = 'Version ' + VERSION;

// ---- kept on this device: the list of songs, best scores, timing (localStorage) and music files (IndexedDB)
const DEMO = { id: 'demo', title: 'First Keys', artist: 'Comes with the game' };
let S = { songs: [DEMO], best: {}, offset: 0, level: 'easy' };
try { S = { ...S, ...JSON.parse(localStorage.getItem('keyfall') || '{}') }; } catch {}
S.songs = S.songs.filter((s) => s.yt || s.file || s.id === 'demo');   // version 4: only whole songs
const save = () => { try { localStorage.setItem('keyfall', JSON.stringify(S)); } catch {} };
const db = (mode, f) => new Promise((ok, no) => {
  const o = indexedDB.open('keyfall', 1); o.onupgradeneeded = () => o.result.createObjectStore('files'); o.onerror = () => no(o.error);
  o.onsuccess = () => { const t = o.result.transaction('files', mode), r = f(t.objectStore('files')); t.oncomplete = () => { o.result.close(); ok(r.result); }; t.onerror = t.onabort = () => { o.result.close(); no(t.error); }; };
});

// ---- screens; the phone's back button goes home, or pauses a game
const at = () => document.body.dataset.screen;
function go(s) { if (at() === 'home' && s !== 'home') history.pushState(1, ''); document.body.dataset.screen = s; scrollTo(0, 0); if (s === 'home') songsList(); }
const home = () => { if (history.state === 1) history.back(); else { leave(); go('home'); } };
const paint = (s) => document.documentElement.style.setProperty('--h', s ? hueOf(s) : 200);
const hueOf = (s) => s.hue ?? (s.id === 'demo' ? 14 : [...s.title].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 360, 40));
function leave() { paint(); stopGame(); if (ctx) ctx.suspend(); want = null; }
addEventListener('popstate', () => { if (at() === 'game' && G.on && $('paused').hidden) { history.pushState(1, ''); pauseGame(); } else { leave(); document.body.dataset.screen = 'home'; songsList(); fresh(); } });
document.querySelectorAll('.back').forEach((b) => (b.onclick = home));
const say = (id, t) => { $(id).textContent = t || ''; $(id).hidden = !t; };

function pic(s) { const p = document.createElement(s.art ? 'img' : 'span'); p.className = 'pic'; if (s.art) { p.src = s.art; p.alt = ''; p.loading = 'lazy'; } p.style.setProperty('--h', hueOf(s)); return p; }
function row(s, side, tap) {
  const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('span'), n = document.createElement('b'), a = document.createElement('span'), e = document.createElement('em');
  t.className = 't'; n.textContent = s.title; n.dir = a.dir = 'auto'; a.textContent = s.artist; e.textContent = side; t.append(n, a); b.append(pic(s), t, e); b.onclick = tap; li.append(b); return li;
}
const bestOf = (s) => ['hard', 'normal', 'easy'].map((l) => [l, S.best[s.id + '/' + l]]).find((x) => x[1]);
function songsList() { $('songs').replaceChildren(...S.songs.map((s) => { const b = bestOf(s); return row(s, b ? `${LV[b[0]]} ${b[1].toLocaleString('en')}` : '', () => openSong(s)); })); }

// ---- finding a song. Spotify only says which song a link is; the sound is Apple's free 30-second clip of the same song.
const APPLE = 'https://itunes.apple.com';   // no media=music here: iPhones then get sent to the Music app
async function json(u) { const c = new AbortController(), t = setTimeout(() => c.abort(), 12000); try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw Object.assign(new Error('answer ' + r.status), { status: r.status }); return await r.json(); } finally { clearTimeout(t); } }
const plain = (s) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/\(.*?\)|\[.*?\]| - .*$/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const song = (r, land) => ({ id: 'a' + r.trackId, title: r.trackName, artist: r.artistName, art: (r.artworkUrl100 || '').replace('100x100', '300x300'), url: r.previewUrl, page: r.trackViewUrl, land });
async function search(term) {
  const all = await Promise.allSettled(['US', 'IL'].map((l) => json(`${APPLE}/search?term=${encodeURIComponent(term)}&entity=song&limit=30&country=${l}`).then((j) => j.results.filter((r) => r.previewUrl && r.trackId).map((r) => song(r, l)))));
  if (all.every((a) => a.status === 'rejected')) throw all[0].reason;
  const lists = all.map((a) => a.value || []), out = [], seen = new Set();
  if (/[\u0590-\u05ff]/.test(term)) lists.reverse();
  for (let i = 0; i < 30; i++) for (const l of lists) { const s = l[i]; if (s && !seen.has(s.id)) { seen.add(s.id); out.push(s); } }
  return out;
}
const tiny = (src) => new Promise((ok) => { const i = new Image(); i.crossOrigin = 'anonymous'; const t = setTimeout(() => ok(null), 6000); i.onerror = () => { clearTimeout(t); ok(null); }; i.onload = () => { clearTimeout(t); try {   // averaged here, not by the browser: each browser shrinks pictures in its own way
    const w = i.naturalWidth, h = i.naturalHeight, c = document.createElement('canvas'), o = new Float32Array(300), n = new Float32Array(100); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = Math.floor(y * 10 / h) * 10 + Math.floor(x * 10 / w), q = (y * w + x) * 4; n[k]++; for (let m = 0; m < 3; m++) o[k * 3 + m] += d[q + m]; }
    ok(o.map((v, k) => v / n[Math.floor(k / 3)]));
  } catch { ok(null); } }; i.src = src; });
const apart = (a, b) => { if (!a || !b) return 255; let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
function trouble(e) { return !navigator.onLine ? 'You are offline. Songs from files and First Keys still work.' : e.status === 403 || e.status === 429 ? 'Too many searches in a short time. Wait a minute and try again.' : e.status ? 'The song search is not working right now. Try again in a few minutes.' : 'No answer from the internet. Check the connection and try again. Songs from files and First Keys work without it.'; }

// ---- the song list: 38,000 songs with their YouTube video (tools/catalog.py), searched on the device
const YT_KEY = '';   // a Google key here would let the game look up videos for songs that are not in the list
const norm = (t) => t.toLowerCase().normalize('NFKD').replace(/[\p{M}'’`"“”״׳]/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
let listing = null;
const loadList = () => (listing ||= (async () => {
  const r = await fetch('songs.txt'); if (!r.ok) throw new Error('list'); const lines = (await r.text()).trim().split('\n'), out = [];
  for (let i = 0; i < lines.length; i++) { const [t, th, a, ah, y] = lines[i].split('\t'); out.push({ t, th, a, ah, y: y.split(' '), k: ` ${norm(`${t} ${th} ${a} ${ah}`)} `, kt: norm(t), kh: norm(th) }); if (i % 3000 === 2999) await new Promise((z) => setTimeout(z)); }
  return out;
})().catch((e) => { listing = null; throw e; }));
async function lookup(text, most = 40) {
  const list = await loadList(), q = norm(text), words = q.split(' '), tiers = [[], [], [], []]; if (!q) return [];
  for (const c of list) if (words.every((w) => c.k.includes(' ' + w))) tiers[c.kt === q || c.kh === q ? 0 : (c.kt + ' ').startsWith(q + ' ') || (c.kh + ' ').startsWith(q + ' ') ? 1 : c.kt.startsWith(q) || c.kh.startsWith(q) ? 2 : 3].push(c);
  return tiers.flat().slice(0, most);
}
async function listed(title, artist) { const t = norm(title.replace(/\s*[([].*$| - .*$/, '')), who = artist.split(/,|&/).map(norm).filter(Boolean); return (await loadList()).find((c) => (c.kt === t || c.kh === t) && who.some((w) => c.k.includes(` ${w} `))); }
const shown = (c, hebrew) => ({ title: (hebrew && c.th) || c.t, artist: (hebrew && c.ah) || c.a, art: `https://i.ytimg.com/vi/${c.y[0]}/mqdefault.jpg` });

let asked = 0, typing = 0;
$('q').addEventListener('focus', () => loadList().catch(() => {}));
$('q').oninput = () => { clearTimeout(typing); typing = setTimeout(() => typed(false), 120); };
$('clear').onclick = () => { $('q').value = ''; typed(false); $('q').focus(); };
async function typed(sent) {
  const text = $('q').value.trim(), me = ++asked; $('clear').hidden = !text; $('mine').hidden = !!text; $('matches').hidden = !text; $('more').replaceChildren(); $('moreHead').hidden = true; if (!sent) say('homeMsg');
  if (!text || /https?:|spotify:/i.test(text)) { $('listed').replaceChildren(); $('mine').hidden = false; return; }
  let hits = []; const hebrew = /[\u0590-\u05ff]/.test(text);
  try { hits = await lookup(text); } catch { if (me === asked) say('homeMsg', 'The song list did not load. Check the connection and try again.'); return; }
  if (me !== asked) return; $('listed').dir = $('more').dir = hebrew ? 'rtl' : 'ltr'; $('listed').replaceChildren(...hits.map((c) => row(shown(c, hebrew), '', () => take(c, null, shown(c, hebrew)))));
  if (!sent) { if (hits.length < 4) typing = setTimeout(() => $('q').value.trim() === text && typed(true), 900); return; }
  if (!hits.length) say('homeMsg', 'Looking for the song…');
  let more = []; try { more = await search(text); } catch (e) { if (me === asked) say('homeMsg', hits.length ? '' : trouble(e)); return; }
  const free = []; for (const s of more) if (!(await listed(s.title, s.artist)) && !free.some((f) => plain(f.title) === plain(s.title) && f.artist === s.artist)) free.push(s);
  if (me !== asked) return; say('homeMsg', hits.length || free.length ? '' : `Nothing found for “${text}”. Check the spelling, or paste a YouTube link.`);
  $('moreHead').hidden = !free.length; $('more').replaceChildren(...free.slice(0, 15).map((s) => row(s, '', () => take(null, s, s))));
}
$('find').onsubmit = (e) => { e.preventDefault(); $('q').blur(); clearTimeout(typing); const t = $('q').value.trim(); if (!t) $('q').focus(); else if (/https?:|spotify:/i.test(t)) link(t); else typed(true); };

// which of Apple's clips is this song? Not a remix or a live version, unless the name says so
function clipOf(list, names, raw) {
  const all = ' ' + plain(names) + ' ', has = (t) => plain(t) && all.includes(' ' + plain(t) + ' '), extra = (s) => s.title.replace(/[([]?(feat|ft|with)\b.*$/i, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w && !raw.toLowerCase().includes(w)).length;
  return list.filter((s) => has(s.title) && s.artist.split(/,|&/).some(has)).sort((a, b) => extra(a) - extra(b))[0];
}
const aboutVideo = (id) => json(`https://www.youtube.com/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}&format=json`);
// a chosen song: find a video that works, and the clip that gives its tempo. c = from the list, clip = from Apple
async function take(c, clip, look) {
  go('song'); const me = (want = Symbol()); head(look); say('songMsg', 'Finding the video…');
  try {
    if (!c) c = await listed(clip.title, clip.artist).catch(() => null);
    let ids = c ? c.y : []; const old = S.songs.find((s) => s.yt && ids.includes(s.yt)); if (want !== me) return; if (old) return openSong(old);
    if (!ids.length && YT_KEY) ids = (await json(`https://www.googleapis.com/youtube/v3/search?part=id&type=video&videoEmbeddable=true&videoCategoryId=10&maxResults=3&q=${encodeURIComponent(look.artist + ' ' + look.title)}&key=${YT_KEY}`)).items.map((i) => i.id.videoId);
    const clips = clip ? Promise.resolve(clip) : (async () => { const names = `${c.t} ${c.th} ${c.a} ${c.ah}`, one = c.a.split(',')[0]; for (const q of [c.t + ' ' + one, c.th && c.th + ' ' + (c.ah || one).split(',')[0]]) if (q) { const s = clipOf(await search(q).catch(() => []), names, c.t + ' ' + c.th); if (s) return s; } return null; })();
    const good = (await Promise.all(ids.map((id) => aboutVideo(id).then((v) => ({ id, v }), () => null)))).filter(Boolean); clip = await clips; if (want !== me) return;
    if (!good.length) {   // no video that works, or no internet?
      const net = !ids.length || (await aboutVideo('dQw4w9WgXcQ').then(() => true, () => false)); if (want !== me) return;
      return net ? needVideo({ ...(clip || look) }) : say('songMsg', trouble({}));
    }
    openSong({ ...madeOf(good[0].id, clip, good[0].v), title: look.title, artist: look.artist, alts: good.slice(1).map((g) => g.id) });
  } catch (e) { if (want === me) { console.warn(e); say('songMsg', trouble(e)); } }
}
function needVideo(s, why) { want = Symbol(); cur = { s }; head(s); $('levels').hidden = $('play').hidden = true; $('wholeBox').hidden = false; $('yt').value = ''; $('ytSearch').href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(s.artist + ' ' + s.title); say('songMsg', why || 'This song has no video in the list yet. Choose one, and the game keeps it for next time.'); }

// ---- links
const tubeId = (t) => (t.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:\S*?&)?v=|shorts\/|embed\/|live\/|v\/))([\w-]{11})/i) || [])[1];
async function link(text) {
  if (tubeId(text)) return findTube(tubeId(text)); const me = ++asked, sl = text.match(/(https?:\/\/\S*(?:spotify\.(?:com|link)|spoti\.fi)\/\S+|spotify:\w+:\w+)/i);
  if (!sl) { say('homeMsg', /youtu\.?be/i.test(text) ? 'This YouTube link is not one video. Open the song, then Share, Copy link.' : 'Only YouTube and Spotify links work here. You can also type the song name.'); return; }
  const kind = (sl[0].match(/(track|album|playlist|artist|episode|show)[/:]/) || [])[1]; if (kind && kind !== 'track') { say('homeMsg', `That link is a Spotify ${kind}. Open one song in Spotify, then Share, Copy link.`); return; }
  say('homeMsg', 'Asking Spotify which song this is…'); let sp, list;
  try { sp = await json('https://open.spotify.com/oembed?url=' + encodeURIComponent(sl[0])); } catch (e) { if (me === asked) say('homeMsg', navigator.onLine ? 'Spotify did not recognise this link. Copy it again, or type the song name.' : trouble(e)); return; }
  const term = sp.title.replace(/\s*[([](feat|ft|with)\b.*?[)\]]/gi, '').replace(/ - .*(remaster|version|edit|mix|live|mono|stereo).*$/i, '');
  if (me !== asked) return; try { list = await search(term); } catch (e) { if (me === asked) say('homeMsg', trouble(e)); return; }
  const ref = sp.thumbnail_url && (await tiny(sp.thumbnail_url)), far = ref ? await Promise.all(list.map((s) => tiny(s.art.replace('300x300', '60x60')).then((d) => apart(ref, d)))) : [];   // the same cover picture = the same release
  if (me !== asked) return; say('homeMsg'); const same = list.find((s, i) => far[i] < 18 && plain(s.title) === plain(term)); if (same) return take(null, same, same);
  if (!list.length) { say('homeMsg', `“${term}” was not found. Type the song name with the singer.`); return; }
  list.sort((a, b) => (plain(b.title) === plain(term)) - (plain(a.title) === plain(term))); $('none').hidden = true; $('foundMsg').textContent = `Spotify gave only the name, “${term}”.`; $('hits').replaceChildren(...list.map((s) => row(s, '', () => take(null, s, s)))); go('found');
}
// a YouTube link: its name leads to Apple's clip, which gives the tempo and the note pattern for the whole video
const cleanName = (t) => t.replace(/[([][^)\]]*(official|video|audio|lyric|remaster|visuali|4k|\bhd\b|\bhq\b|\bmv\b|m\/v|live|clip|קליפ|רשמי|מילים)[^)\]]*[)\]]/gi, ' ').replace(/\s[|｜].*$/, ' ').replace(/\b(official (music )?(video|audio)|lyrics?( video)?)\b|הקליפ הרשמי|קליפ רשמי/gi, ' ').replace(/["“”]/g, '').replace(/\s+/g, ' ').trim();
const madeOf = (id, clip, v) => ({ ...(clip || { title: cleanName(v.title), artist: v.author_name, art: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }), id: 'y' + id, clip: clip ? clip.clip || clip.id : '', yt: id });
async function findTube(id, forSong) {
  const me = ++asked, old = S.songs.find((s) => s.yt === id), box = forSong ? 'songMsg' : 'homeMsg'; if (old) { say(box); openSong(old); return; }
  const wait = !forSong && S.pending && Date.now() - S.pending.at < 30 * 60000 ? S.pending.song : null, known = forSong || wait;
  say(box, 'Asking YouTube about this video…'); let v;
  try { v = await aboutVideo(id); } catch (e) { if (me === asked) say(box, navigator.onLine ? 'YouTube did not open this video for the game. It may be private, or not allowed outside YouTube. Try another video of the song.' : trouble({})); return; }
  if (me !== asked) return;
  if (known) { delete S.pending; save(); say(box); openSong(known.url ? madeOf(id, known, v) : { ...madeOf(id, null, v), title: known.title, artist: known.artist }); return; }
  const name = cleanName(v.title), who = v.author_name.replace(/\s*-\s*Topic$|VEVO$|Official$/gi, '').trim(), term = / [-–—] /.test(name) || plain(name).includes(plain(who)) ? name.replace(/ [-–—] /g, ' ') : who + ' ' + name; let list = [];
  say(box, 'Looking for the song…'); try { list = await search(term); if (!list.length && term !== name) list = await search(name); } catch (e) { if (me === asked) say(box, trouble(e)); return; }
  if (me !== asked) return; say(box); const sure = clipOf(list, name.replace(/ [-–—] /g, ' ') + ' ' + who, v.title); if (sure) { openSong(madeOf(id, sure, v)); return; }
  $('foundMsg').textContent = `For “${v.title}”. Choosing the right song gives the game its tempo.`; $('none').hidden = false; $('none').onclick = () => openSong(madeOf(id, null, v));
  $('hits').replaceChildren(...list.slice(0, 15).map((s) => row(s, '', () => openSong(madeOf(id, s, v))))); if (list.length) go('found'); else openSong(madeOf(id, null, v));
}

// ---- music files
$('pick').onclick = () => $('file').click();
$('file').onchange = async () => {
  const f = $('file').files[0]; $('file').value = ''; if (!f) return;
  const s = { id: 'f' + Date.now(), title: f.name.replace(/\.\w+$/, '').replace(/_/g, ' '), artist: 'From this device', file: true };
  openSong(s, f);
};

// ---- the song page: get the sound, make the maps
let cur = null, want = null, worker = null, level = S.level;
function toMaps(x) {
  return new Promise((ok, no) => {
    if (worker) worker.terminate(); worker = new Worker('analyze.js');
    worker.onmessage = (e) => { worker.terminate(); worker = null; e.data.error ? no(new Error(e.data.error)) : ok(e.data); };
    worker.onerror = () => { worker = null; no(new Error('worker')); }; worker.postMessage(x, [x.buffer]);
  });
}
async function mono(buf, rate) {   // one channel at the rate analyze.js wants
  const o = new OfflineAudioContext(1, Math.ceil(buf.duration * rate), rate), s = o.createBufferSource(); s.buffer = buf; s.connect(o.destination); s.start(); return (await o.startRendering()).getChannelData(0).slice();
}
async function bytesOf(s, file) {
  if (s.file) { const b = file || (await db('readonly', (t) => t.get(s.id))); if (!b) throw new Error('gone'); return b.arrayBuffer(); }
  const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error('clip ' + r.status); return r.arrayBuffer(); };
  try { return await get(s.url); } catch (e) {   // clip addresses change sometimes: ask for the new one
    const r = (await json(`${APPLE}/lookup?id=${(s.clip || s.id).slice(1)}&country=${s.land || 'US'}`)).results[0]; if (!r || !r.previewUrl || r.previewUrl === s.url) throw e; s.url = r.previewUrl; return get(s.url);
  }
}
function head(s) {
  $('title').textContent = s.title; $('artist').textContent = s.artist; $('title').dir = $('artist').dir = 'auto'; $('art').replaceChildren(pic(s)); paint(s);
  $('glow').hidden = !s.art; if (s.art) $('glow').src = s.art; $('apple').hidden = !s.page; if (s.page) $('apple').href = s.page;
  $('wholeBox').hidden = $('levels').hidden = $('play').hidden = false; $('wholeBox').hidden = true; $('rebeat').hidden = !s.beat; $('timing').hidden = !s.file && s.id !== 'demo';
  $('forget').hidden = s.id === 'demo' || !S.songs.some((q) => q.id === s.id); $('play').disabled = true; levels(); timing();
}
async function openSong(s, file) {
  const me = (want = Symbol()); cur = { s }; $('q').value = ''; typed(false); go('song'); head(s);
  if (s.hue === undefined && s.art) tiny(s.art).then((d) => { if (!d) return; let best = 0; for (let i = 0; i < 300; i += 3) { const [r, g, b] = d.slice(i, i + 3), hi = Math.max(r, g, b), c = hi - Math.min(r, g, b); if (c > best) { best = c; s.hue = Math.round(60 * (hi === r ? (g - b) / c : hi === g ? 2 + (b - r) / c : 4 + (r - g) / c) + 360) % 360; } } if (best < 24) s.hue = 205; save(); if (cur && cur.s === s && at() !== 'home') paint(s); });
  try {
    let buf; const c = sound();
    say('songMsg', s.id === 'demo' ? 'Getting the tune ready…' : s.file ? 'Opening the file…' : s.yt ? 'Getting the song ready…' : 'Getting the clip…');
    if (s.id === 'demo' || (s.yt && !s.url)) { await new Promise((z) => setTimeout(z, 30)); const d = demoTune(); buf = c.createBuffer(1, d.x.length, d.rate); buf.copyToChannel(d.x, 0); }
    else {
      const b = await bytesOf(s, file); if (want !== me) return;
      try { buf = await c.decodeAudioData(b); } catch { throw new Error('format'); }
      if (buf.duration > 15 * 60) throw new Error('long');
    }
    if (want !== me) return; say('songMsg', 'Turning the song into tiles…');
    const m = await toMaps(await mono(buf, 22050)); if (want !== me) return;
    if (m.maps.hard.length < 8 || (s.yt && !m.pattern)) throw new Error('quiet');
    cur = { s, buf, maps: m.maps, pattern: m.pattern };
    say('songMsg'); levels(); $('play').disabled = false;
    if (file) { try { await db('readwrite', (t) => t.put(file, s.id)); } catch { if (want === me) say('songMsg', 'You can play it now, but there was no room to keep the file for next time.'); return; } }
    S.songs = [s, ...S.songs.filter((q) => q.id !== s.id)]; save(); if (want === me) $('forget').hidden = s.id === 'demo';
  } catch (e) {
    if (want !== me) return; console.warn(e);
    say('songMsg', { format: 'This file cannot be played here. Try an MP3 or M4A file.', long: 'This file is over 15 minutes long. Pick a shorter one.', quiet: 'No clear notes were heard in this one. Try another song.', gone: 'The file is no longer on this device. Open it again.' }[e.message] || trouble(e));
  }
}
function levels() { document.querySelectorAll('#levels button').forEach((b) => { const l = b.dataset.l, best = cur && S.best[cur.s.id + '/' + l]; b.setAttribute('aria-checked', l === level); b.lastChild.textContent = best ? 'Best ' + best.toLocaleString('en') : cur && cur.maps && !cur.s.yt ? cur.maps[l].length + ' tiles' : ''; b.onclick = () => { level = S.level = l; save(); levels(); }; }); }
const timing = () => ($('off').textContent = (S.offset > 0 ? '+' : '') + S.offset + ' ms');
const nudge = (d) => { S.offset = Math.max(-400, Math.min(400, S.offset + d)); save(); timing(); };
$('offLess').onclick = () => nudge(-10); $('offMore').onclick = () => nudge(10);
$('forget').onclick = async () => { const s = cur.s, b = $('forget'); if (b.textContent === 'Remove') { b.textContent = 'Tap again to remove'; setTimeout(() => (b.textContent = 'Remove'), 2500); return; } b.textContent = 'Remove'; S.songs = S.songs.filter((q) => q.id !== s.id); for (const l in LV) delete S.best[s.id + '/' + l]; save(); if (s.file) await db('readwrite', (t) => t.delete(s.id)).catch(() => {}); home(); };

// ---- play and the result
function play() { if (!cur || !cur.maps) return; go('game'); if (cur.s.yt) return playTube(); startGame({ hue: hueOf(cur.s), buffer: cur.buf, notes: cur.maps[level], level, offset: S.offset / 1000, onEnd: result }).catch(() => { stopGame(); go('song'); say('songMsg', 'The sound could not start. Tap Play again.'); }); }
function playTube() {
  const { s, pattern } = cur, per = s.url ? pattern.per : 0;
  startTube({ id: s.yt, level, hue: hueOf(s), known: !!s.beat, onEnd: result, make: (dur) => spread(pattern, level, s.beat, s.from, dur - 1.5), from: () => (s.from > 6 ? s.from - 4 : 0),
    fit: (taps) => { const f = tapFit(taps, per); if (!f) return false; s.beat = f; s.from = taps[0] - 0.1; save(); return true; },
    onError: (e) => { stopGame(); go('song'); const shut = e === 100 || e === 101 || e === 150 || e === 153;
      if (shut && s.alts && s.alts.length) { s.yt = s.alts.shift(); delete s.beat; save(); say('songMsg', 'That video may not be played here. Another one is ready: press Play.'); $('rebeat').hidden = true; return; }
      if (shut) { needVideo(s, 'This video may not be played outside YouTube. Choose another one, such as a lyrics video.'); return; } say('songMsg', e === 'nobeat' ? 'The video ended before the beat was found. Press Play to try again.' : 'YouTube did not load. Check the connection and try again.'); } });
}
$('rebeat').onclick = () => { delete cur.s.beat; save(); play(); };
$('ytSearch').onclick = () => { const s = cur.s; S.pending = { song: s, at: Date.now() }; save(); };   // a video shared to Keyfall next belongs to this song
$('wholeBox').onsubmit = (e) => { e.preventDefault(); const id = tubeId($('yt').value); if (id) findTube(id, cur.s); else say('songMsg', 'That is not a link to one YouTube video.'); };
$('play').onclick = $('again').onclick = $('again1').onclick = play; $('pause').onclick = pauseGame; $('resume').onclick = resumeGame; $('quit').onclick = $('done').onclick = home;
function result(r) {
  if (r.tube) { cur.s.beat = mend(cur.s.beat, r.hits); save(); } $('rebeat').hidden = !cur.s.beat;
  const k = cur.s.id + '/' + level, old = S.best[k] || 0, all = r.tally[3] === 0, n = STARS.filter((x) => r.share >= x).length;
  if (r.score > old) { S.best[k] = r.score; save(); }
  $('endSong').textContent = `${cur.s.title}, ${LV[level]}`; $('endScore').textContent = r.score.toLocaleString('en');
  $('stars').replaceChildren(...[0, 1, 2].map((i) => { const e = document.createElement('i'); if (i < n) e.className = 'on'; return e; })); $('stars').setAttribute('aria-label', n + ' of 3 stars');
  $('best').textContent = all ? 'Every tile hit!' : r.score > old ? (old ? 'New best score' : '') : 'Best ' + old.toLocaleString('en');
  $('tally').replaceChildren(...['Perfect', 'Great', 'Good', 'Missed'].map((t, i) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = t; b.textContent = r.tally[i]; d.append(a, b); return d; }));
  const e = [...r.errs].sort((a, b) => a - b), mid = e.length ? Math.round(e[e.length >> 1] * 1000) : 0, show = !r.tube && e.length >= 15 && Math.abs(mid) >= 20;   // always early or late = the sound's delay, not the player
  $('late').hidden = !show; if (show) { $('late').firstElementChild.textContent = `Your taps were usually ${Math.abs(mid)} ms ${mid > 0 ? 'late' : 'early'}.`; $('late').lastElementChild.onclick = () => { nudge(mid); $('late').hidden = true; }; }
  go('end'); if (ctx) ctx.suspend(); fresh();
}

// ---- installing, new versions, and links shared from Spotify
let ask = null; const inApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone, ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; $('install').hidden = false; }); addEventListener('appinstalled', () => ($('install').hidden = true));
if (ios && !inApp) $('install').hidden = false;
$('install').onclick = () => { if (ask) { ask.prompt(); ask = null; $('install').hidden = true; return; } $('how').querySelector('ol').replaceChildren(...['Open this page in Safari.', 'Tap the Share button.', 'Choose Add to Home Screen, then Add.'].map((t) => { const l = document.createElement('li'); l.textContent = t; return l; })); $('how').showModal(); };
$('about').onclick = () => $('info').showModal(); $('info').querySelector('button').onclick = () => $('info').close();
$('how').querySelector('button').onclick = () => $('how').close();
let newer = false; const fresh = () => { if (newer && (at() === 'home' || at() === 'end')) { if (at() === 'home' && !$('q').value) location.reload(); } };
if ('serviceWorker' in navigator) { const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { newer = true; fresh(); } }); navigator.serviceWorker.register('sw.js'); }
songsList();
{ const p = new URLSearchParams(location.search), t = ['url', 'text', 'title'].map((k) => p.get(k) || '').find((v) => v); history.replaceState(null, '', location.pathname); if (t) { $('q').value = (t.match(/https?:\/\/\S+/) || [t])[0]; $('find').requestSubmit(); } }
