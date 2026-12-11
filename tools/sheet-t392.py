# #392 Tile the turnaround captures into one sheet per species: python3 tools/sheet-t392.py <dir> <tag>
#   reads <tag>-turn-<sp>-<0|90|180|270>.png, writes <tag>-turnaround-<sp>.png (2 x 2, labelled), then removes the singles.
import sys, os
from PIL import Image, ImageDraw
d, tag = sys.argv[1], sys.argv[2]
NAMES = {'maple': 'SUGAR MAPLE', 'oak': 'RED OAK', 'beech': 'AMERICAN BEECH', 'aspen': 'TREMBLING ASPEN', 'birch': 'WHITE BIRCH'}
for sp, name in NAMES.items():
    fs = [os.path.join(d, f'{tag}-turn-{sp}-{a}.png') for a in (0, 90, 180, 270)]
    if not all(os.path.exists(f) for f in fs): continue
    ims = [Image.open(f).convert('RGB') for f in fs]
    W, H = ims[0].size
    ims = [im.crop((W // 2 - 480, H // 2 - 270, W // 2 + 480, H // 2 + 270)) for im in ims]   # the 960 x 540 render, 1:1
    w2, h2 = 960, 540
    sheet = Image.new('RGB', (w2 * 2, h2 * 2 + 28), (12, 11, 30))
    dr = ImageDraw.Draw(sheet)
    for i, (im, a) in enumerate(zip(ims, (0, 90, 180, 270))):
        x, y = (i % 2) * w2, 28 + (i // 2) * h2
        sheet.paste(im, (x, y))
        dr.text((x + 8, y + 6), f'{a} deg', fill=(224, 220, 208))
    dr.text((8, 8), f'{name} ({tag}) - turnaround under the 3:30 PM sun, 1.75 m hiker for scale', fill=(224, 220, 208))
    sheet.save(os.path.join(d, f'{tag}-turnaround-{sp}.png'))
    for f in fs: os.remove(f)
    print('sheet', sp)
