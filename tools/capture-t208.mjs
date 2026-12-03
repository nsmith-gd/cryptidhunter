// #208 tunnel lighting stills: the four framed look cameras (1 entrance collapse, 2 brick run, 3 junction,
// 4 exit shaft), the new look and the old (?noatmo), same camera and seed. Run after `npm run build`:
//   node tools/capture-t208.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t208';
mkdirSync(out, { recursive: true });
const PORT = 4508;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const NAMES = { 1: 'entrance-collapse', 2: 'brick-run', 3: 'junction', 4: 'exit-shaft' };
const errors = [];
for (const [variant, extra] of [['new', ''], ['old', '&noatmo']]) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { let locked = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true }); Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&seed=101&cleared${extra}`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
  await page.waitForFunction(() => __l01.input.locked);
  await page.evaluate(() => { for (const el of document.querySelectorAll('.l01-screen, #l01-hud, #l01-warn, #l01-pack, #l01-gym, #l01-cross, #l01-toast, #l01-prompt, #back-to-menu, #l01-notes')) el.style.display = 'none'; __l01.renderer.setAnimationLoop(null); });
  for (const n of [1, 2, 3, 4]) {
    await page.evaluate((n) => {
      const g = __l01, P = g.player;
      if (n === 1) g.collapseNow();
      const torch = n !== 3;                                   // the junction still: torch off, the figure against the lamp
      if (g.flashlight.on !== torch) g.flashlight.toggle();
      const m = g.creature.mesh;
      if (n === 3) { const c = { x: (32 - 32 + 0.5) * 4, z: (10 - 24 + 0.5) * 4 + 1.2 }; m.visible = true; m.position.set(c.x, 0, c.z); m.rotation.y = 0; m.traverse((o) => { o.visible = true; }); }
      else m.visible = false;
      for (let i = 0; i < 20; i++) { g.placeLookCamera(n); g.sim.step(); if (n === 3) { m.visible = true; m.position.set(0.5 * 4 - 0 + 0, 0, (10 - 24 + 0.5) * 4 + 1.2); } }
      g.placeLookCamera(n);
      g.sim.frame(0);
    }, n);
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/tunnel-${NAMES[n]}-${variant}.png` });
    console.log('saved', variant, n);
  }
  await page.close();
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close();
server.kill();
