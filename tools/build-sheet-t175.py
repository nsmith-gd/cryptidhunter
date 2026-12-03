"""Assemble the Tunnel Monster design sheet (#175) from the lookdev renders into one self-contained HTML page.
Run: python3 tools/build-sheet-t175.py   (after node tools/capture-t175.mjs)"""
import base64, html, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
MEDIA = ROOT / '.ballast/media/t175'
OUT = ROOT / 'docs/art/tunnel-monster/design-sheet.html'

def img(name, alt):
    b = base64.b64encode((MEDIA / f'{name}.png').read_bytes()).decode()
    return f'<img src="data:image/png;base64,{b}" alt="{html.escape(alt)}" width="800" height="500">'

PALETTE = [
    ('#1c1310', 'Coat', 'Near-black umber. Darker than every tunnel grey, so it reads as a hole in the haze and a sharp silhouette against lit brick.'),
    ('#ad987b', 'Guard-hair band', 'Dusty pale ochre band near each crest hair tip. Picks up the warm torch and the amber streetlight.'),
    ('#8c8e88', 'Face disc', 'Cool bone grey. The brightest large shape on the body; stays cool against the warm light.'),
    ('#ffe6a8', 'Claw tips', 'Warm ivory. Three hard highlights per hand in any light.'),
    ('#8aa449', 'Eyeshine', 'Green-gold. Never the colour of your torch, so two glints in the dark read as eyes looking back.'),
    ('#2c4a4b', 'Palms and nose', 'Cold slate-teal wet skin, tying it to the culvert water.'),
]
TUNNEL = [('#4a4743', 'Vault'), ('#5f5c55', 'Floor'), ('#874a36', 'Brick'), ('#fff1d6', 'Torch')]

sw = ''.join(f'<li class="sw"><span class="chip" style="background:{h}"></span><b>{n}</b><code>{h}</code><p>{t}</p></li>' for h, n, t in PALETTE)
tw = ''.join(f'<li><span class="chip small" style="background:{h}"></span>{n} <code>{h}</code></li>' for h, n in TUNNEL)

page = f'''<title>The Dweller design sheet</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=IBM+Plex+Sans:wght@400;600&family=IBM+Plex+Mono:wght@400;500&display=swap">
<style>
/* Layout: one long case file, sections stacked; plates in 1-3 column grids that fold to one column on phones. Single dark look by choice (a tunnel at night). */
:root {{
  color-scheme: dark;
  --bg: #0f1113; --panel: #171a1d; --line: #2a2f34; --fg: #d8d3c6; --muted: #8f8a7e; --accent: #ad987b; --stamp: #d0661c; --eye: #8aa449;
  --display: "Barlow Condensed", "Arial Narrow", sans-serif; --body: "IBM Plex Sans", system-ui, sans-serif; --mono: "IBM Plex Mono", ui-monospace, monospace;
}}
body {{ background: var(--bg); color: var(--fg); font: 15px/1.55 var(--body); }}
.wrap {{ max-width: 1120px; margin: 0 auto; padding-block: 28px 64px; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); display: grid; gap: 40px; }}
header {{ display: grid; gap: 10px; border-bottom: 1px solid var(--line); padding-bottom: 22px; }}
.eyebrow {{ font: 500 12px var(--mono); letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }}
h1 {{ font: 700 clamp(40px, 7vw, 72px)/0.95 var(--display); letter-spacing: .02em; text-transform: uppercase; margin: 0; text-wrap: balance; }}
h2 {{ font: 700 28px/1.1 var(--display); letter-spacing: .04em; text-transform: uppercase; margin: 0 0 12px; color: var(--accent); text-wrap: balance; }}
h3 {{ font: 600 16px var(--body); margin: 0; }}
p {{ margin: 0; max-width: 68ch; }}
.stamp {{ justify-self: start; font: 700 18px var(--display); letter-spacing: .14em; text-transform: uppercase; color: var(--stamp); border: 2px solid var(--stamp); padding: 4px 12px; transform: rotate(-1.5deg); }}
.lede {{ color: var(--fg); font-size: 17px; }}
section {{ display: grid; gap: 16px; }}
.grid {{ display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); }}
.grid.three {{ grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); }}
figure {{ margin: 0; display: grid; gap: 8px; min-width: 0; }}
figure img {{ width: 100%; height: auto; image-rendering: pixelated; background: #000; border: 1px solid var(--line); }}
figcaption {{ font: 13px/1.5 var(--body); color: var(--muted); }}
figcaption b {{ color: var(--fg); font-weight: 600; }}
.tag {{ font: 500 11px var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--accent); }}
.verdict {{ display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); }}
.verdict div {{ padding: 14px 16px; background: var(--panel); border: 1px solid var(--line); display: grid; gap: 6px; min-width: 0; }}
.verdict div.pick {{ border-color: var(--accent); }}
.verdict .tag.no {{ color: var(--muted); }}
dl {{ display: grid; grid-template-columns: max-content 1fr; gap: 6px 16px; margin: 0; font-size: 14px; }}
dt {{ font: 500 12px var(--mono); color: var(--muted); text-transform: uppercase; letter-spacing: .08em; padding-top: 2px; }}
dd {{ margin: 0; font-variant-numeric: tabular-nums; }}
ul.swatches {{ list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr)); }}
.sw {{ display: grid; grid-template-columns: 56px 1fr; gap: 4px 12px; align-items: start; }}
.sw .chip {{ grid-row: span 3; }}
.sw p {{ grid-column: 2; font-size: 13px; color: var(--muted); }}
.chip {{ display: inline-block; width: 56px; height: 56px; border: 1px solid var(--line); }}
.chip.small {{ width: 18px; height: 18px; vertical-align: -4px; margin-right: 6px; }}
code {{ font: 12px var(--mono); color: var(--muted); }}
ul.tunnel {{ list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 8px 20px; font-size: 13px; }}
.feature {{ display: grid; gap: 14px; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); align-items: start; padding: 16px; background: var(--panel); border: 1px solid var(--line); }}
@media (max-width: 720px) {{ .feature {{ grid-template-columns: 1fr; }} }}
.feature .needs {{ display: grid; gap: 8px; }}
.corr {{ font-size: 13px; color: var(--fg); border-left: 2px solid var(--eye); padding-left: 10px; }}
.notes {{ font-size: 13px; color: var(--muted); display: grid; gap: 6px; }}
footer {{ border-top: 1px solid var(--line); padding-top: 16px; font: 12px var(--mono); color: var(--muted); }}
</style>
<div class="wrap">
<header>
  <span class="eyebrow">Cryptid Hunter · Level 1 · Cabbagetown tunnels · creature design sheet · art goal cycle 1 (L0 greybox)</span>
  <h1>The Dweller</h1>
  <span class="stamp">Proposed · awaiting director approval</span>
  <p class="lede">The Cabbagetown Tunnel Monster: a hunched, long-armed tunnel animal with sleek near-black fur, a pale face disc that shines green in your torch, three long ivory digging claws on each hand and a banded crest of coarse hair from crown to rump. It lives in the side chambers, flinches from light, and watches you from the edge of it.</p>
</header>

<section>
  <h2>Recommendation</h2>
  <p>Three directions compared as greybox models under the two lights that matter in Level 1: a work lamp behind it (the pump-room reveal) and your torch from 6–8 m in the cold haze. <b>Recommended: C, the Dweller.</b></p>
  <div class="grid">
    <figure>{img('compare-backlit', 'Three directions backlit by a work lamp against brick')}<figcaption><b>Backlit against brick (pump-room test).</b> Left to right: C Dweller, B tunnel ape, A pale burrower. Only C stays readable as a silhouette: long arms, low head, ragged crest. B is a black blob; A is a pale lump.</figcaption></figure>
    <figure>{img('compare-torch', 'Three directions in torchlight')}<figcaption><b>Your torch at 6 m.</b> C's face disc and green eyeshine are the first thing you see. B reads as "a small Bigfoot". A reads as a hairless rodent with no face to photograph.</figcaption></figure>
  </div>
  <div class="verdict">
    <div class="pick"><span class="tag">C · The Dweller · recommended</span><p>Readable in both lights, unlike anything else in the game, and every photographable feature has a matching trace (fur bands, three-claw prints). Its crouch and long arms suit the "curious, then gone" behaviour already in the level.</p></div>
    <div><span class="tag no">B · Tunnel ape</span><p>Closest to the current in-level proxy. Reads as a smaller Bigfoot, which blurs Level 1's identity, has no single feature to photograph and loses its shape when backlit.</p></div>
    <div><span class="tag no">A · Pale burrower</span><p>Striking up close, but hairless: it can't leave the fur trace the design document gives Level 1. In the dark it is a pale lump with tiny eyes, so no eyes-in-the-dark moment.</p></div>
  </div>
  <div class="grid">
    <figure>{img('inlevel-pump', 'The Dweller backlit by the pump wheel')}<figcaption><b>Beat 4, pump-room reveal</b> (matches the Level 1 reference frame): silhouette and eye glints against the rusted wheel and its work lamp, no detail. The crest edge and the long arm reach say "not a dog, not a person".</figcaption></figure>
    <figure>{img('inlevel-grate', 'The Dweller in the grate streetlight')}<figcaption><b>Beat 5, the photo window</b>: stepping into the amber streetlight pool under the grate, torch off. Face disc, eyeshine and claw tips all read in the pool: the shot the level is built around.</figcaption></figure>
  </div>
</section>

<section>
  <h2>Orthographic views</h2>
  <div class="grid three">
    <figure>{img('ortho-front', 'Front view')}<figcaption><b>Front.</b> Grid squares are 0.5 m. Face disc centred low; the arms frame the body like a doorway.</figcaption></figure>
    <figure>{img('ortho-side', 'Side view')}<figcaption><b>Side.</b> Hunched, back highest at the shoulders, crest crown to rump, head held low and forward, short tail as a rudder.</figcaption></figure>
    <figure>{img('ortho-back', 'Back view')}<figcaption><b>Back.</b> The banded crest runs down the spine: the view you get when it is leaving.</figcaption></figure>
  </div>
</section>

<section>
  <h2>Scale</h2>
  <div class="grid">
    <figure>{img('scale', 'Scale against the player and a doorway')}<figcaption><b>Against the player (1.8 m) and a 0.9 × 2.1 m maintenance doorway</b> in the same side view. It fits through any door in the tunnels without ducking, and comes up to your chest.</figcaption></figure>
    <dl>
      <dt>Crest height</dt><dd>about 1.35 m hunched (chest height on you)</dd>
      <dt>Reared up</dt><dd>about 1.75 m: almost your height, for a moment</dd>
      <dt>Nose to rump</dt><dd>about 1.6 m, plus a 0.45 m tail</dd>
      <dt>Arm reach</dt><dd>hands land about 0.9 m ahead of the shoulders</dd>
      <dt>Build</dt><dd>lean and dense, about 40 kg: a big dog's weight in a body you could mistake for a person in the dark</dd>
      <dt>Tunnels</dt><dd>4 m wide, 3.2 m high: it never fills a tunnel, which keeps it a glimpse, not a monster in a corridor</dd>
    </dl>
  </div>
</section>

<section>
  <h2>Palette</h2>
  <p>Six swatches, all from the game's master palette, chosen to sit against the tunnel greys and the warm torch:</p>
  <ul class="swatches">{sw}</ul>
  <ul class="tunnel"><li class="tag">Against:</li>{tw}</ul>
</section>

<section>
  <h2>Diagnostic features</h2>
  <p>What makes a photo of it identifiable, rather than just a dark shape. Each one needs a particular angle and light, so getting the right photo is a skill the level teaches.</p>
  <div class="feature">
    <figure>{img('close-face', 'Face disc and eyeshine close-up')}</figure>
    <div class="needs"><span class="tag">Feature 1</span><h3>Pale face disc with green eyeshine</h3>
      <dl><dt>Angle</dt><dd>Facing you, within about 30° of straight on</dd><dt>Light</dt><dd>Your torch on axis (the eyeshine needs light from beside the lens), or the grate streetlight</dd><dt>Range</dt><dd>3–8 m; beyond 10 m the disc is a pale smudge</dd></dl>
      <p class="corr">No trace for this one: only a photo shows the face. It is what turns a shape into a creature.</p></div>
  </div>
  <div class="feature">
    <figure>{img('close-claws', 'Claw close-up in raking light')}</figure>
    <div class="needs"><span class="tag">Feature 2</span><h3>Three long ivory digging claws per hand, no thumb</h3>
      <dl><dt>Angle</dt><dd>Side-on or three-quarter, from low down</dd><dt>Light</dt><dd>Low raking light along the floor (a torch held low, or the work lamps)</dd><dt>Range</dt><dd>Within 5 m: the claws are thin</dd></dl>
      <p class="corr">Matches the front footprint: three long claw drags ahead of a knuckle pad.</p></div>
  </div>
  <div class="feature">
    <figure>{img('close-crest', 'Crest backlit')}</figure>
    <div class="needs"><span class="tag">Feature 3</span><h3>Banded crest of coarse guard hair, crown to rump</h3>
      <dl><dt>Angle</dt><dd>Profile or three-quarter from behind (it shows when it turns away)</dd><dt>Light</dt><dd>Backlight or a lamp behind it, so the crest edge glows and the pale bands catch</dd><dt>Range</dt><dd>4–10 m</dd></dl>
      <p class="corr">Matches the fur trace: the same dark root, pale ochre band, dark tip.</p></div>
  </div>
</section>

<section>
  <h2>Traces</h2>
  <p>What it leaves behind. Each trace matches a photographed feature, so a photo and a trace back each other up in the field journal.</p>
  <div class="grid three">
    <figure>{img('trace-prints', 'Footprints')}<figcaption><b>Footprints in culvert silt.</b> Front: broad knuckle pad and three long claw drags, no thumb (matches feature 2). Hind: flat heel and five short round toes, about 20 cm long. Fresh prints show where it crossed the flooded culvert.</figcaption></figure>
    <figure>{img('trace-fur', 'Fur swatch')}<figcaption><b>Fur sample, from the crest.</b> Coarse, slightly oily guard hairs about 9 cm long: near-black root, a pale ochre band, dark tip (matches feature 3). Body fur is short, sleek and plain near-black. Tufts snag on drain grates.</figcaption></figure>
    <figure>{img('trace-nest', 'Nest in a side chamber')}<figcaption><b>Nest, in a side-chamber den.</b> Shredded pink insulation, old newspaper and rags pulled into a ring, small bones in it, and shed crest hairs. A nest is a disturbed-scene photo and the place to find fresh fur.</figcaption></figure>
  </div>
</section>

<section class="notes">
  <h2>Notes</h2>
  <p>Compared against the Bigfoot reference the director set (the scary-face concept): this is a different animal on purpose. It takes the same idea (a face you remember, sunk in dark fur and caught by your light) and makes it smaller, stranger and shyer to suit Level 1.</p>
  <p>Built from Level 1's description in the design document: fur, tracks and a disturbed scene as traces; shelters in side chambers; avoids light and noise; brief curiosity; never attacks.</p>
  <p>These are L0 greybox models (primitives and pixel textures), made to judge shape, scale, colour and readability, not final art. The other art tickets running now (reference board, three-direction sheet, greybox turnarounds, the creature gym, the in-level swap) had not landed when this sheet was made. If they recommend differently, or the director picks another direction, this sheet gets redone for that one.</p>
</section>

<footer>Cryptid Hunter · Tunnel Monster design sheet · ticket 175 · proposed, awaiting director approval</footer>
</div>
'''
OUT.write_text(page)
print(OUT, len(page) // 1024, 'KB')
