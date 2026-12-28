// The YouTube player (its official one). It stays in full view above the tiles; nothing is drawn over it.
'use strict';
const TV = { p: null, id: '', state: -1, on: null };
const tubeCode = () => (TV.code ||= new Promise((ok, no) => { if (window.YT && YT.Player) return ok(); window.onYouTubeIframeAPIReady = ok; const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { TV.code = null; no(new Error('youtube')); }; document.head.append(s); setTimeout(() => { if (!(window.YT && YT.Player)) { TV.code = null; no(new Error('youtube')); } }, 15000); }));
async function tubeOpen(id, on) {
  tubeShut(); const me = (TV.key = {}); TV.id = id; TV.on = on; TV.state = -1; await tubeCode(); if (TV.key !== me) return;
  const d = document.createElement('div'); document.getElementById('tv').replaceChildren(d);
  TV.p = new YT.Player(d, { width: '100%', height: '100%', videoId: id, host: 'https://www.youtube-nocookie.com', playerVars: { playsinline: 1, controls: 1, fs: 0, rel: 0, disablekb: 1 }, events: {
    onReady: () => { if (TV.key === me) { TV.ready = true; on('ready'); } }, onError: (e) => TV.key === me && on('error', e.data), onStateChange: (e) => { if (TV.key === me) { TV.state = e.data; on('state', e.data); } } } });
}
function tubeShut() { TV.key = null; TV.ready = false; if (TV.p) { try { TV.p.destroy(); } catch {} TV.p = null; } document.getElementById('tv').replaceChildren(); }
const tubeTime = () => (TV.ready && TV.p.getCurrentTime ? TV.p.getCurrentTime() : 0);
