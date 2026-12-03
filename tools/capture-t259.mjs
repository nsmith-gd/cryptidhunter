// #259 captures: six fixed spots along the route, before (?nodetail259) and after, torch on.
//   drip-*   three drip spots framed so the ceiling source and the puddle are both in view, caught with a drop
//            in the air (and a close-up of each source)
//   route-*  three stretches of the walk to the ladder (salt blooms, mortar loss, grime band, fixtures, litter)
// Also the frame cost: draw calls, triangles and ms per frame at each spot, before and after (perf.json).
// Run: node tools/capture-t259.mjs [outDir]   (runs the Vite dev server on this checkout)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t259';
mkdirSync(out, { recursive: true });
const PORT = 4859;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [];
// Drip spots by world position of the source (x, z) and the side to stand on; route spots by cell.
const SPOTS = {
  'drip-crack': { drip: [0.9, -61.5] },
  'drip-stalactite': { drip: [2.8, -74.5] },
  'drip-pipe': { drip: [54.8, -14.5] },
  'route-gallery': { cam: { x: 51, y: 10, dz: 0.6 }, look: { x: 57, y: 10 }, h: 1.2 },
  'route-west': { cam: { x: 52, y: 20 }, look: { x: 45, y: 20, dz: 0.8 }, h: 1.0 },
  'route-exit-turn': { cam: { x: 52, y: 33 }, look: { x: 52, y: 39 }, h: 1.3 },
};
async function open(flag) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&nofauna&rows=540${flag}`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 180000 });
  await page.waitForFunction(() => window.__l01.warmup?.ready, null, { timeout: 300000 });   // #253: every shader compiled, the grade settled
  await page.evaluate(() => {
    const L = window.__l01; L.renderer.setAnimationLoop(null);
    for (const el of document.querySelectorAll('body > *:not(canvas)')) el.style.visibility = 'hidden';
    L.input.locked = true; if (!L.flashlight.on) L.flashlight.toggle();
    L.collapseNow();
    if (L.creature?.model) L.creature.model.visible = false; if (L.creature?.mesh) L.creature.mesh.visible = false;
    if (L.headBob) L.headBob.amp = 0;
  });
  return page;
}
const place = (page, s) => page.evaluate((s) => {
  const L = window.__l01, P = L.player, g = L.layout.grid;
  const cell = (x, z) => ({ x: Math.floor(x / 4 + 32), y: Math.floor(z / 4 + 24) }), isOpen = (x, z) => { const c = cell(x, z); return c.x >= 0 && c.y >= 0 && g[c.y * 64 + c.x] > 0; };
  let a, b, pitch;
  if (s.drip) {
    const [x, z] = s.drip;
    // Stand 5 m off (vault source and puddle both in frame) along whichever way the tunnel runs, looking at the drip point at mid-height.
    const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]].filter(([dx, dz]) => isOpen(x + dx * 5, z + dz * 5) && isOpen(x + dx * 2.5, z + dz * 2.5));
    const [dx, dz] = dirs[0] ?? [0, 1];
    a = { x: x + dx * 5, z: z + dz * 5 }; b = { x, z }; pitch = 0.05;
  } else {
    const w = (c) => ({ x: (c.x - 32 + 0.5) * 4 + (c.dx ?? 0), z: (c.y - 24 + 0.5) * 4 + (c.dz ?? 0) });
    a = w(s.cam); b = w(s.look); pitch = Math.atan2(s.h - 1.53, Math.hypot(b.x - a.x, b.z - a.z) || 1);
  }
  for (let i = 0; i < 30; i++) { P.position.set(a.x, 0, a.z); P.velocity.set(0, 0, 0); P.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); P.pitch = pitch; L.sim.step(); }
  for (let k = 0; k < 300; k++) L.sim.frame(1 / 60);   // the grade and the eye adaptation settle over rendered frames
  // With a source here, run frames until its drop is in the air (well below the source), so the shot shows one falling.
  const src = s.drip && L.dripSources?.sources.find((q) => Math.hypot(q.x - s.drip[0], q.z - s.drip[1]) < 0.6);
  if (src) for (let k = 0; k < 600 && !(src.phase === 'fall' && src.y < src.from - 0.8); k++) L.sim.frame(1 / 60);
  // The frame cost here: draw calls and triangles of one frame, and ms over 30 frames.
  const info = L.renderer.info.render, calls = info.calls, tris = info.triangles;
  const t0 = performance.now(); for (let k = 0; k < 10; k++) L.renderer.render(L.scene, L.camera); const ms = (performance.now() - t0) / 10;
  if (src) { src.phase = 'fall'; src.y = src.from - 1.0; src.v = 3; }
  L.sim.frame(0);   // the timing renders above skip the post: present a whole graded frame for the shot
  return { calls, tris, ms: +ms.toFixed(1), src: src ? src.kind : null };
}, s);
const perf = {};
for (const [tag, flag] of [['before', '&nodetail259'], ['after', '']]) {
  const page = await open(flag);
  for (const [k, s] of Object.entries(SPOTS).filter(([k]) => !process.env.ONLY || k.startsWith(process.env.ONLY))) {
    const r = await place(page, s);
    perf[`${k}-${tag}`] = r;
    await page.screenshot({ path: `${out}/t259-${k}-${tag}.png` });
    console.log('saved', k, tag, JSON.stringify(r));
  }
  await page.close();
}
writeFileSync(`${out}/perf.json`, JSON.stringify(perf, null, 1));
console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 3))}` : 'no page errors');
await browser.close();
process.kill(-server.pid);
