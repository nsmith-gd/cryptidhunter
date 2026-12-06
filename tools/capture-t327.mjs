// #327 Apartment detail pass: night stills from the gym cameras (5-9 by default: #326 added 9) and close-ups of the walls (trim,
// switches, outlets). node tools/capture-t327.mjs <prefix> [outDir] [cams...]
import { createServer } from 'vite';
import { createRequire } from 'module';
import { mkdirSync, writeFileSync } from 'fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const prefix = process.argv[2] ?? 'after', out = process.argv[3] ?? '.ballast/media/t327';
const cams = process.argv.slice(4).map(Number); if (!cams.length) cams.push(5, 6, 7, 8, 9);
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 4827 }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto('http://localhost:4827/gyms/apartment.html?clean&nolabels');
await page.waitForFunction(() => window.__apt?.room, null, { timeout: 90000 });
await page.waitForTimeout(1500);
const stats = {};
for (const n of cams) {
  const ok = await page.evaluate((n) => { const a = window.__apt; if (!a.CAMS[n]) return false; a.setCam(n); return true; }, n);
  if (!ok) continue;
  await page.waitForTimeout(600);
  stats[n] = await page.evaluate(() => { const i = window.__apt.renderer.info.render; return { calls: i.calls, triangles: i.triangles }; });
  await page.screenshot({ path: `${out}/${prefix}-cam${n}.png` });
}
// Wall close-ups: stand in the room, look square at a wall (plaster, skirting, trim, a switch or outlet).
const WALLS = [
  { name: 'hall-south-wall', at: [2.4, -4.3], look: [2.4, 0.9, -5.5] },
  { name: 'living-doorway-trim', at: [3.7, -2.4], look: [3.7, 1.2, -3.7] },
  { name: 'living-shared-wall', at: [3.4, 0.0], look: [1.8, 0.8, 0.0] },
  { name: 'kitchen-wall', at: [5.9, -2.9], look: [7.6, 1.1, -3.4] },
  // the step 2 fixtures and step 4 dressing, close up
  { name: 'kitchen-counter', at: [6.0, -1.7], look: [7.3, 0.95, -1.7] },
  { name: 'bookshelf', at: [5.15, -1.9], look: [5.15, 0.95, -3.6] },
  { name: 'floor-lamp-and-poster', at: [5.6, -0.4], look: [7.4, 1.3, 0.2] },
  { name: 'lake-print-over-tv', at: [3.9, -1.3], look: [1.8, 1.4, -1.3] },
  { name: 'plant-and-snapshot', at: [4.6, -0.6], look: [3.9, 0.9, 1.1] },
  { name: 'hall-night-light', at: [0.3, -4.9], look: [0.3, 0.35, -3.7] },
  { name: 'board-kicker-can', at: [-0.75, -1.6], look: [-0.75, 2.3, 0.75] },
];
for (const w of WALLS) {
  await page.evaluate((w) => { const a = window.__apt; a.CAMS[99] = { name: w.name, at: w.at, look: w.look }; a.setCam(99); delete a.CAMS[99]; }, w);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/${prefix}-wall-${w.name}.png` });
}
console.log('stats', JSON.stringify(stats));
console.log(errs.length ? errs.join('\n') : 'no page errors');
await browser.close(); await server.close();
