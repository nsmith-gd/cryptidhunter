// #240 captures: the entrance collapse, before and after the rubble rework, torch on.
//   spawn   from where you start (the start cell), turned round to face the stair you came down
//   near    2 m from the front of the spill, looking up into the heap
//   kit     (after only, needs src/l01/rubbleKit.js) a sheet of the rubble kit pieces, each on its own
// Run: node tools/capture-t240.mjs <tag> [outDir]   (runs the Vite dev server on this checkout)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, existsSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const tag = process.argv[2] || 'after', out = process.argv[3] || '.ballast/media/t240';
mkdirSync(out, { recursive: true });
const PORT = 4840;
// detached + kill(-pid): killing npx alone leaves vite holding the port.
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
// Cells are 4 m; the stair is cell (32, 1), you start at (32, 3), the foot of the slope is about 2.2 m south of the stair's centre.
const SPOTS = {
  spawn: { cam: { x: 32, y: 3 }, look: { x: 32, y: 1, dz: 0.6 }, h: 1.1 },
  near: { cam: { x: 32, y: 2, dz: 0.25 }, look: { x: 32, y: 1, dz: 0.4 }, h: 1.2 },
};
await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101`);
await page.waitForFunction(() => window.__l01, null, { timeout: 180000 });
await page.evaluate(() => {
  const L = window.__l01; L.renderer.setAnimationLoop(null);
  for (const el of document.querySelectorAll('body > *:not(canvas)')) el.style.visibility = 'hidden';
  L.input.locked = true; if (!L.flashlight.on) L.flashlight.toggle();
  L.collapseNow();
});
for (const [k, s] of Object.entries(SPOTS)) {
  await page.evaluate((s) => {
    const L = window.__l01, w = (c) => ({ x: (c.x - 32 + 0.5) * 4, z: (c.y - 24 + 0.5) * 4 + (c.dz ?? 0) });
    const P = L.player, a = w(s.cam), b = w(s.look);
    if (L.headBob) L.headBob.amp = 0;
    for (let i = 0; i < 40; i++) { P.position.set(a.x, 0, a.z); P.velocity.set(0, 0, 0); P.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); P.pitch = Math.atan2(s.h - 1.53, Math.hypot(b.x - a.x, b.z - a.z) || 1); L.sim.step(); }
    L.sim.frame(0);
  }, s);
  await page.screenshot({ path: `${out}/t240-${k}-${tag}.png` });
  console.log('saved', k);
}
// The kit sheet: every piece on a grid, in a scene of its own, under a plain warm key and a cold fill.
if (tag === 'after' && existsSync('src/l01/rubbleKit.js')) {
  await page.setViewportSize({ width: 1600, height: 900 });
  const names = await page.evaluate(async () => {
    const L = window.__l01, THREE = L.THREE;
    const kit = await import('/src/l01/rubbleKit.js');
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#14181c');
    const pieces = kit.rubbleKitPieces();
    const cols = 5, gap = 1.6;
    pieces.forEach((p, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      const box = new THREE.Box3().setFromObject(p.object), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
      const s = 1.1 / Math.max(size.x, size.y, size.z, 0.3);
      const holder = new THREE.Group(); holder.add(p.object); p.object.position.sub(ctr); holder.scale.setScalar(s);
      holder.position.set((c - (cols - 1) / 2) * gap, -(r - 1) * gap * 0.9 + 0.25, 0); holder.rotation.set(0.35, -0.5, 0);
      scene.add(holder);
    });
    scene.add(new THREE.HemisphereLight('#c0c8d0', '#3a3028', 3.0));
    const key = new THREE.DirectionalLight('#fff2c0', 6); key.position.set(2, 3, 4); scene.add(key);
    const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 100); cam.position.set(0, 0, 10.5); cam.lookAt(0, 0, 0);
    const R = L.renderer, prevExp = R.toneMappingExposure;
    R.setSize(1600, 900, false); R.toneMappingExposure = 1; R.render(scene, cam);
    const url = R.domElement.toDataURL('image/png'); R.toneMappingExposure = prevExp;
    window.__kitPng = url;
    return pieces.map((p) => p.name);
  });
  const url = await page.evaluate(() => window.__kitPng);
  const { writeFileSync } = await import('node:fs');
  writeFileSync(`${out}/t240-kit-raw.png`, Buffer.from(url.split(',')[1], 'base64'));
  writeFileSync(`${out}/t240-kit-names.json`, JSON.stringify(names));
  console.log('kit', names.join(', '));
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close(); process.kill(-server.pid);
