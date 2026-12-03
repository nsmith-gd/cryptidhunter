// #236: side-by-side sheet, same height, one image: round 5's pump room next to lowpol pix3, the closest
// reference for lamp-lit painted brick (the same pairing as round 4's sheet).
// Run: node tools/sbs-t236.mjs   (after `node tools/capture-sewers.mjs 5 .ballast/media/t236`; needs the
// ballast/targets refs in /tmp/ballast-targets, or TARGETS=<dir>)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const O = '.ballast/media/t236/', T = process.env.TARGETS || '/tmp/ballast-targets/';
const uri = (p, t = 'png') => `data:image/${t};base64,${readFileSync(p).toString('base64')}`;
const sheets = [
  ['cabbagetown-sewers-r5-sbs.png', `${O}cabbagetown-sewers-r5-pump-room.png`, `${T}9c22ffffd8-lowpol-pix3.jpeg`, 'jpeg', 'lowpol pix3'],
];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1930, height: 580 } });
for (const [name, ours, ref, t, label] of sheets) {
  await page.setContent(`<body style="margin:0;background:#101820;color:#e0dcd0;font:13px sans-serif;display:flex;gap:8px;padding:8px">
    <figure style="margin:0"><figcaption>Ours (round 5, pump room)</figcaption><img src="${uri(ours)}" style="height:540px"></figure>
    <figure style="margin:0"><figcaption>Reference: ${label}</figcaption><img src="${uri(ref, t)}" style="height:540px"></figure></body>`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: O + name, fullPage: true });
}
await browser.close();
