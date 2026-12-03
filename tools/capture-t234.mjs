// Tunnel Monster round 6 captures (#234; same cameras as rounds 4-5) in the look kit's look-development scene (lookdev.html, the
// bible's palette, materials, lights and post). Run: node tools/capture-t234.mjs [outDir] [round]
// Saves front / three-quarter / side from the "close" camera (2.4 m), the "play" camera (8 m, eye height)
// and, for the torch reveal, the creature gym's sheet rig with the bible torch at 4 m.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t234';
const round = process.argv[3] || 'r6';
mkdirSync(out, { recursive: true });
const PORT = 4734;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/lookdev.html?subject=tunnel-monster&cam=close&angle=0&clean&rows=540`);
await page.waitForFunction(() => window.__lookdev, null, { timeout: 90000 });
await page.evaluate(() => window.__lookdev.ready);
await page.addStyleTag({ content: '#back-to-menu{display:none!important}' });
const views = { front: 0, threequarter: 45, side: 90 };
for (const [v, deg] of Object.entries(views)) {
  await page.evaluate((deg) => { __lookdev.setCam('close'); __lookdev.setAngle(deg); }, deg);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/cabbagetown-tunnel-monster-${round}-${v}.png` });
  console.log('saved', v);
}
await page.evaluate(() => { __lookdev.setCam('play'); __lookdev.setAngle(20); });
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/cabbagetown-tunnel-monster-${round}-play.png` });
if (!process.env.NOTORCH) {
  await page.goto(`http://localhost:${PORT}/gyms/creature.html?c=a&light=sheet&d=4&rows=540&fog=0.04&torch=1`);
  await page.waitForFunction(() => window.__gym, null, { timeout: 90000 });
  await page.addStyleTag({ content: '#cg-panel,#cg-read,#cg-help,#cg-cross,#back-to-menu{display:none!important}' });
  await page.evaluate(() => __gym.set({ turn: 0, d: 4, pitch: -0.12, yaw: 0, torch: true }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/cabbagetown-tunnel-monster-${round}-torch.png` });
  console.log('tris', await page.evaluate(() => __gym.readout().tris));
  await page.evaluate(() => __gym.set({ turn: 0, d: 1.2, pitch: -0.1, yaw: 0, torch: false }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/cabbagetown-tunnel-monster-${round}-face.png` });
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close();
server.kill();
