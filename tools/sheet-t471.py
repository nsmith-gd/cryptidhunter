#!/usr/bin/env python3
"""#471 A 2x2 sheet of the four lookout deck look spots (N, E / S, W).

  python3 tools/sheet-t471.py <dir> <prefix> <out.png>
"""
import sys, os
from PIL import Image, ImageDraw

d, prefix, out = sys.argv[1:4]
W, H, TOP = 640, 360, 22
S = Image.new('RGB', (W * 2, (H + TOP) * 2), (12, 11, 30))
g = ImageDraw.Draw(S)
for i, (spot, lab) in enumerate([('decknorth', 'N'), ('deckeast', 'E'), ('decksouth', 'S'), ('deckwest', 'W')]):
    x, y = (i % 2) * W, (i // 2) * (H + TOP)
    g.text((x + 6, y + 5), f'{prefix.upper()} - Lookout deck {lab} - 7:16 PM', fill=(224, 220, 208))
    p = os.path.join(d, f'{prefix}-{spot}.png')
    if os.path.exists(p): S.paste(Image.open(p).convert('RGB').resize((W, H), Image.NEAREST), (x, y + TOP))
S.save(out)
