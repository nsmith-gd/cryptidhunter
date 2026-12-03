// #230: side-by-side sheets, same height, one image: our capture next to the closest reference.
// Run: node tools/sbs-t234.mjs   (after tools/capture-t234.mjs; needs the ballast/targets refs in /tmp/ballast-targets)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const O = '.ballast/media/t234/', T = process.env.TARGETS || '/tmp/ballast-targets/';
const uri = (p, t = 'png') => `data:image/${t};base64,${readFileSync(p).toString('base64')}`;
const sheets = [
  ['cabbagetown-tunnel-monster-r6-sbs.png', `${O}cabbagetown-tunnel-monster-r6-front.png`, `${T}971eb152f5-TorontoTunnel4.jpeg`, 'jpeg', 'Toronto Tunnel 4'],
  ['cabbagetown-tunnel-monster-r6-sbs-face.png', `${O}cabbagetown-tunnel-monster-r6-face.png`, `${T}ac0e64099a-TorontoTunnel3.png`, 'png', 'Toronto Tunnel 3'],
];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1930, height: 580 } });
for (const [name, ours, ref, t, label] of sheets) {
  await page.setContent(`<body style="margin:0;background:#0c0b1e;color:#e0dcd0;font:13px sans-serif;display:flex;gap:8px;padding:8px">
    <figure style="margin:0"><figcaption>Ours (round 6)</figcaption><img src="${uri(ours)}" style="height:540px"></figure>
    <figure style="margin:0"><figcaption>Reference: ${label}</figcaption><img src="${uri(ref, t)}" style="height:540px"></figure></body>`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: O + name, fullPage: true });
}
await browser.close();
