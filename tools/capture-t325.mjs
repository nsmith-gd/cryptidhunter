// #325 Apartment fix list captures. Run: npx vite build --base=./ && node tools/capture-t325.mjs <outDir> <label>
// gyms/apartment.html at 540 rows: cams 5-9 and close views of each fix (night), then dawn views orbiting the
// kitchen cabinets and the TV. Files: <label>-<view>.png
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t325', label = process.argv[3] || 'after', only = process.argv[4] ? process.argv[4].split(',') : null;
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4625);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [];
// [name, preset, cam | { at: [x, z], look: [x, y, z], eye }]
const K = 7.48;   // the kitchenette's back wall (east)
const VIEWS = [
  ['cam5-hall', 'night', 5], ['cam6-living', 'night', 6], ['cam7-kitchen', 'night', 7], ['cam8-hall', 'night', 8], ['cam9-office', 'night', 9],
  ['fridge', 'night', { at: [5.9, -2.3], look: [K - 0.3, 0.95, -3.3] }],
  ['sink', 'night', { at: [6.35, -1.2], look: [K - 0.3, 0.86, -1.45], eye: 1.62 }],
  ['sofa', 'night', { at: [3.1, -1.0], look: [4.85, 0.5, -1.3] }],
  ['hall-runner', 'night', { at: [5.6, -4.6], look: [2.0, 0.0, -4.6] }],
  ['office-rug', 'night', { at: [1.3, -3.3], look: [-0.6, 0.0, -0.9] }],
  ['cabinets-zfight', 'night', { at: [6.6, -0.6], look: [K, 1.4, -2.2] }],
  ['dawn-cabinets-a', 'dawn', { at: [6.0, -0.4], look: [K, 1.2, -2.0] }],
  ['dawn-cabinets-b', 'dawn', { at: [5.8, -2.2], look: [K, 1.2, -2.2] }],
  ['dawn-cabinets-c', 'dawn', { at: [6.0, -3.4], look: [K, 1.2, -2.0] }],
  ['dawn-tv-a', 'dawn', { at: [4.0, -0.4], look: [1.9, 0.75, -1.35] }],
  ['dawn-tv-b', 'dawn', { at: [3.4, -2.2], look: [1.9, 0.75, -1.35] }],
  ['dawn-living', 'dawn', 6],
];
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(180000);
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/gyms/apartment.html?rows=540&clean`);
await page.waitForFunction(() => window.__apt?.ready);
await page.waitForTimeout(2500);
await page.evaluate(() => { for (const id of ['ap-panel', 'ap-help', 'ap-read']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } });
for (const [name, preset, v] of VIEWS) {
  if (only && !only.some((o) => name.includes(o))) continue;
  await page.evaluate(([preset, v]) => {
    const a = __apt; if (a.lighting.state.preset !== preset) { a.lighting.preset(preset); a.apply(); }
    if (typeof v === 'number') { a.setCam(v); return; }
    const eye = v.eye ?? 1.6; a.pos.set(v.at[0], eye, v.at[1]);
    const dx = v.look[0] - v.at[0], dz = v.look[2] - v.at[1];
    a.yaw = Math.atan2(-dx, -dz); a.pitch = Math.atan2(v.look[1] - eye, Math.hypot(dx, dz)); a.state.cam = 0;
  }, [preset, v]);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/${label}-${name}.png` });
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'captured, no page errors');
await browser.close(); server.kill();
