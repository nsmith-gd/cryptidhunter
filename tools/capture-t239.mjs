// #239 captures: the camera and torch look at three fixed spots (torch on), the same before and after, plus a
// 4-frame strip of walking with the torch on (head bob and the held torch).
//   wall       up close to the brick wall of the west gallery, 1.2 m away
//   corridor   down the west gallery (the tunnel look camera 2 spot)
//   junction   the heron mural at the junction (the sewer captures' junction spot)
// Run: npx vite build && node tools/capture-t239.mjs <tag> [outDir] [distDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const tag = process.argv[2] || 'after', out = process.argv[3] || '.ballast/media/t239', dist = process.argv[4] || 'dist';
mkdirSync(out, { recursive: true });
const PORT = 4839;
// detached + kill(-pid): killing npx alone leaves vite preview holding the port, and the next run then
// silently captures the previous build.
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--outDir', dist], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const SPOTS = {
  wall: { cam: { x: 34, y: 10, dz: -0.8 }, look: { x: 34, y: 9, dz: 0 }, h: 1.4 },
  corridor: { cam: { x: 36, y: 10, dz: 0.3 }, look: { x: 14, y: 10, dz: 0.3 }, h: 1.5 },
  junction: { cam: { x: 33.5, y: 9.65 }, look: { x: 33.5, y: 10.49 }, h: 1.45 },
};
async function open() {
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  await page.evaluate(() => {
    const L = window.__l01; L.renderer.setAnimationLoop(null);
    for (const el of document.querySelectorAll('body > *:not(canvas)')) el.style.visibility = 'hidden';
    L.input.locked = true; if (!L.flashlight.on) L.flashlight.toggle();
  });
}
const place = (s) => page.evaluate((s) => {
  const L = window.__l01, w = (c) => ({ x: (c.x - 32 + 0.5) * 4, z: (c.y - 24 + 0.5) * 4 + (c.dz ?? 0) });
  const P = L.player, a = w(s.cam), b = w(s.look);
  for (let i = 0; i < 30; i++) { P.position.set(a.x, 0, a.z); P.velocity.set(0, 0, 0); P.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); P.pitch = Math.atan2(s.h - 1.53, Math.hypot(b.x - a.x, b.z - a.z) || 1); L.sim.step(); }
  L.sim.frame(0);
}, s);
await open();
for (const [k, s] of Object.entries(SPOTS)) {
  await place(s);
  await page.screenshot({ path: `${out}/t239-${k}-${tag}.png` });
  console.log('saved', k);
}
// Walking strip: walk west down the gallery with the torch on; four frames a quarter step apart.
await place(SPOTS.corridor);
const frames = [];
await page.evaluate(() => { const L = window.__l01; L.input.keys.add('KeyW'); for (let i = 0; i < 90; i++) L.sim.step(); });
for (let f = 0; f < 4; f++) {
  const o = await page.evaluate(() => { const L = window.__l01; for (let i = 0; i < 8; i++) L.sim.step(); L.sim.frame(0); return L.headBob?.offset ?? null; });
  if (o) console.log(`walk frame ${f + 1}: eye ${(o.y * 100).toFixed(1)} cm, sway ${(o.x * 100).toFixed(1)} cm`);
  const p = `${out}/t239-walk-${tag}-${f + 1}.png`; await page.screenshot({ path: p }); frames.push(p);
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close(); process.kill(-server.pid);
