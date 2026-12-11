#!/usr/bin/env python3
"""Turn <out>/frames-<kind>/NNN.png (from capture-t404.mjs) into <out>/clip-<kind>.gif + still-<kind>.png, then drop the frames."""
import sys, shutil
from pathlib import Path
from PIL import Image

out = Path(sys.argv[1] if len(sys.argv) > 1 else '.ballast/media/t404')
for d in sorted(out.glob('frames-*')):
    kind = d.name[len('frames-'):]
    files = sorted(d.glob('*.png'))
    if not files:
        continue
    frames = [Image.open(f).convert('RGB').resize((480, 270), Image.NEAREST) for f in files]
    Image.open(files[len(files) // 3]).save(out / f'still-{kind}.png')
    pal = [f.quantize(colors=96, method=Image.MEDIANCUT, dither=Image.NONE) for f in frames]
    pal[0].save(out / f'clip-{kind}.gif', save_all=True, append_images=pal[1:], duration=83, loop=0, optimize=True)
    shutil.rmtree(d)
    print(kind, len(files), 'frames')

# the close in-game shot (game-close-<kind>.png) -> a 2x centre crop zoom-<kind>.png, since the creatures are life-size
for f in sorted(out.glob('game-close-*.png')):
    kind = f.stem[len('game-close-'):]
    Image.open(f).convert('RGB').crop((320, 180, 960, 540)).resize((1280, 720), Image.NEAREST).save(out / f'zoom-{kind}.png')
    f.unlink()
