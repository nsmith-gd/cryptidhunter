// #205: put the tunnel look gym's four reference cameras (AFTER and BEFORE) next to the #204 board each one
// is framed to match. Run after tools/check-t205.mjs: node tools/compare-t205.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const uri = (p) => `data:image/png;base64,${readFileSync(p).toString('base64')}`;
const B = '.ballast/media/t204/', O = '.ballast/media/t205/';
const rows = [
  [1, 'board-1-target-A-warm-torch-on-brick.png', 'Brick run vs board A (warm torch-on-brick)'],
  [2, 'board-1-target-A-warm-torch-on-brick.png', 'Junction sign vs board A'],
  [3, 'board-2-target-B-cold-sodium-wet-concrete.png', 'Storm drain vs board B (cold shaft, wet concrete)'],
  [4, 'board-3-target-C-near-black-one-key.png', 'Collapse vs board C (near-black, one key)'],
];
const html = `<body style="margin:0;background:#0c0b1e;color:#e0dcd0;font:16px monospace;width:2400px">${rows.map(([n, b, t]) => `
  <div style="padding:10px 14px 4px">${t}</div>
  <div style="display:flex;gap:8px;padding:0 14px 12px">
    <figure style="margin:0"><img src="${uri(B + b)}" style="height:330px"><figcaption>reference board</figcaption></figure>
    <figure style="margin:0"><img src="${uri(`${O}cam${n}-after.png`)}" style="height:330px"><figcaption>gym AFTER (new materials)</figcaption></figure>
    <figure style="margin:0"><img src="${uri(`${O}cam${n}-before.png`)}" style="height:330px"><figcaption>gym BEFORE (old materials)</figcaption></figure>
  </div>`).join('')}</body>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 2400, height: 800 } });
await page.setContent(html); await page.waitForTimeout(300);
await page.screenshot({ path: `${O}compare-vs-board.png`, fullPage: true });
await browser.close();
