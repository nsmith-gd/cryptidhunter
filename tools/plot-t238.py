# #238: the before/after frame-time graph of pressing F ten times, and the table of draw calls and fps at
# the entrance, the mid junction and the exit ladder, from tools/perf-t238.mjs's perf-before/after.json.
# Run: python3 tools/plot-t238.py
import json
from PIL import Image, ImageDraw, ImageFont

D = '.ballast/media/t238'
BG, INK, DIM, GRID = (16, 14, 38), (216, 228, 255), (120, 124, 170), (40, 38, 78)
BEFORE, AFTER, PRESS = (232, 120, 72), (110, 200, 230), (122, 32, 24)
try:
    F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 18)
    FS = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 14)
    FB = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20)
except OSError:
    F = FS = FB = ImageFont.load_default()
runs = {l: json.load(open(f'{D}/perf-{l}.json')) for l in ('before', 'after')}

# Graph: one panel per build, same scales; frame time against time, red ticks where F was pressed.
W, H, L, R, T, PH, GAP = 1400, 760, 90, 40, 70, 280, 70
img = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(img)
d.text((L, 20), 'Pressing F ten times: time per frame (software GL, so every frame is slow; look at the spikes)', font=FB, fill=INK)
ymax, tmax = 4500, max(r['ftest']['ft'][-1][0] for r in runs.values()) + 300
for i, (label, col) in enumerate((('before', BEFORE), ('after', AFTER))):
    r, top = runs[label], T + i * (PH + GAP)
    y = lambda ms: top + PH - ms / ymax * PH
    x = lambda t: L + t / tmax * (W - L - R)
    for ms in range(0, ymax + 1, 1000):
        d.line([(L, y(ms)), (W - R, y(ms))], fill=GRID); d.text((L - 10, y(ms)), f'{ms / 1000:.0f} s' if ms else '0', font=FS, fill=DIM, anchor='rm')
    for p in r['ftest']['presses']:
        d.line([(x(p), top), (x(p), top + PH)], fill=PRESS, width=2)
    pts = [(x(t), y(ms)) for t, ms in r['ftest']['ft']]
    d.line(pts, fill=col, width=3)
    worst = max(ms for _, ms in r['ftest']['ft'])
    name = 'Before (main): turning the light off adds or removes a light, so every material recompiles' if label == 'before' else 'After: the light stays in the scene at intensity 0, so nothing recompiles'
    d.text((L, top - 26), name, font=F, fill=col)
    d.text((W - R, top + 4), f'worst frame {worst:,.0f} ms', font=F, fill=col, anchor='ra')
    d.line([(L, top + PH), (W - R, top + PH)], fill=DIM)
d.text((L, H - 30), 'red lines: F pressed (400 ms apart; in "before" the presses wait behind the freeze)    x: seconds since the first frame', font=FS, fill=DIM)
img.save(f'{D}/t238-f-presses-before-after.png')

# Table: draw calls, triangles, fps and frame time at three places, before and after.
rows = [('entrance', 'Entrance (foot of the stair)'), ('mid junction', 'Mid junction (Heron)'), ('exit ladder', 'Alternate exit (ladder)')]
cols = ['Place', 'Draw calls', 'Triangles', 'Frame ms', 'fps', 'Lights (live shadows)']
W2, RH, X = 1400, 44, [40, 420, 620, 820, 1010, 1160]
img = Image.new('RGB', (W2, 120 + RH * (len(rows) * 2 + 1) + 90), BG); d = ImageDraw.Draw(img)
d.text((40, 24), 'Level 1: draw calls and speed at three places, before vs after #238', font=FB, fill=INK)
y0 = 80
for c, x in zip(cols, X): d.text((x, y0), c, font=F, fill=DIM)
yy = y0 + RH
for key, name in rows:
    for label, col in (('before', BEFORE), ('after', AFTER)):
        s = runs[label]['table'][key]
        vals = [f'{name} - {label}', f'{s["calls"]}', f'{s["tris"] / 1000:.0f}k', f'{s["avgMs"]:.0f}', f'{s["fps"]:.1f}', f'{s["lights"]} ({s["shadows"]})']
        for v, x in zip(vals, X): d.text((x, yy), v, font=F, fill=col if x == X[0] else INK)
        yy += RH
    d.line([(40, yy - 8), (W2 - 40, yy - 8)], fill=GRID)
c = runs['after'].get('costs') or {}
if c:
    d.text((40, yy + 10), f'Post cost at the junction (after): full {c["full"]["avgMs"]:.0f} ms, fog off {c["no fog"]["avgMs"]:.0f} ms, post off {c["no post"]["avgMs"]:.0f} ms. Fog is free; the post chain is ~{c["full"]["avgMs"] - c["no post"]["avgMs"]:.0f} ms (was ~90).', font=FS, fill=DIM)
d.text((40, yy + 34), 'Measured in software GL (SwiftShader, 960x540 window, 540-row picture): absolute fps is far below a real GPU; compare before against after.', font=FS, fill=DIM)
img.save(f'{D}/t238-perf-table.png')
print('saved')
