# Builds the two #170 reference-board sheets into <scratch>/sheets170/ for the artifact shelf only.
# The director references are read from the ballast/targets branch (extracted to <scratch>/targets) and embedded
# only in those sheets: they are never written into the repo. Run: python3 -I tools/build-sheets-t170.py <scratch> <repo>
import base64, io, sys, pathlib
from PIL import Image
S = pathlib.Path(sys.argv[1]); R = pathlib.Path(sys.argv[2])   # scratchpad, repo
T = S / 'targets'
def enc(path, w=900, q=82):
    im = Image.open(path).convert('RGB')
    if im.width > w: im = im.resize((w, round(im.height * w / im.width)), Image.NEAREST if 'media' in str(path) else Image.LANCZOS)
    b = io.BytesIO(); im.save(b, 'JPEG', quality=q); return 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()
def fig(path, cap, w=900, cls=''):
    return f'<figure class="{cls}"><img src="{enc(path, w)}" alt=""><figcaption>{cap}</figcaption></figure>'
REF = {1: T/'e994c30548-TorontoTunnel1.webp', 2: T/'f6c5eba714-TorontoTunnel2.png', 3: T/'ac0e64099a-TorontoTunnel3.png', 4: T/'971eb152f5-TorontoTunnel4.jpeg'}
M = R/'.ballast/media'
CSS = '''<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=IBM+Plex+Sans:wght@400;600&family=IBM+Plex+Mono:wght@400;500&display=swap">
<style>
/* Layout: one case-file column of plates and annotation tables; grids fold to one column on phones. Single dark look by choice (tunnels at night, ultramarine not black). */
:root { color-scheme: dark; --bg: #0c0b1e; --panel: #141a40; --line: #2a2f5a; --fg: #e0dcd0; --muted: #8a88a8; --accent: #c89a20; --stamp: #e07050; --yes: #8a8a40; --no: #7a2018;
  --display: "Barlow Condensed", "Arial Narrow", sans-serif; --body: "IBM Plex Sans", system-ui, sans-serif; --mono: "IBM Plex Mono", ui-monospace, monospace; }
body { background: var(--bg); color: var(--fg); font: 15px/1.55 var(--body); }
.wrap { max-width: 1180px; margin: 0 auto; padding-block: 28px 64px; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); display: grid; gap: 36px; }
header { display: grid; gap: 10px; border-bottom: 1px solid var(--line); padding-bottom: 20px; }
.eyebrow, .tag { font: 500 12px var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
.tag { color: var(--accent); font-size: 11px; }
h1 { font: 700 clamp(36px, 6vw, 62px)/0.95 var(--display); text-transform: uppercase; letter-spacing: .02em; margin: 0; text-wrap: balance; }
h2 { font: 700 26px/1.1 var(--display); text-transform: uppercase; letter-spacing: .04em; color: var(--accent); margin: 0 0 10px; text-wrap: balance; }
h3 { font: 600 16px var(--body); margin: 0; }
p { margin: 0; max-width: 72ch; }
section { display: grid; gap: 14px; }
.grid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr)); }
.grid.two { grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); }
figure { margin: 0; display: grid; gap: 6px; align-content: start; min-width: 0; }
figure img { width: 100%; height: auto; border: 1px solid var(--line); background: #0c0b1e; }
figure.px img { image-rendering: pixelated; }
figcaption { font-size: 13px; color: var(--muted); }
figcaption b { color: var(--fg); font-weight: 600; }
.credit { font: 11px var(--mono); color: var(--muted); }
.ref { display: grid; gap: 14px; grid-template-columns: minmax(0, 300px) minmax(0, 1fr); padding: 16px; background: var(--panel); border: 1px solid var(--line); align-items: start; }
@media (max-width: 760px) { .ref { grid-template-columns: 1fr; } }
.tablewrap { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; min-width: 640px; font-size: 13px; }
th, td { border-bottom: 1px solid var(--line); padding: 7px 8px; text-align: left; vertical-align: top; }
th { font: 500 11px var(--mono); text-transform: uppercase; letter-spacing: .08em; color: var(--muted); }
td.v { white-space: nowrap; font: 500 12px var(--mono); }
.sup { color: #c8a868; } .against { color: #e07050; } .mixed { color: var(--muted); }
.answer { padding: 14px 16px; border: 1px solid var(--accent); display: grid; gap: 8px; }
ul.carry { margin: 0; padding-left: 18px; display: grid; gap: 6px; max-width: 80ch; }
.stamp { justify-self: start; font: 700 16px var(--display); letter-spacing: .14em; text-transform: uppercase; color: var(--stamp); border: 2px solid var(--stamp); padding: 3px 10px; }
footer { border-top: 1px solid var(--line); padding-top: 14px; font: 12px var(--mono); color: var(--muted); }
</style>'''
CRED = '<span class="credit">Source unknown (director-supplied reference). Reference only: never in the build.</span>'
LEGEND = '<p class="credit">Directions: <b>A</b> the Knuckler (hunched sewer primate, pale face, heavy brow) · <b>B</b> the Gnawer (giant rat that rears up) · <b>C</b> the Delver (mole-thing, star nose, no eyes) · <b>D</b> the Dweller (refined A: pale face disc, three claws, banded crest). Verdicts: <span class="sup">supports</span> · <span class="against">argues against</span> · <span class="mixed">neutral</span>.</p>'
def table(rows):
    h = '<div class="tablewrap"><table><tr><th>Test</th><th>What this reference shows</th><th>A</th><th>B</th><th>C</th><th>D</th></tr>'
    for test, note, *v in rows:
        cls = {'+': 'sup', '−': 'against', '·': 'mixed'}
        h += f'<tr><td><b>{test}</b></td><td>{note}</td>' + ''.join(f'<td class="v {cls[x[0]]}">{x}</td>' for x in v) + '</tr>'
    return h + '</table></div>'

# ---------------- Sheet 1 ----------------
refs = {
 1: ('Tunnel 1 · the sketch', 'Crouching, gaunt, near-black creature with big ears and red eyes, drawn in scratchy charcoal.', [
   ('(a) At a distance', 'A crouched, thin, angular outline with long shins and a big-eared head: it reads as a shape before anything else.', '+ hunched, long limbs', '· ears read, body bulky', '− a round blob', '+ long arms, low head')
  ,('(b) One hard light', 'Flat dark mass, with the eyes the only bright point. The light is on the background, not the body.', '+ pale face takes it', '· incisors only', '− nothing to catch', '+ face disc + eyeshine')
  ,('(c) Uncatalogued', 'Human-ish crouch on an animal body: you can\'t name the species. Big ears push it toward bat or goblin.', '+ not quite ape', '− clearly a rat', '+ alien', '+ face disc is not any animal')
  ,('(d) Avoid', 'Red eyes and goblin ears are generic "imp" shorthand; the gaunt body is the useful part.', '+ no ears, no red', '· ', '+ ', '+ keep ears small')]),
 2: ('Tunnel 2 · the "found photo"', 'Grainy, near-black frame: a hunched shape filling the right side and two white eyeshine points. It looks like a real flash photo.', [
   ('(a) At a distance', 'Almost nothing but two points of light and a lighter shoulder: this is what the player\'s first photo will look like.', '· dim eyes lose this', '· ', '− no eyes at all', '+ eyeshine on torch')
  ,('(b) One hard light', 'This is a one-flash photo: eyeshine and a single lit shoulder. Shows that one light can carry the scare.', '+ face catches flash', '· ', '− nothing', '+ face disc + eyes')
  ,('(c) Uncatalogued', 'Ambiguous by design: it could be a person crouching. That doubt is exactly Level 1\'s "first encounter is ambiguous" (GDD 11.1).', '+ ', '− a rat is a rat', '· ', '+ ')
  ,('(d) Avoid', 'Nothing to avoid; the risk is only that it\'s too dark to judge shape.', '· ', '· ', '· ', '· ')]),
 3: ('Tunnel 3 · the giant head', 'A huge furry head filling a brick tunnel, orange eyes, wide fanged grin, tiny silhouettes of people below. Looks AI-generated.', [
   ('(a) At a distance', 'The scale gag (a head the width of the tunnel) reads instantly, but it\'s a poster, not a creature you can photograph.', '· ', '· ', '· ', '· ')
  ,('(b) One hard light', 'Backlit by the tunnel lights, so the grin and eyes are lit from the front by nothing: painterly, not a real light.', '· ', '· ', '· ', '· ')
  ,('(c) Uncatalogued', 'A furry gremlin with a reptile grin: catalogued as "cartoon monster".', '· ', '· ', '· ', '· ')
  ,('(d) Avoid', 'Wide grin, round orange eyes, fur ball body: the generic gremlin look the game should stay away from, and it scales the creature far past the GDD\'s shy 1.2–1.4 m animal.', '+ no grin', '· big teeth', '+ no face', '+ no grin')]),
 4: ('Tunnel 4 · the thin one', 'Thin, shaggy humanoid in a tiled tunnel under fluorescent tubes, orange eyes, toothy grin, ribby chest. Looks AI-generated.', [
   ('(a) At a distance', 'Gaunt, long-limbed, shaggy outline with wild hair: reads as "starved person-thing", clearly not Bigfoot.', '· bulkier', '− rat shape', '− bulky', '+ with a gauntler build')
  ,('(b) One hard light', 'Cold overhead light rims the hair and ribs; eyes glow on their own. The ribs and hair edge are what a torch would catch.', '+ mane edge', '· ', '− ', '+ crest edge, claws')
  ,('(c) Uncatalogued', 'Primate proportions, wrong posture, hair like a person\'s: uncanny.', '+ ', '− ', '· ', '+ ')
  ,('(d) Avoid', 'The grin and round orange eyes tip it into gremlin; the gaunt body and shaggy edge are worth keeping. Upright walking risks reading as a man in a suit.', '+ ', '· ', '+ ', '· keep it hunched')]),
}
body1 = ''
for n, (title, desc, rows) in refs.items():
    body1 += f'<section><div class="ref">{fig(REF[n], f"<b>{title}</b>", 600)}<div style="display:grid;gap:10px;min-width:0"><p>{desc}</p>{CRED}{table(rows)}</div></div></section>'
s1 = f'''<title>Tunnel Monster reference board</title>
<meta name="claude:viewport-fit-sides" content="cover">{CSS}
<div class="wrap"><header><span class="eyebrow">Cryptid Hunter · Level 1 · Cabbagetown tunnels · ticket 170 · sheet 1 of 2</span>
<h1>Reference board: the four tunnel references vs A, B, C and the Dweller</h1>
<p>Each of the director's four references is tested against the three greybox directions and the Dweller on four tests: what reads at a distance, what reads under one hard light, what feels uncatalogued rather than just an animal, and what to avoid. The director labelled all four "Character design, applies to the Knuckler (candidate A)".</p>{LEGEND}</header>
<section><h2>The candidates</h2><div class="grid two">
{fig(M/'t172/overview-idle-neutral-and-torch.png', '<b>A, B, C greyboxes</b> (rows top to bottom), neutral light left, single torch right. From ticket 172.', 1100, 'px')}
{fig(M/'t175/compare-torch.png', '<b>The Dweller</b> (left) with the other two first-pass shapes, torch at 6 m. From ticket 175.', 900, 'px')}
</div></section>
{body1}
<section><h2>What the board says</h2><p>Three of the four references argue for the same body: thin, hunched, long-limbed and dark (Tunnels 1, 2 and 4). That backs A and the Dweller and argues against B (a rat is catalogued) and C (no face for the photo). The references disagree with the current designs on one thing, the eyes: every one shows strong eyeshine. And three of the four lean on a toothy grin, which this board treats as the main thing to avoid. Sheet 2 checks the two strongest references in the game's own light and gives the recommendation.</p></section>
<footer>Ticket 170 · sheet 1 of 2 · images: four director references (source unknown), greybox renders from tickets 172 and 175</footer></div>'''
(S/'sheets170'/'sheet1.html').write_text(s1)

# ---------------- Sheet 2 ----------------
v = M/'t170'
s2 = f'''<title>Tunnel Monster light check</title>
<meta name="claude:viewport-fit-sides" content="cover">{CSS}
<div class="wrap"><header><span class="eyebrow">Cryptid Hunter · Level 1 · Cabbagetown tunnels · ticket 170 · sheet 2 of 2</span>
<h1>Light check: Tunnels 2 and 4 in the game's light, and the recommendation</h1>
<span class="stamp">Recommendation feeds ticket 181 · awaiting director approval</span>
<p>The two most useful references, the found photo (Tunnel 2) and the thin one (Tunnel 4), held up against the game's three key lights: your torch, the pump-room reveal (a work lamp behind the creature) and the grate photo window (amber streetlight from above).</p>{LEGEND}</header>

<section><h2>Tunnel 2 · the found photo</h2>
<div class="grid">{fig(REF[2], '<b>Tunnel 2</b>: two eyeshine points and one lit shoulder in a near-black frame. '+CRED, 500)}
{fig(M/'t174/glimpse-grate-a.png', '<b>A in the grate photo window</b> (ticket 174): the shape reads in the amber pool, but with dim eyes there is no "it\'s looking at me" point. Tunnel 2\'s read is missing.', 900, 'px')}
{fig(v/'var-eyes-amber.png', '<b>Dweller, torch on axis, amber eyeshine</b>: the face disc and two hot points recreate Tunnel 2\'s read in a single light.', 900, 'px')}
{fig(M/'t175/inlevel-grate.png', '<b>Dweller in the grate window</b> (ticket 175): face disc and eye glints read without the torch.', 900, 'px')}</div>
<p><b>Verdict:</b> Tunnel 2 is the target for Level 1's photo, and it needs two things the current A lacks in the dark: a pale face plane to catch the light and eyeshine when the light hits it. The Dweller has both. B and C can\'t produce this frame.</p></section>

<section><h2>Tunnel 4 · the thin one</h2>
<div class="grid">{fig(REF[4], '<b>Tunnel 4</b>: gaunt, shaggy, long-limbed. '+CRED, 500)}
{fig(M/'t174/pump-room-a.png', '<b>A at the pump-room reveal</b> (ticket 174): a compact dark block against the wheel. Bulky, so it edges toward "small Bigfoot".', 900, 'px')}
{fig(v/'blend-backlit.png', '<b>Pump-room light, Dweller (right) vs gaunt blend (left)</b>: the thinner build after Tunnel 4 reads leaner and stranger against the lamp, and the crest edge still rims.', 900, 'px')}
{fig(v/'blend-torch.png', '<b>Torch at 6 m, Dweller (left) vs gaunt blend (right)</b>: the blend\'s thinner limbs and amber eyes read as starved and watchful, not as a gorilla.', 900, 'px')}</div>
<p><b>Verdict:</b> take Tunnel 4\'s body, not its face. Its gaunt, long-limbed, shaggy outline is the clearest way to stay far from Bigfoot, and it survives both backlight and torchlight. Keep the hunch, though: walking upright like Tunnel 4 reads as a person in a suit.</p></section>

<section><h2>The eyes</h2><div class="grid">
{fig(v/'var-eyes-dim.png', '<b>Dim</b> (ticket 174\'s choice)', 600, 'px')}{fig(v/'var-eyes-green.png', '<b>Green</b> (ticket 175\'s Dweller)', 600, 'px')}{fig(v/'var-eyes-amber.png', '<b>Amber #ffb020</b> (the look bible\'s creature eyeshine)', 600, 'px')}</div>
<div class="answer"><span class="tag">Answer</span><p>All four references argue for strong eyeshine, and they're right for the photo moment (Tunnel 2). They don't argue for always-on glowing eyes. So: <b>eyeshine that only lights when your torch or a lamp catches the face</b> (dim otherwise, keeping ticket 174's shape-first read), and <b>amber #ffb020, not green and not red</b>. Amber is the colour the look bible reserves for creature eyes, it is brightest against the cold ultramarine tunnels, and red reads as an imp (Tunnel 1). Green was chosen to differ from the torch; amber still differs from the torch's pale #fff2c0 hotspot.</p></div></section>

<section><h2>The grin</h2><div class="grid two">
{fig(v/'var-mouth-chitter.png', '<b>Chitter</b>: a slack slit with four small teeth, shown only when it vocalises.', 700, 'px')}{fig(v/'var-mouth-grin.png', '<b>Full grin</b>: twelve teeth across the disc. The face becomes a skull cartoon.', 700, 'px')}</div>
<div class="answer"><span class="tag">Answer</span><p><b>No grin carried over.</b> Teeth are fine as a brief detail: a slack mouth that shows a few small teeth while it chitters. It tips into gremlin when the mouth is wider than half the face, when the teeth show at rest, or when it\'s a smile shape (corners up). Tunnels 3 and 4 do all three. The look bible also rules out smiling, cartoony faces.</p></div></section>

<section><h2>Recommendation</h2>
<p><b>The Dweller, blended with Tunnel 4\'s body: a refined A.</b> Keep the Dweller\'s pale face disc, three ivory claws and banded crest, because they give the photo its diagnostic features and each has a matching trace. Rebuild the body gaunt and long-limbed after Tunnel 4 (and the crouch of Tunnel 1), keeping the hunch, so it can never be mistaken for Bigfoot. Give it amber eyeshine that only lights when your light catches its face, so the Level 1 photo can look like Tunnel 2. Leave the grin out. B (catalogued as a rat) and C (no face to photograph) are not supported by any of the four references.</p>
<h3>Carry forward to ticket 181 (final design sheet)</h3>
<ul class="carry">
<li><b>Eyes:</b> amber #ffb020, emissive only when a light falls on the face within about 30° of its view (your torch on axis, the grate streetlight); otherwise dark sockets. Eyes deep-set in the disc, no visible whites.</li>
<li><b>Mouth:</b> closed at rest. While it chitters, a slit no wider than a third of the disc with 3–5 small teeth. Never a grin, never corners up.</li>
<li><b>Face:</b> keep the pale bone-grey disc (look-bible face pale #d0b098 is the warmer alternative); add a faint brow shadow so the torch carves the sockets.</li>
<li><b>Body:</b> gaunt: torso about 25% narrower than the Dweller, forelimbs 10–15% longer and thinner, visible ribs or hip points through the fur; always hunched, about 1.3 m at the crest.</li>
<li><b>Fur and edge:</b> shaggy at the shoulders and forearms (Tunnel 4), sleek elsewhere; banded crest kept as the rim-light feature.</li>
<li><b>Ears:</b> small and swept back, never the big ears of Tunnel 1.</li>
<li><b>Keep:</b> three ivory claws, no thumb; the trace set (three-claw prints, banded crest hair, nest).</li>
</ul></section>
<footer>Ticket 170 · sheet 2 of 2 · images: director references Tunnel 2 and Tunnel 4 (source unknown, reference only), in-engine captures from tickets 174 and 175, variant renders from ticket 170</footer></div>'''
(S/'sheets170'/'sheet2.html').write_text(s2)
print('ok', len(s1)//1024, len(s2)//1024, 'KB')
