// #312 Painted station materials and wall props: the four camera presets and a close-up of each station
// (?clean, no labels), plus the frame cost from the gym's own readout (draw calls, triangles) and the time
// to draw 30 frames from camera 1. Run before and after the change to compare.
// Run: npm run build && node tools/capture-t312.mjs <before|after> [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const tag = process.argv[2] || 'after', out = process.argv[3] || '.ballast/media/t312';
mkdirSync(out, { recursive: true });
const PORT = 4812;
const server = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', shell: process.platform === 'win32' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://localhost:${PORT}/gyms/apartment.html?clean&nolabels&cam=1`);
await page.waitForFunction(() => window.__apt?.ready, null, { timeout: 120000 });
await page.waitForTimeout(1500);
const cost = {};
for (const n of [1, 2, 3, 4]) {
  await page.evaluate((n) => window.__apt.setCam(n), n);
  await page.waitForTimeout(800);
  cost[`cam${n}`] = await page.evaluate(() => window.__apt.info);
  await page.screenshot({ path: `${out}/${tag}-cam${n}.png` }); console.log('cam', n, JSON.stringify(cost[`cam${n}`]));
}
for (const k of ['board', 'computer', 'shelf', 'bench', 'door']) {
  await page.evaluate((k) => window.__apt.closeup(k), k);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${tag}-closeup-${k}.png` }); console.log('closeup', k);
}
// Frame time (software GL here, so only the before/after ratio means anything).
cost.msPerFrame = await page.evaluate(async () => {
  const A = window.__apt; A.setCam(1); A.renderer.setAnimationLoop(null);
  const t0 = performance.now(); for (let i = 0; i < 30; i++) A.renderer.render(A.scene, A.camera); A.renderer.getContext().finish();
  return +((performance.now() - t0) / 30).toFixed(1);
});
console.log('ms per frame (cam 1, scene only)', cost.msPerFrame);
writeFileSync(`${out}/${tag}-cost.json`, JSON.stringify(cost, null, 2));
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close(); server.kill();
process.exit(errors.length ? 1 : 0);
