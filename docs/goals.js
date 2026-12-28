// Goals: for each song and level the stars, and two medals: every tile hit, and every tile Perfect.
'use strict';
// S.won: { 'song/level': [stars, medal] }, medal 1 = every tile hit, 2 = all of them Perfect
function wonNow(key, stars, tally) {   // after a whole song; tells the medal that is new
  const all = tally.reduce((a, b) => a + b, 0), medal = !all || tally[3] ? 0 : tally[0] === all ? 2 : 1, [s, m] = (S.won || {})[key] || [0, 0]; S.won = { ...S.won, [key]: [Math.max(s, stars), Math.max(m, medal)] }; save(); return medal > m ? medal : 0;
}
function markOf(key) {   // what was reached, as one small sign
  const e = document.createElement('span'), w = (S.won || {})[key]; e.className = 'mark'; if (w && w[1]) { e.textContent = w[1] > 1 ? 'Perfect' : 'All hit'; e.classList.add(w[1] > 1 ? 'gold' : 'full'); return e; }
  if (w) { e.setAttribute('role', 'img'); e.setAttribute('aria-label', w[0] + ' of 3 stars'); for (let i = 0; i < 3; i++) { const s = document.createElement('i'); if (i < w[0]) s.className = 'on'; e.append(s); } return e; }
  e.textContent = S.best[key] ? 'played' : ''; return e;   // a score from before there were goals
}
function goalsList() {
  const cells = S.songs.flatMap((s) => SCALES.map((l) => ((S.won || {})[s.id + '/' + l] || [0, 0])[1])), n = (m) => cells.filter((v) => v >= m).length; $('goalFull').textContent = `${n(1)} of ${cells.length}`; $('goalGold').textContent = `${n(2)} of ${cells.length}`;
  $('goalRows').replaceChildren(...S.songs.map((s) => { const l = document.createElement('li'), b = document.createElement('button'), t = document.createElement('b'), g = document.createElement('span'); t.textContent = s.title; t.dir = 'auto'; g.className = 'four'; g.append(...SCALES.map((v) => { const c = document.createElement('span'), h = document.createElement('small'); h.textContent = LV[v]; const m = markOf(s.id + '/' + v); if (!m.childNodes.length) m.textContent = '–'; c.append(h, m); return c; })); b.append(t, g); b.onclick = () => openSong(s); l.append(b); return l; }));
}
$('toGoals').onclick = () => { go('goals'); goalsList(); };
