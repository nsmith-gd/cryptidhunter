// Tunnel Monster art round captures (#190; #196 round 2; #219 round 3). Run: node tools/capture-t219.mjs [outDir] [round]
// Starts Vite, opens the creature gym (gyms/creature.html) with the fixed "sheet" rig (look bible v1:
// violet ambient, cold key, sodium rim lamp, ultramarine haze) and saves front / three-quarter / side
// at 2 m, rendered 960x540 (the bible's 540 rows) and upscaled x2. Same camera and light every round.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t219';
const round = process.argv[3] || 'r3';
mkdirSync(out, { recursive: true });
const PORT = 4719;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const c = process.env.C || 'a';
await page.goto(`http://localhost:${PORT}/gyms/creature.html?c=${c}&light=sheet&d=2&rows=540&fog=0.04&torch=0`);
await page.waitForFunction(() => window.__gym, null, { timeout: 90000 });
await page.addStyleTag({ content: '#cg-panel,#cg-read,#cg-help,#cg-cross,#back-to-menu{display:none!important}' });
const views = { front: 0, threequarter: -Math.PI / 4, side: -Math.PI / 2, ...(process.env.EXTRA ? { back: Math.PI } : {}) };
for (const [v, turn] of Object.entries(views)) {
  await page.evaluate((turn) => __gym.set({ turn, pitch: -0.14, yaw: 0 }), turn);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/cabbagetown-tunnel-monster-${round}-${v}.png` });
  console.log('saved', v, JSON.stringify(await page.evaluate(() => __gym.readout().features.map((f) => `${f.name}:${f.visible}`))));
}
// Face close-up: 1.2 m, same rig.
await page.evaluate(() => __gym.set({ turn: 0, d: 1.2, pitch: -0.1, yaw: 0 }));
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/cabbagetown-tunnel-monster-${round}-face.png` });
// Torch (#196 step 3): the sheet rig with the bible torch on, 4 m.
await page.evaluate(() => __gym.set({ turn: 0, d: 4, pitch: -0.12, yaw: 0, torch: true }));
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/cabbagetown-tunnel-monster-${round}-torch.png` });
await page.evaluate(() => __gym.set({ torch: false }));
console.log('tris', await page.evaluate(() => __gym.readout().tris));
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close();
server.kill();
