// Builds the Tunnel Monster design-direction sheets (#171) as self-contained HTML pages (the drawing kit
// and the direction data inlined) and renders each to PNG with the preinstalled Chromium.
// Run: node tools/build-direction-sheets.mjs   -> docs/art/tunnel-monster-directions/*.html and *.png
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const DIR = 'docs/art/tunnel-monster-directions';
const media = process.argv[2] || '.ballast/media/t171';
mkdirSync(media, { recursive: true });
const kit = readFileSync(`${DIR}/src/draw.js`, 'utf8') + '\n' + readFileSync(`${DIR}/src/directions.js`, 'utf8');

const CSS = `
:root {
  /* Layout: a field sketchbook sheet: a header strip, then silhouette grid, scale strip, references and diagnostics as stacked bands. */
  --paper: #ebe5d7; --panel: #f5f0e4; --ink: #15120f; --muted: #6b6458; --line: #cdc4b1; --rust: #9c3f27; --torch: #f2e6a0;
  --display: "Archivo", "Arial Narrow", system-ui, sans-serif; --body: "IBM Plex Sans", system-ui, sans-serif; --mono: "IBM Plex Mono", ui-monospace, monospace;
  color-scheme: light;
}
body { background: var(--paper); color: var(--ink); font: 15px/1.55 var(--body); }
.wrap { max-width: 1180px; margin: 0 auto; padding-block: 28px 56px; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); display: grid; gap: 30px; }
header { display: grid; gap: 8px; border-bottom: 2px solid var(--ink); padding-bottom: 18px; }
.eyebrow { font: 600 12px/1.3 var(--mono); letter-spacing: .12em; text-transform: uppercase; color: var(--rust); }
h1 { font: 800 clamp(30px, 5vw, 50px)/1.02 var(--display); letter-spacing: -.01em; margin: 0; text-wrap: balance; }
h1 .letter { display: inline-block; min-width: 1.1em; color: var(--rust); }
h2 { font: 700 20px/1.2 var(--display); margin: 0 0 4px; letter-spacing: .01em; text-wrap: balance; }
.kind { font: 600 17px/1.3 var(--display); color: var(--muted); margin: 0; }
.pitch { max-width: 68ch; margin: 4px 0 0; }
.size { font: 13px/1.4 var(--mono); color: var(--muted); }
.band { display: grid; gap: 12px; }
.sub { color: var(--muted); max-width: 70ch; margin: 0; font-size: 14px; }
.grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
@media (max-width: 860px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.cell { background: var(--panel); border: 1px solid var(--line); padding: 10px; display: grid; gap: 6px; align-content: start; min-width: 0; }
.cell canvas { width: 100%; height: auto; display: block; aspect-ratio: 4 / 3; }
.cell b { font: 600 14px/1.25 var(--display); }
.cell span { font-size: 13px; color: var(--muted); line-height: 1.4; }
.strip { background: var(--panel); border: 1px solid var(--line); padding: 10px; overflow-x: auto; }
.strip canvas { display: block; width: 100%; min-width: 640px; height: auto; }
.refs { display: grid; gap: 10px; }
.ref { display: grid; grid-template-columns: 170px 28px 170px minmax(0, 1fr); gap: 12px; align-items: center; background: var(--panel); border: 1px solid var(--line); padding: 10px; }
.ref canvas { width: 100%; height: auto; aspect-ratio: 17 / 10; display: block; }
.ref .arrow { font: 700 20px var(--mono); color: var(--rust); text-align: center; }
.ref b { font: 600 15px/1.25 var(--display); display: block; }
@media (max-width: 700px) { .ref { grid-template-columns: 1fr 1fr; } .ref .arrow { display: none; } .ref > div { grid-column: 1 / -1; } }
.diag { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
@media (max-width: 860px) { .diag { grid-template-columns: 1fr; } }
.dcard { background: #1d1a17; color: #ece5d4; padding: 12px; display: grid; gap: 8px; align-content: start; min-width: 0; }
.dcard canvas { width: 100%; height: auto; aspect-ratio: 16 / 9; display: block; background: #2a2622; }
.dcard b { font: 700 15px/1.25 var(--display); color: var(--torch); }
.dcard p { margin: 0; font-size: 13.5px; line-height: 1.5; }
ul.notes { margin: 0; padding-left: 20px; display: grid; gap: 4px; max-width: 75ch; }
.pending { font: 13px/1.5 var(--mono); color: var(--muted); border-left: 3px solid var(--rust); padding-left: 10px; max-width: 80ch; }
.three { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
@media (max-width: 860px) { .three { grid-template-columns: 1fr; } }
.col { background: var(--panel); border: 1px solid var(--line); padding: 12px; display: grid; gap: 8px; align-content: start; min-width: 0; }
.col canvas { width: 100%; height: auto; aspect-ratio: 4 / 3; display: block; }
table { border-collapse: collapse; width: 100%; min-width: 640px; font-size: 14px; }
th, td { text-align: left; vertical-align: top; padding: 8px 10px; border-bottom: 1px solid var(--line); }
th { font: 600 12px/1.3 var(--mono); letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
.tablewrap { overflow-x: auto; background: var(--panel); border: 1px solid var(--line); }
footer { font: 12px/1.5 var(--mono); color: var(--muted); border-top: 1px solid var(--line); padding-top: 12px; }
`;
const FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@600;700;800&family=IBM+Plex+Mono:wght@400;600&family=IBM+Plex+Sans:wght@400;600&display=swap">';
const PENDING = 'Photo references for this direction (the real animals, the tunnels, low-poly creature renders) are task #170, blocked on network access to the image sources. The reference silhouettes here are drawn for this sheet from the animals\' anatomy.';

const page = (title, body, script) => `<title>${title}</title>
<meta name="claude:viewport-fit-sides" content="cover">
${FONTS}
<style>${CSS}</style>
<div class="wrap">${body}</div>
<script>${kit}
${script}</script>`;

// ---- one sheet per direction ------------------------------------------------------------------
function directionSheet(i) {
  const body = `
<header>
  <div class="eyebrow">Tunnel Monster · design direction <span id="lt"></span> of 3 · Level 1, Cabbagetown tunnels</div>
  <h1><span class="letter" id="letter"></span><span id="name"></span></h1>
  <p class="kind" id="kind"></p>
  <p class="pitch" id="pitch"></p>
  <div class="size" id="size"></div>
</header>
<section class="band"><h2>Silhouettes</h2><p class="sub">Eight black silhouettes: how it reads at the edge of the torch, where shape is all you get. Pale dots are eye-shine. No pose threatens: it watches, shields itself, hides or leaves.</p><div class="grid" id="poses"></div></section>
<section class="band"><h2>Scale, next to the 1.8 m player</h2><p class="sub">Same scale for every figure; metre marks along the floor.</p><div class="strip"><canvas id="scale" width="1600" height="520"></canvas></div></section>
<section class="band"><h2>What inspired it</h2><p class="sub">Each real animal, side by side with the part of the design it gives.</p><div class="refs" id="refs"></div><p class="pending">${PENDING}</p></section>
<section class="band"><h2>Diagnostic features: what only a good photo captures</h2><p class="sub">These are the features the editor's verification looks for (GDD 4.5 identification, 11.2 "the right photo"). Each is lost at distance, in the dark or in a blur, and resolved by a close, lit, steady frame.</p><div class="diag" id="diag"></div></section>
<section class="band"><h2>Behaviour</h2><ul class="notes" id="notes"></ul></section>
<footer>Concept sheet for the art goal "Get a final design for the monster" (L0 greybox). Drawn as silhouettes for direction-finding: reference only, not game art.</footer>`;
  const script = `
const D = DIRECTIONS[${i}];
document.getElementById('lt').textContent = D.letter;
document.getElementById('letter').textContent = D.letter + ' ';
document.getElementById('name').textContent = D.name;
document.getElementById('kind').textContent = D.kind;
document.getElementById('pitch').textContent = D.pitch;
document.getElementById('size').textContent = D.height;
const posesEl = document.getElementById('poses');
for (const p of D.poses) {
  const c = document.createElement('div'); c.className = 'cell';
  c.innerHTML = '<canvas width="480" height="360"></canvas><b></b><span></span>';
  c.querySelector('b').textContent = p.name; c.querySelector('span').textContent = p.note;
  posesEl.append(c); renderPoseCanvas(c.querySelector('canvas'), p.pose, { pad: 22 });
}
// scale strip: player + three poses at one scale
{
  const cv = document.getElementById('scale'), ctx = cv.getContext('2d'), s = 175, oy = 470;
  ctx.fillStyle = '#b9b3a6'; ctx.fillRect(0, oy, cv.width, 3);
  ctx.font = '22px "IBM Plex Mono", monospace'; ctx.fillStyle = '#6b6458';
  for (let m = 0; m <= 2.5; m += 0.5) { const y = oy - m * s; ctx.fillRect(16, y, 22, 2); ctx.fillText(m.toFixed(1) + ' m', 44, y + 8); }
  const figs = [{ pose: playerPose(), label: 'Player 1.8 m', opts: { ink: '#6b6458', eyes: false } }, ...D.scale.map((k) => ({ pose: D.poses[k].pose, label: D.poses[k].name }))];
  let x = 260;
  for (const f of figs) {
    const b = bounds(f.pose), w = (b.x1 - b.x0) * s;
    drawPose(ctx, f.pose, s, x - b.x0 * s, oy, f.opts ?? {});
    ctx.fillStyle = '#15120f'; ctx.font = '600 22px "IBM Plex Sans", sans-serif'; ctx.fillText(f.label, x, oy + 34);
    ctx.font = '600 22px "IBM Plex Sans", sans-serif'; x += Math.max(w, ctx.measureText(f.label).width) + 70;
  }
}
const refsEl = document.getElementById('refs');
D.refs.forEach((r, k) => {
  const row = document.createElement('div'); row.className = 'ref';
  row.innerHTML = '<canvas width="340" height="200"></canvas><div class="arrow">→</div><canvas width="340" height="200"></canvas><div><b></b><span></span></div>';
  row.querySelector('b').textContent = r.animal; row.querySelector('span').textContent = r.takes;
  refsEl.append(row);
  const cv = row.querySelectorAll('canvas');
  renderPoseCanvas(cv[0], r.pose, { pad: 18, opts: { ink: '#4a443c' } });
  renderPoseCanvas(cv[1], D.poses[r.show ?? 0].pose, { pad: 18 });
});
const diagEl = document.getElementById('diag');
for (const d of D.diagnostics) {
  const c = document.createElement('div'); c.className = 'dcard';
  c.innerHTML = '<canvas width="640" height="360"></canvas><b></b><p></p>';
  c.querySelector('b').textContent = d.name; c.querySelector('p').textContent = d.why;
  diagEl.append(c);
  renderPoseCanvas(c.querySelector('canvas'), d.pose, { pad: 30, ground: false, opts: { ink: '#0d0b09', mark: '#d9cfb8' } });
}
const notes = document.getElementById('notes');
for (const n of D.behaviour) { const li = document.createElement('li'); li.textContent = n; notes.append(li); }
`;
  return { body, script };
}

// ---- the comparison sheet ----------------------------------------------------------------------
function compareSheet(links) {
  const body = `
<header>
  <div class="eyebrow">Tunnel Monster · Level 1, Cabbagetown tunnels · design directions</div>
  <h1>Three Tunnel Monsters</h1>
  <p class="pitch">Three clearly different directions for the creature in the tunnels under Cabbagetown. All three are shy, light-averse and never threatening. Each is built around two or three features only a good, close, lit photograph can capture, because Level 1 is about getting the right photo.</p>
</header>
<section class="band"><h2>The three side by side</h2><div class="three" id="cols"></div></section>
<section class="band"><h2>At scale with the 1.8 m player</h2><div class="strip"><canvas id="line" width="1700" height="560"></canvas></div></section>
<section class="band"><h2>How they compare</h2><div class="tablewrap"><table>
<thead><tr><th>Question</th><th>A · The Lodger</th><th>B · The Grubber</th><th>C · The Pale Drain</th></tr></thead>
<tbody>
<tr><td>Where you meet it</td><td>Overhead: pipes, cable trays, the pump room's vault ribs</td><td>At floor level by collapsed walls and spoil heaps</td><td>At the waterline: the flooded culvert, drains</td></tr>
<tr><td>Reads at distance as</td><td>A thin, upside-down shape with too-long arms</td><td>A heavy hunched lump with oversized hands</td><td>A long pale ribbon, low to the floor</td></tr>
<tr><td>Under one hard light</td><td>Four eye-shine points in a diamond; long fingers raised against the beam</td><td>The pale star at the nose catches the light; curls into its plates</td><td>No eye-shine; the red gill-frills light up; it flattens and flows away</td></tr>
<tr><td>Diagnostic features</td><td>Long third finger · four-point eye-shine · ringed forearms</td><td>Star-nose · three fused digging claws · pale plate stripe</td><td>Three pairs of gill-frills · no eye-shine · barcode tail-fin</td></tr>
<tr><td>Evidence it leaves</td><td>Long-fingered handprints in dust on pipes; tap marks</td><td>Scoop marks, spoil heaps, three-claw prints in silt</td><td>Slime trails, drag marks at the water's edge</td></tr>
<tr><td>Why it feels uncatalogued</td><td>No mammal its size lives upside down in a city; the hands are wrong</td><td>A star-nosed mole scaled up to a dog: familiar parts at the wrong size</td><td>A cave salamander at 2.4 m with six legs: real biology pushed past the possible</td></tr>
<tr><td>Steers clear of</td><td>Mothman (no wings, not tall, never looms); the gremlin (no grin, no ears)</td><td>Bigfoot (not upright, not furred-man); the gremlin</td><td>Every mammal look in the game: no fur at all</td></tr>
<tr><td>Fit with the current game</td><td>Needs ceiling routes and overhead vantages (new layout work)</td><td>Closest to today's hunched 1.25 m creature; fits existing vantages</td><td>Uses the culvert and drains; changes where the photo windows sit</td></tr>
</tbody></table></div></section>
<section class="band"><h2>Diagnostic features at a glance</h2><div class="diag" id="diag"></div></section>
<p class="pending">${PENDING}</p>
<footer>Concept sheet for the art goal "Get a final design for the monster" (L0 greybox). Reference only, not game art. Sheets per direction: ${links}</footer>`;
  const script = `
const colsEl = document.getElementById('cols');
const keyPose = [0, 0, 1];
DIRECTIONS.forEach((D, i) => {
  const c = document.createElement('div'); c.className = 'col';
  c.innerHTML = '<div class="eyebrow"></div><h2></h2><p class="kind"></p><canvas width="480" height="360"></canvas><canvas width="480" height="360"></canvas><p class="sub"></p><div class="size"></div>';
  c.querySelector('.eyebrow').textContent = 'Direction ' + D.letter;
  c.querySelector('h2').textContent = D.name; c.querySelector('.kind').textContent = D.kind;
  c.querySelector('.sub').textContent = D.pitch; c.querySelector('.size').textContent = D.height;
  colsEl.append(c);
  const cv = c.querySelectorAll('canvas');
  renderPoseCanvas(cv[0], D.poses[keyPose[i]].pose, { pad: 20 });
  renderPoseCanvas(cv[1], D.poses[3].pose, { pad: 20 });
});
{
  const cv = document.getElementById('line'), ctx = cv.getContext('2d'), s = 160, oy = 500;
  ctx.fillStyle = '#b9b3a6'; ctx.fillRect(0, oy, cv.width, 3);
  ctx.font = '22px "IBM Plex Mono", monospace'; ctx.fillStyle = '#6b6458';
  for (let m = 0; m <= 2.5; m += 0.5) { const y = oy - m * s; ctx.fillRect(16, y, 22, 2); ctx.fillText(m.toFixed(1) + ' m', 44, y + 8); }
  const figs = [{ pose: playerPose(), label: 'Player 1.8 m', opts: { ink: '#6b6458', eyes: false } },
    { pose: DIRECTIONS[0].poses[0].pose, label: 'A · hanging' }, { pose: DIRECTIONS[0].poses[2].pose, label: 'A · stood' },
    { pose: DIRECTIONS[1].poses[0].pose, label: 'B · sat up' }, { pose: DIRECTIONS[1].poses[1].pose, label: 'B · walking' },
    { pose: DIRECTIONS[2].poses[1].pose, label: 'C · head raised' }];
  let x = 240;
  for (const f of figs) { const b = bounds(f.pose), w = (b.x1 - b.x0) * s; drawPose(ctx, f.pose, s, x - b.x0 * s, oy, f.opts ?? {});
    ctx.fillStyle = '#15120f'; ctx.font = '600 21px "IBM Plex Sans", sans-serif'; ctx.fillText(f.label, x, oy + 34); x += Math.max(w, ctx.measureText(f.label).width) + 50; }
}
const diagEl = document.getElementById('diag');
DIRECTIONS.forEach((D) => {
  const c = document.createElement('div'); c.className = 'dcard';
  c.innerHTML = '<canvas width="640" height="360"></canvas><b></b><p></p>';
  c.querySelector('b').textContent = D.letter + ' · ' + D.diagnostics.map((d) => d.name).join(' · ');
  c.querySelector('p').textContent = D.diagnostics[1].why;
  diagEl.append(c);
  renderPoseCanvas(c.querySelector('canvas'), D.diagnostics[1].pose, { pad: 30, ground: false, opts: { ink: '#0d0b09', mark: '#d9cfb8' } });
});
`;
  return { body, script };
}

const titles = ['The Lodger', 'The Grubber', 'The Pale Drain'];
const files = ['lodger', 'grubber', 'pale-drain'];
for (let i = 0; i < 3; i++) { const { body, script } = directionSheet(i); writeFileSync(`${DIR}/${files[i]}.html`, page(`Tunnel Monster ${titles[i]}`, body, script)); }
const links = process.env.SHEET_LINKS ?? 'lodger.html · grubber.html · pale-drain.html (in docs/art/tunnel-monster-directions/)';
{ const { body, script } = compareSheet(links); writeFileSync(`${DIR}/compare.html`, page('Three Tunnel Monsters', body, script)); }

// Render each sheet to PNG (full page) for the repo and the captures folder.
const browser = await chromium.launch();
for (const f of [...files, 'compare']) {
  const pageB = await browser.newPage({ viewport: { width: 1240, height: 900 }, deviceScaleFactor: 1 });   // a fresh page per sheet
  const html = readFileSync(`${DIR}/${f}.html`, 'utf8');
  await pageB.setContent(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:14px system-ui}</style></head><body>${html}</body></html>`, { waitUntil: 'load' });
  await pageB.waitForTimeout(400);
  await pageB.screenshot({ path: `${DIR}/${f}.png`, fullPage: true });
  copyFileSync(`${DIR}/${f}.png`, `${media}/${f}.png`);
  console.log('rendered', f);
  await pageB.close();
}
await browser.close();
