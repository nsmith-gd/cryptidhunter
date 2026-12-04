// #304 Spare room gym stills: the four camera presets (?clean, labels on), one dusk frame, one HUD frame,
// and a short WASD walk check (the walls stop you).
// Run: npm run build && node tools/capture-t304.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t304';
mkdirSync(out, { recursive: true });
const PORT = 4804;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const shot = async (url, file) => {
  await page.goto(`http://localhost:${PORT}/gyms/apartment.html${url}`);
  await page.waitForFunction(() => window.__apt?.ready, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${file}` });
  console.log('shot', file);
};
for (const n of [1, 2, 3, 4]) await shot(`?clean&cam=${n}`, `t304-cam${n}.png`);
await shot('?clean&cam=1&window=dusk', 't304-cam1-dusk.png');
await shot('?cam=1', 't304-hud.png');
// Walk: hold W from cam 1 for 4 s; the front-to-back walk must stop at the back wall.
const walk = await page.evaluate(async () => {
  const A = window.__apt; A.yaw = Math.PI; A.pitch = 0;   // face -Z ... then +Z
  A.yaw = 0; const z0 = A.pos.z;
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
  await new Promise((r) => setTimeout(r, 4000));
  dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
  return { z0, z1: A.pos.z, x: A.pos.x };
});
console.log('walk (yaw 0 = towards -Z, the door wall)', JSON.stringify(walk));
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close(); server.kill();
