# Draws the app icons. python tools/icons.py
from PIL import Image, ImageDraw
from pathlib import Path
S = 2048; im = Image.new('RGB', (S, S), '#f3ecdf'); d = ImageDraw.Draw(im); w = S // 4
for c in (1, 2, 3): d.rectangle([c * w - 5, 0, c * w + 5, S], fill='#d5c9b6')
d.rectangle([0, 1430, S, 1500], fill='#c22f38')
for c, y in ((0, 330), (1, 1200), (2, 760), (3, 100)): d.rounded_rectangle([c * w + 26, y, (c + 1) * w - 26, y + 530], 46, fill='#17120f')
out = Path(__file__).parent.parent / 'docs'
for n, s in (('icon-512', 512), ('icon-192', 192), ('apple-touch-icon', 180)): im.resize((s, s), Image.LANCZOS).save(out / f'{n}.png')
