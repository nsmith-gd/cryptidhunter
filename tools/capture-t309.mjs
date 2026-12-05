// #309 The spare room's size and the home-screen camera: the gym's four camera presets (?clean&nolabels&cam=N)
// and the home screen between trips (tunnel.html?play&survival=fast, escape, Go home), at 1920x1080.
// Run: node tools/capture-t309.mjs <before|after> [outDir]   (outDir default docs/art/apartment-room-size/<tag>)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const tag = process.argv[2] || 'after', out = resolve(process.argv[3] || `docs/art/apartment-room-size/${tag}`);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4809);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 4000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [], info = {};
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/gyms/apartment.html?clean&nolabels&cam=1`);
  await page.waitForFunction(() => window.__apt?.ready, null, { timeout: 180000 });
  await page.waitForTimeout(1500);
  for (const n of [1, 2, 3, 4]) {
    await page.evaluate((n) => window.__apt.setCam(n), n);
    await page.waitForTimeout(900);
    info[`cam${n}`] = await page.evaluate(() => ({ pos: window.__apt.camera.position.toArray().map((v) => +v.toFixed(2)) }));
    await page.screenshot({ path: `${out}/cam${n}.png` });
  }
  await page.close();
  const home = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  home.on('pageerror', (e) => errors.push(e.message));
  await home.goto(`http://localhost:${PORT}/tunnel.html?play&survival=fast`);
  await home.waitForFunction(() => window.__l01?.photo, null, { timeout: 180000 });
  await home.evaluate(() => { const L = window.__l01; L.renderer.setAnimationLoop(null); L.escape('the maintenance ladder'); for (const el of document.querySelectorAll('.l01-screen')) if (el.id !== 'l01-end') el.classList.add('hidden'); });
  await home.click('#l01-to-camp');
  await home.waitForSelector('#l01-camp:not(.hidden) .camp', { timeout: 60000 });
  await home.waitForTimeout(4000);
  await home.screenshot({ path: `${out}/home.png` });
} finally {
  writeFileSync(`${out}/capture.json`, JSON.stringify({ info, errors }, null, 1));
  console.log(JSON.stringify({ info, errors }));
  await browser.close(); server.kill();
}
