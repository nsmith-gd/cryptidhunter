#!/usr/bin/env python3
"""#415 Contact sheets from capture-t415 stills.

  python3 tools/sheet-t415.py <beforeDir> <afterDir> <outDir>

sheet-before-after.jpg: one row per look spot; before at 3:30 / 7:00 / 7:40 PM, then after at the same times.
sheet-evening-after.jpg: the after set through the whole evening (3:30, 6:00, 7:00, 7:40, 8:15 PM).
"""
import sys, os
from PIL import Image, ImageDraw

SPOTS = ['trailhead', 'trail', 'ridgegap', 'meadow', 'overlook', 'shore', 'glade', 'sedge', 'ridgeopening', 'stream', 'den']
W, H, LAB, TOP = 384, 216, 92, 22
bdir, adir, out = sys.argv[1:4]
os.makedirs(out, exist_ok=True)

def sheet(cols, name):
    S = Image.new('RGB', (LAB + W * len(cols), TOP + H * len(SPOTS)), (12, 11, 30))
    d = ImageDraw.Draw(S)
    for j, (lab, _, _) in enumerate(cols): d.text((LAB + j * W + 6, 5), lab, fill=(224, 220, 208))
    for i, spot in enumerate(SPOTS):
        d.text((6, TOP + i * H + H // 2 - 6), spot, fill=(224, 220, 208))
        for j, (_, folder, f) in enumerate(cols):
            p = os.path.join(folder, f.format(spot=spot))
            if os.path.exists(p): S.paste(Image.open(p).convert('RGB').resize((W, H), Image.NEAREST), (LAB + j * W, TOP + i * H))
    S.save(os.path.join(out, name), quality=86)

T = [('3:30 PM', '1530'), ('7:00 PM', '1900'), ('7:40 PM', '1940')]
sheet([(f'BEFORE {l}', bdir, 'before-{spot}-' + t + '.jpg') for l, t in T] + [(f'AFTER {l}', adir, 'after-{spot}-' + t + '.jpg') for l, t in T], 'sheet-before-after.jpg')
E = [('3:30 PM', '1530'), ('6:00 PM', '1800'), ('7:00 PM', '1900'), ('7:40 PM', '1940'), ('8:15 PM', '2015')]
sheet([(f'AFTER {l}', adir, 'after-{spot}-' + t + '.jpg') for l, t in E], 'sheet-evening-after.jpg')
sheet([(f'BEFORE {l}', bdir, 'before-{spot}-' + t + '.jpg') for l, t in E], 'sheet-evening-before.jpg')
