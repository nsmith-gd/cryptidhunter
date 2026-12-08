# #374 Walk-cycle GIFs (hill / flat) and the side-by-side sheet (main capture next to the closest reference).
# Run: python3 tools/sheet-t374.py <media dir> <reference image>
import sys, glob, os
from PIL import Image
out, ref = sys.argv[1], sys.argv[2]
for name in ('hill', 'flat'):
    frames = [Image.open(f).convert('RGB') for f in sorted(glob.glob(f'{out}/gait-{name}/*.png'))]
    if frames:
        frames = [f.crop((200, 60, 760, 480)) for f in frames]   # the beast, front-on
        import shutil; shutil.rmtree(f'{out}/gait-{name}')   # the frames live on in the GIF
        frames[0].save(f'{out}/sidehill-gouger-r6-walk-{name}.gif', save_all=True, append_images=frames[1:], duration=120, loop=0)
main = Image.open(f'{out}/sidehill-gouger-r6-three-quarter.png').convert('RGB')
main = main.crop((420, 40, 1560, 960))
r = Image.open(ref).convert('RGB')
H = 760
r = r.resize((round(r.width * H / r.height), H), Image.LANCZOS)
main = main.resize((round(main.width * H / main.height), H), Image.NEAREST)
sheet = Image.new('RGB', (main.width + r.width + 12, H), (12, 11, 30))
sheet.paste(main, (0, 0)); sheet.paste(r, (main.width + 12, 0))
sheet.save(f'{out}/sidehill-gouger-r6-sbs.png')
print('ok', sheet.size)
