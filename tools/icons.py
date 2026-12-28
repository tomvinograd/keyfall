# Draws the app icons. python tools/icons.py
from PIL import Image, ImageDraw
from pathlib import Path
S = 2048; A, B, C = (255, 106, 77), (255, 182, 72), (47, 183, 168); w = S // 4
mix = lambda a, b, t: tuple(round(x + (y - x) * t) for x, y in zip(a, b))
im = Image.new('RGB', (64, 64)); im.putdata([mix(A, B, t * 2) if t < .5 else mix(B, C, t * 2 - 1) for t in ((x + y) / 126 for y in range(64) for x in range(64))]); im = im.resize((S, S), Image.BICUBIC); d = ImageDraw.Draw(im)
d.rectangle([0, 1430, S, 1500], fill='#ffffff')
for c, y in ((0, 330), (1, 1200), (2, 760), (3, 100)): d.rounded_rectangle([c * w + 26, y, (c + 1) * w - 26, y + 530], 80, fill='#0a0e16')
out = Path(__file__).parent.parent / 'docs'
for n, s in (('icon-512', 512), ('icon-192', 192), ('apple-touch-icon', 180)): im.resize((s, s), Image.LANCZOS).save(out / f'{n}.png')
