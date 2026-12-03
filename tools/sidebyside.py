#!/usr/bin/env python3
"""Side-by-side sheet (#180): a capture next to a reference at the same height, labelled.

  python3 tools/sidebyside.py <capture.png> <reference> <out.png> [--height 540] [--labels "Ours,Reference"]

The capture keeps crisp pixels (nearest-neighbour); the reference is resized smoothly. Both are
fitted to the same height and laid side by side on a night-floor (#0c0b1e) ground.
"""
import argparse
from PIL import Image, ImageDraw

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('capture'); ap.add_argument('reference'); ap.add_argument('out')
    ap.add_argument('--height', type=int, default=540); ap.add_argument('--labels', default='Ours,Reference')
    a = ap.parse_args()
    H, gap, bar = a.height, 8, 22
    cap = Image.open(a.capture).convert('RGB'); ref = Image.open(a.reference).convert('RGB')
    cap = cap.resize((round(cap.width * H / cap.height), H), Image.NEAREST)
    ref = ref.resize((round(ref.width * H / ref.height), H), Image.LANCZOS)
    sheet = Image.new('RGB', (cap.width + ref.width + gap * 3, H + bar + gap * 2), (12, 11, 30))
    sheet.paste(cap, (gap, bar + gap)); sheet.paste(ref, (cap.width + gap * 2, bar + gap))
    d = ImageDraw.Draw(sheet); l1, l2 = (a.labels.split(',') + ['', ''])[:2]
    d.text((gap, 5), l1.strip(), fill=(224, 220, 208)); d.text((cap.width + gap * 2, 5), l2.strip(), fill=(224, 220, 208))
    sheet.save(a.out)
    print(a.out, sheet.size)

if __name__ == '__main__':
    main()
