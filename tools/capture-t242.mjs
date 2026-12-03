// #242 captures: the lived-in tunnel.
//   stretches   four stretches of the route, torch on: before (?nolivedin) and after
//   sheet       (after only) each of the six interactables at rest and moving, close up
// Run: node tools/capture-t242.mjs [outDir]   (runs the Vite dev server on this checkout)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t242';
mkdirSync(out, { recursive: true });
const PORT = 4842;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errors = [];
// Cells: x, y (+dx/dz metres). h: height looked at.
const STRETCHES = {
  start: { cam: { x: 32, y: 4 }, look: { x: 32, y: 9 }, h: 1.4 },          // the first run south, the work lamp
  gallery: { cam: { x: 51, y: 10, dz: 0.6 }, look: { x: 57, y: 10 }, h: 1.2 },   // the east gallery, the valve
  west: { cam: { x: 52, y: 20 }, look: { x: 45, y: 20, dz: 0.8 }, h: 1.0 },  // west from the grate, the tarp
  exitTurn: { cam: { x: 52, y: 33 }, look: { x: 52, y: 39 }, h: 1.3 },     // the turn to SHAFT 4, the breaker
};
async function open(flag) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101&nofauna${flag}`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 180000 });
  await page.evaluate(() => {
    const L = window.__l01; L.renderer.setAnimationLoop(null);
    for (const el of document.querySelectorAll('body > *:not(canvas)')) el.style.visibility = 'hidden';
    L.input.locked = true; if (!L.flashlight.on) L.flashlight.toggle();
    L.collapseNow();
    if (L.creature?.model) L.creature.model.visible = false;
  });
  return page;
}
const place = (page, s, pre) => page.evaluate(({ s, pre }) => {
  const L = window.__l01, w = (c) => ({ x: (c.x - 32 + 0.5) * 4 + (c.dx ?? 0), z: (c.y - 24 + 0.5) * 4 + (c.dz ?? 0) });
  const P = L.player, a = w(s.cam), b = w(s.look);
  if (L.headBob) L.headBob.amp = 0;
  for (let i = 0; i < 30; i++) { P.position.set(a.x, 0, a.z); P.velocity.set(0, 0, 0); P.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); P.pitch = Math.atan2(s.h - 1.53, Math.hypot(b.x - a.x, b.z - a.z) || 1); L.sim.step(); }
  if (pre && L.livedIn) {
    const ctx = { camera: L.camera, pos: P.position, torchOn: true };
    if (pre.use) for (const id of pre.use) L.livedIn.use(id, ctx);
    for (let t = 0; t < (pre.run ?? 0); t += 1 / 60) L.livedIn.update(1 / 60, ctx);
  }
  L.sim.frame(0);

}, { s, pre });

// Before / after stretches.
for (const [tag, flag] of [['before', '&nolivedin'], ['after', '']]) {
  const page = await open(flag);
  for (const [k, s] of Object.entries(STRETCHES)) {
    await place(page, s, tag === 'after' && k === 'exitTurn' ? { use: ['lived:breaker'], run: 2 } : { run: 1 });
    await page.screenshot({ path: `${out}/t242-${k}-${tag}.png` });
    console.log('saved', k, tag);
  }
  await page.close();
}

// Contact sheet: each item from ~2 m, at rest and then mid-motion after E.
const ITEMS = {
  lamp: { cam: { x: 32, y: 6, dx: -0.4 }, look: { x: 32, y: 7, dx: 0.9 }, h: 2.0, run: 0.55 },
  valve: { cam: { x: 54, y: 10, dx: -1.6, dz: 0.9 }, look: { x: 54, y: 10, dz: -1.6 }, h: 1.05, run: 0.8 },
  pipe: { cam: { x: 58, y: 14, dx: -1.2, dz: -1.9 }, look: { x: 58, y: 14, dx: 1.8 }, h: 2.2, run: 0.45 },
  tarp: { cam: { x: 47, y: 20, dx: -1.3, dz: -1.4 }, look: { x: 47, y: 20, dz: 1.5 }, h: 0.5, run: 0.6 },
  door: { cam: { x: 40, y: 26, dx: -1.6, dz: -1.6 }, look: { x: 40, y: 26, dx: 1.9 }, h: 1.0, run: 2.2 },
  breaker: { cam: { x: 52, y: 36, dx: 1.4, dz: -1.5 }, look: { x: 52, y: 36, dx: -1.6, dz: 0.5 }, h: 1.7, run: 2.0 },
};
{
  const page = await open('');
  for (const [k, s] of Object.entries(ITEMS)) {
    await place(page, s, { run: 0.2 });
    await page.screenshot({ path: `${out}/t242-item-${k}-rest.png` });
    await place(page, s, { use: [`lived:${k}`], run: s.run });
    await page.screenshot({ path: `${out}/t242-item-${k}-moving.png` });
    console.log('item', k);
  }
  const stats = await page.evaluate(() => {
    const L = window.__l01; let draws = 0, tris = 0;
    L.livedIn.group.traverse((o) => { if (o.isMesh || o.isPoints) { draws++; tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * (o.count ?? 1); } });
    return { draws, tris: Math.round(tris), parts: { cableRuns: L.livedIn.parts.cableRuns, decals: L.livedIn.parts.decals.length, strays: L.livedIn.parts.strays, cobwebs: L.livedIn.parts.cobwebs, litter: L.livedIn.parts.litter } };
  });
  writeFileSync(`${out}/t242-stats.json`, JSON.stringify(stats, null, 1));
  console.log(JSON.stringify(stats));
  await page.close();
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close(); process.kill(-server.pid);
