# #253: the first minute's frame times, main vs this branch, with the moments marked (first card, briefing,
# click to start, first step, collapse, creature appears) and what was built after the click.
# From tools/perf-t253.mjs's perf-before/after.json. Run: python3 tools/plot-t253.py
import json
from PIL import Image, ImageDraw, ImageFont

D = '.ballast/media/t253'
BG, INK, DIM, GRID = (16, 14, 38), (216, 228, 255), (120, 124, 170), (40, 38, 78)
COL = {'before': (232, 120, 72), 'after': (110, 200, 230)}
MARK = (122, 32, 24)
try:
    F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 16)
    FS = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 13)
    FB = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20)
except OSError:
    F = FS = FB = ImageFont.load_default()
runs = {l: json.load(open(f'{D}/perf-{l}.json')) for l in ('before', 'after')}
W, L, R, T, PH, GAP = 1500, 90, 30, 80, 270, 120
H = T + 2 * PH + GAP + 150
img = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(img)
d.text((L, 22), 'The first minute: time per frame from "Click to start" (software GL: every frame is slow; look at the spikes)', font=FB, fill=INK)
ymax = 6500
for i, label in enumerate(('before', 'after')):
    r, top, col = runs[label], T + i * (PH + GAP), COL[label]
    marks = {n: t for t, n in r['marks']}
    t0 = marks['click to start'] - 1000
    frames = [(t - t0, ms) for t, ms, *_ in r['frames'] if t >= t0]
    tmax = 75000
    x = lambda t: L + min(t, tmax) / tmax * (W - L - R)
    y = lambda ms: top + PH - min(ms, ymax) / ymax * PH
    for ms in range(0, ymax + 1, 1000):
        d.line([(L, y(ms)), (W - R, y(ms))], fill=GRID); d.text((L - 8, y(ms)), f'{ms / 1000:.0f} s' if ms else '0', font=FS, fill=DIM, anchor='rm')
    for n in ('click to start', 'collapse', 'walk to pump room', 'creature appears'):
        if n in marks:
            xx = x(marks[n] - t0); d.line([(xx, top), (xx, top + PH)], fill=MARK, width=2)
            d.text((xx + 4, top + 4), {'walk to pump room': 'into the pump room', 'click to start': 'click to start + first step'}.get(n, n), font=FS, fill=(220, 120, 110))
    d.line([(x(t), y(ms)) for t, ms in frames], fill=col, width=3)
    s = r['summary']
    built = s['whole first minute after the click']
    name = 'Before (main today, with #257\'s one-frame warm-up at load)' if label == 'before' else 'After: all built behind the premise cards'
    d.text((L, top - 26), name, font=F, fill=col)
    d.text((W - R, top - 26), f"after the click: {built['newShaders']} shaders compiled, {built['newTextures']} textures and {built['newGeometries']} meshes uploaded · worst frame {built['worst']:,.0f} ms", font=F, fill=col, anchor='ra')
    d.line([(L, top + PH), (W - R, top + PH)], fill=DIM)
yy = T + 2 * PH + GAP + 10
rows = [('first step (3 s from the click)', 'First step'), ('stair collapse (3 s)', 'Stair collapse'), ('creature first appears (3 s)', 'Creature first appears')]
d.text((L, yy), 'Worst frame (typical frame) · builds in that moment', font=F, fill=DIM)
for j, (k, n) in enumerate(rows):
    b, a = runs['before']['summary'].get(k), runs['after']['summary'].get(k)
    fmt = lambda s: f"{s['worst']:,.0f} ms ({s['median']:,.0f}) · {s['newShaders']} shaders, {s['newGeometries']} meshes" if s else 'n/a'
    d.text((L, yy + 26 + j * 24), n, font=F, fill=INK)
    d.text((L + 260, yy + 26 + j * 24), 'before ' + fmt(b), font=F, fill=COL['before'])
    d.text((L + 800, yy + 26 + j * 24), 'after ' + fmt(a), font=F, fill=COL['after'])
img.save(f'{D}/t253-first-minute-before-after.png')
print('saved')
