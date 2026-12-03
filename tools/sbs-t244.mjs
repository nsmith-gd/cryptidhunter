// #244: side-by-side sheet, same height, one image: round 6's pump room next to the Zellers wallpaper
// (one warm pool in a dark night, the critic's target for this round).
// Run: node tools/sbs-t244.mjs   (after `node tools/capture-sewers.mjs 6 .ballast/media/t244`; needs the
// ballast/targets refs in /tmp/ballast-targets, or TARGETS=<dir>)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const O = '.ballast/media/t244/', T = process.env.TARGETS || '/tmp/ballast-targets/';
const uri = (p, t = 'png') => `data:image/${t};base64,${readFileSync(p).toString('base64')}`;
const sheets = [
  ['cabbagetown-sewers-r6-sbs.png', `${O}cabbagetown-sewers-r6-pump-room.png`, `${T}73a26568c2-zellers-4k-wp.png`, 'png', 'Zellers 4K wallpaper'],
];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1930, height: 580 } });
for (const [name, ours, ref, t, label] of sheets) {
  await page.setContent(`<body style="margin:0;background:#101820;color:#e0dcd0;font:13px sans-serif;display:flex;gap:8px;padding:8px">
    <figure style="margin:0"><figcaption>Ours (round 6, pump room)</figcaption><img src="${uri(ours)}" style="height:540px"></figure>
    <figure style="margin:0"><figcaption>Reference: ${label}</figcaption><img src="${uri(ref, t)}" style="height:540px"></figure></body>`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: O + name, fullPage: true });
}
await browser.close();
