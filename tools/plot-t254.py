# #254: loudness of what the game outputs (master bus, dB RMS every 100 ms) on the title and through the
# story cards into the tunnel, with the moments marked. From tools/capture-t254.mjs's t254-loudness.json.
# Run: python3 tools/plot-t254.py
import json
from PIL import Image, ImageDraw, ImageFont
D = '.ballast/media/t254'
BG, INK, DIM, GRID, LINE, MARK = (16, 14, 38), (216, 228, 255), (120, 124, 170), (40, 38, 78), (110, 200, 230), (200, 90, 70)
try:
    F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 15)
    FS = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 12)
    FB = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 19)
except OSError:
    F = FS = FB = ImageFont.load_default()
r = json.load(open(f'{D}/t254-loudness.json'))
W, L, R, T, PH, GAP = 1500, 80, 30, 70, 250, 110
img = Image.new('RGB', (W, T + 2 * PH + GAP + 50), BG); d = ImageDraw.Draw(img)
d.text((L, 20), 'What you hear: loudness of the game\'s output (dB), title screen and story cards into the tunnel', font=FB, fill=INK)
for i, (key, name) in enumerate((('title', 'Title screen: silent until the first key, then the bed; Settings -> Music 0 silences it'), ('cards', 'Story cards (page turns), briefing, "Click to start": the bed crossfades into the tunnel over 2 s'))):
    run, top = r[key], T + i * (PH + GAP)
    tmax = max(t for t, _ in run['loud'])
    x = lambda t: L + t / tmax * (W - L - R)
    y = lambda db: top + PH - (max(-70, min(-10, db)) + 70) / 60 * PH
    for db in range(-70, -9, 10):
        d.line([(L, y(db)), (W - R, y(db))], fill=GRID); d.text((L - 6, y(db)), f'{db}', font=FS, fill=DIM, anchor='rm')
    for t, n in run['marks']:
        d.line([(x(t), top), (x(t), top + PH)], fill=MARK, width=2); d.text((x(t) + 4, top + 4 + 14 * (run['marks'].index([t, n]) % 2)), n, font=FS, fill=(230, 140, 120))
    d.line([(x(t), y(db)) for t, db in run['loud']], fill=LINE, width=2)
    d.text((L, top - 24), name, font=F, fill=LINE)
    d.line([(L, top + PH), (W - R, top + PH)], fill=DIM)
    d.text((W - R, top + PH + 6), 'seconds', font=FS, fill=DIM, anchor='ra')
img.save(f'{D}/t254-loudness.png'); print('saved')
