# #273 Plot the level traces from check-t273.mjs: one strip per page, RMS in dB over time, with the marks.
# Run: python3 tools/plot-t273.py <levels.json> <out.png> [title]
import json, sys
from PIL import Image, ImageDraw

data = json.load(open(sys.argv[1]))
legs = [(k, data[k]) for k in ('title', 'tunnel', 'title-back', 'continue') if k in data]
W, STRIP, PAD = 1400, 170, 30
img = Image.new('RGB', (W, PAD + len(legs) * (STRIP + PAD)), (12, 11, 30))
d = ImageDraw.Draw(img)
d.text((10, 8), f"{sys.argv[3] if len(sys.argv) > 3 else ''}: master level (RMS dBFS, -80..0) over time", fill=(216, 228, 255))
for i, (name, m) in enumerate(legs):
    y0 = PAD + i * (STRIP + PAD)
    s = m['samples']
    if not s:
        continue
    t1 = max(x['t'] for x in s) or 1
    X = lambda t: 60 + (t / t1) * (W - 80)
    Y = lambda db: y0 + 14 + (min(0, max(-80, db)) / -80) * (STRIP - 20)
    d.rectangle([60, y0 + 14, W - 20, y0 + STRIP - 6], outline=(42, 26, 106))
    for db in (-20, -40, -60):
        d.line([60, Y(db), W - 20, Y(db)], fill=(20, 26, 64)); d.text((22, Y(db) - 6), str(db), fill=(138, 136, 168))
    d.text((60, y0), name, fill=(240, 176, 64))
    for mk in m.get('marks', []):
        if mk['t'] <= t1:
            d.line([X(mk['t']), y0 + 14, X(mk['t']), y0 + STRIP - 6], fill=(122, 32, 24)); d.text((X(mk['t']) + 3, y0 + 16), mk['label'], fill=(224, 128, 160))
    pts = [(X(x['t']), Y(x['rms'])) for x in s if x.get('state') == 'running']
    if len(pts) > 1:
        d.line(pts, fill=(90, 160, 255), width=2)
img.save(sys.argv[2])
