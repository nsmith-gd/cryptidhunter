// #233: side-by-side sheets, same height, one image: our capture next to the closest reference, plus a
// round 3 vs round 4 close crop of the brick (the texture-density change).
// Run: node tools/sbs-t233.mjs   (after tools/capture-sewers.mjs 4 .ballast/media/t233; refs in /tmp/ballast-targets)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const O = '.ballast/media/t233/', T = process.env.TARGETS || '/tmp/ballast-targets/';
const uri = (p) => `data:image/${p.endsWith('.png') ? 'png' : 'jpeg'};base64,${readFileSync(p).toString('base64')}`;
const sheets = [
  ['cabbagetown-sewers-r4-sbs.png', `${O}cabbagetown-sewers-r4-pump-room.png`, 'Ours (round 4): pump room', `${T}9c22ffffd8-lowpol-pix3.jpeg`, 'Reference: lowpol pix3 (source unknown)'],
  ['cabbagetown-sewers-r4-sbs-corridor.png', `${O}cabbagetown-sewers-r4-start.png`, 'Ours (round 4): start corridor', `${T}971eb152f5-TorontoTunnel4.jpeg`, 'Reference: Toronto Tunnel 4 (source unknown)'],
];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1930, height: 580 } });
for (const [name, ours, a, ref, b] of sheets) {
  await page.setContent(`<body style="margin:0;background:#0c0b1e;color:#e0dcd0;font:13px sans-serif;display:flex;gap:8px;padding:8px">
    <figure style="margin:0"><figcaption>${a}</figcaption><img src="${uri(ours)}" style="height:540px"></figure>
    <figure style="margin:0"><figcaption>${b}</figcaption><img src="${uri(ref)}" style="height:540px"></figure></body>`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: O + name, fullPage: true });
}
await page.setViewportSize({ width: 1232, height: 580 });
// Texture density: the same wall crop of the pump-room view, round 3 and round 4, nearest-scaled x2.
const crop = (p) => `<div style="width:600px;height:540px;overflow:hidden;position:relative"><img src="${uri(p)}" style="position:absolute;left:-${2 * 1510}px;top:-${2 * 280}px;width:3840px;image-rendering:pixelated"></div>`;
await page.setContent(`<body style="margin:0;background:#0c0b1e;color:#e0dcd0;font:13px sans-serif;display:flex;gap:8px;padding:8px">
  <figure style="margin:0"><figcaption>Round 3 brick (32 texels/m), pump room, x2</figcaption>${crop('.ballast/media/t220/cabbagetown-sewers-r3-pump-room.png')}</figure>
  <figure style="margin:0"><figcaption>Round 4 brick (64 texels/m, painted per brick), same view, x2</figcaption>${crop(`${O}cabbagetown-sewers-r4-pump-room.png`)}</figure></body>`);
await page.waitForTimeout(300);
await page.screenshot({ path: O + 'cabbagetown-sewers-r4-detail.png', fullPage: true });
await browser.close();
