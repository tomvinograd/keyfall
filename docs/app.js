// Finding songs, keeping them, and moving between the screens. Playing itself is in game.js.
'use strict';
const VERSION = 3, $ = (id) => document.getElementById(id), LV = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
$('ver').textContent = 'Version ' + VERSION;

// ---- kept on this device: the list of songs, best scores, timing (localStorage) and music files (IndexedDB)
const DEMO = { id: 'demo', title: 'First Keys', artist: 'Comes with the game' };
let S = { songs: [DEMO], best: {}, offset: 0, level: 'easy' };
try { S = { ...S, ...JSON.parse(localStorage.getItem('keyfall') || '{}') }; } catch {}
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

let asked = 0;
const tubeId = (t) => (t.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:\S*?&)?v=|shorts\/|embed\/|live\/|v\/))([\w-]{11})/i) || [])[1];
async function find(text) {
  text = text.trim(); if (!text) { $('q').focus(); return; }
  if (tubeId(text)) return findTube(tubeId(text)); if (/youtu\.?be/i.test(text) && /https?:/.test(text)) { asked++; say('homeMsg', 'This YouTube link is not one video. Open the song, then Share, Copy link.'); return; }
  const me = ++asked, link = text.match(/(https?:\/\/\S*(?:spotify\.(?:com|link)|spoti\.fi)\/\S+|spotify:\w+:\w+)/i); let term = text, sp = null;
  if (link) {
    const kind = (link[0].match(/(track|album|playlist|artist|episode|show)[/:]/) || [])[1];
    if (kind && kind !== 'track') { say('homeMsg', `That link is a Spotify ${kind}. Open one song in Spotify, then Share, Copy link.`); return; }
    say('homeMsg', 'Asking Spotify which song this is…');
    try { sp = await json('https://open.spotify.com/oembed?url=' + encodeURIComponent(link[0])); }
    catch (e) { if (me === asked) say('homeMsg', navigator.onLine ? 'Spotify did not recognise this link. Copy it again, or type the song name.' : trouble(e)); return; }
    term = sp.title.replace(/\s*[([](feat|ft|with)\b.*?[)\]]/gi, '').replace(/ - .*(remaster|version|edit|mix|live|mono|stereo).*$/i, '');
  }
  if (me !== asked) return; say('homeMsg', 'Looking for the song…');
  let list; try { list = await search(term); } catch (e) { if (me === asked) say('homeMsg', trouble(e)); return; }
  if (me !== asked) return;
  if (!list.length) { say('homeMsg', `No playable clip found for “${term}”. Try the song name with the artist, or open a music file.`); return; }
  if (sp) {   // the same cover picture = the same release
    const ref = sp.thumbnail_url && (await tiny(sp.thumbnail_url)), far = ref ? await Promise.all(list.map((s) => tiny(s.art.replace('300x300', '60x60')).then((d) => apart(ref, d)))) : [];
    if (me !== asked) return;
    far.length && console.debug('covers', far.map((d) => d.toFixed(0)).join(' ')); list.forEach((s, i) => { s.same = far[i] < 18 && plain(s.title) === plain(term); s.rank = (s.same ? 0 : 2) + (plain(s.title) === plain(term) ? 0 : 1); }); list.sort((a, b) => a.rank - b.rank);
  }
  say('homeMsg'); const sure = list.some((s) => s.same);
  $('none').hidden = true; $('foundMsg').textContent = !sp ? '' : sure ? '' : `Spotify gave only the name, “${term}”. If your song is not here, go back and type the name with the artist.`;
  $('hits').replaceChildren(...list.map((s) => { const { same, rank, ...keep } = s; return row(s, same ? 'Your link' : '', () => openSong(keep)); })); go('found');
}
// a YouTube link: its name leads to Apple's clip, which gives the tempo and the note pattern for the whole video
const cleanName = (t) => t.replace(/[([][^)\]]*(official|video|audio|lyric|remaster|visuali|4k|\bhd\b|\bhq\b|\bmv\b|m\/v|live|clip|קליפ|רשמי|מילים)[^)\]]*[)\]]/gi, ' ').replace(/\s[|｜].*$/, ' ').replace(/\b(official (music )?(video|audio)|lyrics?( video)?)\b|הקליפ הרשמי|קליפ רשמי/gi, ' ').replace(/["“”]/g, '').replace(/\s+/g, ' ').trim();
const madeOf = (id, clip, v) => ({ ...(clip || { title: cleanName(v.title), artist: v.author_name, art: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }), id: 'y' + id, clip: clip ? clip.clip || clip.id : '', yt: id });
async function findTube(id, forSong) {
  const me = ++asked, old = S.songs.find((s) => s.yt === id), box = forSong ? 'songMsg' : 'homeMsg'; if (old) { say(box); openSong(old); return; }
  const wait = !forSong && S.pending && Date.now() - S.pending.at < 30 * 60000 ? S.pending.song : null, clip = forSong || wait;
  say(box, 'Asking YouTube about this video…'); let v;
  try { v = await json(`https://www.youtube.com/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}&format=json`); }
  catch (e) { if (me === asked) say(box, navigator.onLine ? 'YouTube did not open this video for the game. It may be private, or not allowed outside YouTube. Try another video of the song.' : trouble({})); return; }
  if (me !== asked) return; if (clip) { delete S.pending; save(); say(box); openSong(madeOf(id, clip, v)); return; }
  const name = cleanName(v.title), who = v.author_name.replace(/\s*-\s*Topic$|VEVO$|Official$/gi, '').trim(), term = / [-–—] /.test(name) || plain(name).includes(plain(who)) ? name.replace(/ [-–—] /g, ' ') : who + ' ' + name; let list = [];
  say(box, 'Looking for the song…'); try { list = await search(term); if (!list.length && term !== name) list = await search(name); } catch (e) { if (me === asked) say(box, trouble(e)); return; }
  if (me !== asked) return; say(box); const all = ' ' + plain(name.replace(/ [-–—] /g, ' ') + ' ' + who) + ' ', has = (t) => plain(t) && all.includes(' ' + plain(t) + ' '), extra = (s) => s.title.replace(/[([]?(feat|ft|with)\b.*$/i, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w && !v.title.toLowerCase().includes(w)).length,   // words the video does not have: a remix, a live version
    sure = list.filter((s) => has(s.title) && s.artist.split(/,|&/).some(has)).sort((a, b) => extra(a) - extra(b))[0];
  if (sure) { openSong(madeOf(id, sure, v)); return; }
  $('foundMsg').textContent = `For “${v.title}”. Choosing the right song gives the game its tempo.`; $('none').hidden = false; $('none').onclick = () => openSong(madeOf(id, null, v));
  $('hits').replaceChildren(...list.slice(0, 15).map((s) => row(s, '', () => openSong(madeOf(id, s, v))))); if (list.length) go('found'); else openSong(madeOf(id, null, v));
}
$('find').onsubmit = (e) => { e.preventDefault(); $('q').blur(); find($('q').value); };
$('q').addEventListener('focus', () => $('q').select());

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
async function openSong(s, file) {
  const me = (want = Symbol()); cur = { s }; $('q').value = ''; go('song');
  $('title').textContent = s.title; $('artist').textContent = s.artist; $('title').dir = $('artist').dir = 'auto'; $('art').replaceChildren(pic(s)); paint(s);
  $('glow').hidden = !s.art; if (s.art) $('glow').src = s.art; $('apple').hidden = !s.page; if (s.page) $('apple').href = s.page; $('kind').textContent = s.yt ? 'Whole song, from YouTube' : s.url ? '30-second clip' : '';
  $('whole').hidden = !s.url || !!s.yt; $('wholeBox').hidden = true; $('yt').value = ''; $('ytSearch').href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(s.artist + ' ' + s.title); $('rebeat').hidden = !s.beat; $('timing').hidden = !!s.yt;
  $('forget').hidden = s.id === 'demo' || !S.songs.some((q) => q.id === s.id); $('play').disabled = true; $('play').textContent = 'Play'; levels(); timing();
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
    onError: (e) => { stopGame(); go('song'); say('songMsg', e === 'nobeat' ? 'The video ended before the beat was found. Press Play to try again.' : e === 'net' ? 'YouTube did not load. Check the connection and try again.' : e === 100 ? 'This video is gone from YouTube. Remove the song and use another video.' : 'This video may not be played outside YouTube. Remove the song and try another video, such as a lyrics video.'); } });
}
$('rebeat').onclick = () => { delete cur.s.beat; save(); play(); };
$('whole').onclick = () => { $('whole').hidden = true; $('wholeBox').hidden = false; $('wholeBox').scrollIntoView({ block: 'nearest' }); };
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
{ const p = new URLSearchParams(location.search), t = ['url', 'text', 'title'].map((k) => p.get(k) || '').find((v) => v); history.replaceState(null, '', location.pathname); if (t) { $('q').value = (t.match(/https?:\/\/\S+/) || [t])[0]; find($('q').value); } }
