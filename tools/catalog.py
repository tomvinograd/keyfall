# Builds docs/songs.txt: songs with their YouTube video, from Wikidata (CC0, free to use). python tools/catalog.py [folder for the raw answers]
# One line a song, best known first: title <tab> Hebrew title <tab> artists <tab> Hebrew artists <tab> YouTube ids (up to 3)
import csv, io, sys, time, urllib.parse, urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

def ask(q):
    for wait in (5, 15, 30, 0):
        try:
            r = urllib.request.Request('https://query.wikidata.org/sparql', urllib.parse.urlencode({'query': q}).encode(), {'Accept': 'text/csv', 'User-Agent': 'Mozilla/5.0 (compatible; song-catalog/1.0)'})
            t = urllib.request.urlopen(r, timeout=65).read().decode('utf8')
            if 'java.' in t[-3000:]: raise OSError('cut short')
            return list(csv.reader(io.StringIO(t)))[1:]
        except OSError as e:
            if not wait: raise
            time.sleep(wait)

qid = lambda u: u.rsplit('/', 1)[1]
raw = Path(sys.argv[1]) / 'main.csv' if len(sys.argv) > 1 else None
rows = list(csv.reader(raw.open(encoding='utf8')))[1:] if raw and raw.exists() else ask('SELECT DISTINCT ?s ?y ?a ?n WHERE { ?s wdt:P1651 ?y; wdt:P175 ?a; wikibase:sitelinks ?n }')
songs = {}
for s, y, a, n in rows:
    o = songs.setdefault(qid(s), {'y': [], 'a': [], 'n': int(n)})
    if len(y) == 11 and y not in o['y']: o['y'].append(y)
    if '/Q' in a and qid(a) not in o['a']: o['a'].append(qid(a))
KEEP = 'Q134556 Q105543609 Q7366 Q55850593 Q193977 Q7302866 Q55850643 Q64100970 Q20871935 Q115669410 Q2254667 Q3302947 Q108352496 Q2894096 Q106805967 Q503354 Q59847891 Q155171 Q11315714 Q677466 Q63481999 Q8053529 Q106042566 Q63141557 Q499042 Q108560800 Q728121 Q6128115 Q24887304 Q78331840'   # single, song, music video...; not films, albums, TV
real = {qid(r[0]) for r in ask('SELECT DISTINCT ?s WHERE { VALUES ?t { ' + ' '.join('wd:' + k for k in KEEP.split()) + ' } ?s wdt:P1651 ?y; wdt:P31 ?t }')}
songs = {s: o for s, o in songs.items() if s in real}
ids = sorted(set(songs) | {a for o in songs.values() for a in o['a']})
packs = [ids[i:i + 1500] for i in range(0, len(ids), 1500)]
name = defaultdict(dict)
def names(p):
    v = ' '.join('wd:' + i for i in p)
    return ask(f"SELECT ?i ?l ?g WHERE {{ VALUES ?i {{ {v} }} ?i rdfs:label ?l. BIND(LANG(?l) AS ?g) FILTER(?g IN ('en','mul','he')) }}")
with ThreadPoolExecutor(4) as ex:
    for k, r in enumerate(ex.map(names, packs)):
        for i, l, g in r: name[qid(i)][g] = ' '.join(l.split())
out, seen = [], set()
for s, o in sorted(songs.items(), key=lambda x: -x[1]['n']):
    N = name[s]; t = N.get('en') or N.get('mul') or N.get('he')
    A = [name[a] for a in o['a'][:3]]; a = ', '.join(x for x in (n.get('en') or n.get('mul') or n.get('he') for n in A) if x)
    if not t or not a or not o['y'] or (t.lower(), a.lower()) in seen: continue
    seen.add((t.lower(), a.lower())); he = N.get('he', ''); ahe = ', '.join(n['he'] for n in A if n.get('he'))
    out.append('\t'.join((t, he if he != t else '', a, ahe if ahe != a else '', ' '.join(o['y'][:3]))))
p = Path(__file__).parent.parent / 'docs' / 'songs.txt'
p.write_text('\n'.join(out) + '\n', encoding='utf8', newline='\n')
print(len(out), 'songs,', p.stat().st_size, 'bytes,', sum(1 for l in out if any('\u0590' <= c <= '\u05ff' for c in l)), 'with Hebrew')
