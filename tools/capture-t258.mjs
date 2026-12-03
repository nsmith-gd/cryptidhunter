// #258 the torch in play vs the tunnel look gym: the same four spots (the gym's reference cameras), torch on, from
// the gym and from Level 1 (tunnel.html?play, the player stood on the gym camera's spot and looking the same way).
// Run: npm run build && node tools/capture-t258.mjs <label> [outDir]   -> <label>-cam<N>-gym.png / -play.png
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const label = process.argv[2] || 'now', out = process.argv[3] || '.ballast/media/t258';
mkdirSync(out, { recursive: true });
const PORT = 4858;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const cams = [];
for (const n of [1, 2, 3, 4, 5]) {   // 5: cam 1's spot turned to face the side wall 2 m off (the torch pool up close)
  await page.goto('about:blank');
  await page.goto(`http://localhost:${PORT}/gyms/tunnel-look.html?cam=${n === 5 ? 1 : n}&seed=101`);
  await page.waitForFunction(() => window.__look, null, { timeout: 120000 });
  await page.addStyleTag({ content: '#tl-panel,#tl-read,#tl-help,#back-to-menu{display:none!important}' });
  await page.waitForTimeout(1500);
  const c = await page.evaluate((n) => { const L = window.__look; L.renderer.setAnimationLoop(null); if (n === 5) { L.yaw += Math.PI / 2; L.pitch = -0.12; } L.frame(); return { x: L.pos.x, y: L.pos.y, z: L.pos.z, yaw: L.yaw, pitch: L.pitch }; }, n);
  cams.push(c);
  await page.screenshot({ path: `${out}/${label}-cam${n}-gym.png` });
}
for (const [i, c] of cams.entries()) {
  if (process.env.ONLY_CAM && Number(process.env.ONLY_CAM) !== i + 1) continue;
  await page.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101&cleared`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  await page.evaluate((c) => {
    const L = window.__l01; L.renderer.setAnimationLoop(null);
    for (const el of document.querySelectorAll('body > *:not(canvas)')) if (!el.id?.startsWith('build-stamp')) el.style.visibility = 'hidden';
    L.input.locked = true; L.creature.ai.mesh.visible = false;
    if (!L.flashlight.on) L.flashlight.toggle();
    const P = L.player;
    for (let k = 0; k < 20; k++) { P.position.set(c.x, 0, c.z); P.velocity?.set(0, 0, 0); P.yaw = c.yaw; P.pitch = c.pitch; L.sim.step(); }
    L.sim.frame(0);
  }, c);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${label}-cam${i + 1}-play.png` });
}
console.log('saved', label, errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close(); server.kill();
