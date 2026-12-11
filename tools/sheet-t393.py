# #393 Before/after sheets: for each view, the before and after stills side by side (centre 960x540 crop, labelled).
import sys, os
from PIL import Image, ImageDraw
d = sys.argv[1] if len(sys.argv) > 1 else '.ballast/media/t393'
for v in ['glade', 'sedge', 'ridgeopening']:
    a, b = f'{d}/before-{v}.png', f'{d}/after-{v}.png'
    if not (os.path.exists(a) and os.path.exists(b)): continue
    sheet = Image.new('RGB', (1920 + 8, 540 + 28), (20, 20, 20))
    for i, (p, lab) in enumerate([(a, 'before'), (b, 'after')]):
        im = Image.open(p).convert('RGB'); w, h = im.size
        sheet.paste(im.crop(((w - 960) // 2, (h - 540) // 2 + 60, (w + 960) // 2, (h + 540) // 2 + 60)), (i * 968, 28))
        ImageDraw.Draw(sheet).text((i * 968 + 8, 8), f'{v} - {lab}', fill=(240, 200, 90))
    sheet.save(f'{d}/beforeafter-{v}.png')
    print('sheet', v)
