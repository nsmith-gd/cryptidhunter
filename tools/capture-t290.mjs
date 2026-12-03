// #290 The reveal staging, from the pump-room doorway with the torch off: the creature at its reveal spot in
// front of the wheel, in its reveal pose, seen from 8-10 m. Run: npm run build && node tools/capture-t290.mjs <tag> [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const tag = process.argv[2] || 'now', out = process.argv[3] || '.ballast/media/t290';
mkdirSync(out, { recursive: true });
const PORT = 4819;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101`);
await page.waitForFunction(() => window.__l01?.warmup?.ready, null, { timeout: 300000 });
const SHOTS = [{ name: 'doorway-9m', dist: 9, creature: true }, { name: 'doorway-9m-empty', dist: 9, creature: false }, { name: 'doorway-6m', dist: 6.5, creature: true }];
for (const s of SHOTS) {
  const info = await page.evaluate((s) => {
    const L = window.__l01;
    L.renderer.setAnimationLoop(null);
    for (const el of document.querySelectorAll('body > *:not(canvas)')) el.style.visibility = 'hidden';
    L.input.locked = true;
    const R = L.creature.ai.tunnel.reveal, at = R.at, room = R.room;
    // From the reveal spot back out through the room toward the east doorway.
    const dx = room.x - at.x, dz = room.z - at.z, d = Math.hypot(dx, dz) || 1;
    const cam = { x: at.x + (dx / d) * s.dist, z: at.z + (dz / d) * s.dist };
    const P = L.player; P.position.set(cam.x, 0, cam.z);
    P.yaw = Math.atan2(-(at.x - cam.x), -(at.z - cam.z)); P.pitch = Math.atan2(1.0 - 1.6, s.dist);
    if (L.flashlight.on) L.flashlight.toggle();
    for (let i = 0; i < 30; i++) { P.position.set(cam.x, 0, cam.z); L.sim.step(); }
    const mesh = L.creature.ai.mesh;
    mesh.visible = s.creature; mesh.traverse((o) => { o.visible = s.creature ? true : o.visible; });
    if (s.creature) { mesh.position.set(at.x, 0, at.z); mesh.rotation.y = Math.atan2(-(cam.x - at.x), -(cam.z - at.z)); }
    L.camera.updateMatrixWorld();
    L.sim.frame(0);
    return { cam, at: { x: +at.x.toFixed(2), z: +at.z.toFixed(2) }, dist: +Math.hypot(cam.x - at.x, cam.z - at.z).toFixed(1) };
  }, s);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/t290-${tag}-${s.name}.png` });
  console.log(s.name, JSON.stringify(info));
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close(); server.kill();
