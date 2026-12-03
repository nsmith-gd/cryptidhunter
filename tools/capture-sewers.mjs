// Cabbagetown Sewers art-round captures (#216). Run: npm run build && node tools/capture-sewers.mjs <round> [outDir]
// The same six camera positions every round (the L01 story beats from tools/shots-l01.mjs), at
// 1920x1080 so the render upscales by an exact integer. Saves cabbagetown-sewers-r<round>-<view>.png.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const round = process.argv[2] || '1';
const out = process.argv[3] || '.ballast/media/t216';
const extra = process.env.SEWERS_QUERY || '';
mkdirSync(out, { recursive: true });
const PORT = 4816;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const VIEW = { '01-descent': 'start', '02-first-signs-heron-mural': 'junction', '03-the-cold': 'culvert', '04-pump-room-reveal': 'pump-room', '05-grate-photo-window': 'grate', '06-exit': 'exit' };
const BEATS = [
  { id: '01-descent', title: 'Descent', cam: { x: 32, y: 3.6, h: 1.6 }, look: { x: 32, y: 1, h: 3.2 }, torch: false, creature: null, collapsed: false,
    lead: 'Up the stair you came down: the last of the street light spilling down the steps, the stairwell edges and handrail cut out black against it. The way home, about to close.' },
  { id: '02-first-signs-heron-mural', title: 'First signs at the heron mural', cam: { x: 33.5, y: 9.65, h: 1.6 }, look: { x: 33.5, y: 10.49, h: 1.45 }, torch: true, creature: null,
    lead: 'The torch pool on the faded heron, the painted arrows either side; fog swallowing the three tunnel mouths. Your light is the only light: the wall it finds is the clue.' },
  { id: '03-the-cold', title: 'The cold', cam: { x: 19.2, y: 36, h: 1.5 }, look: { x: 23.2, y: 36, h: 0.1 }, torch: true, creature: null,
    lead: 'Down into the flooded culvert: the torch skimming black water, breath-cold fog low on the surface, the deep stretch fading into nothing. The water reads as danger before the HUD says so.' },
  { id: '04-pump-room-reveal', title: 'The pump-room reveal', cam: { x: 16.2, y: 24, h: 1.5 }, look: { x: 12.6, y: 24, h: 1.3 }, torch: false, creature: { x: 13.9, y: 24.1, face: 'cam' },
    lead: 'The creature in silhouette against the great rusted wheel, lit from behind by the pump room\'s work lamp: shape and eyes only, no detail. The first real look at it.' },
  { id: '05-grate-photo-window', title: 'The streetlight-grate photo window', cam: { x: 55, y: 20, h: 1.4 }, look: { x: 58, y: 20, h: 1.0 }, torch: false, creature: { x: Number(process.env.GRATE_X ?? 56.7), y: 20.25, face: 'cam' },   // #270: at the pool's edge, backlit (r7 stood it under the lamp)
    lead: 'The amber shaft of streetlight falling through the grate, dust in it; the creature stepping into the edge of the light. The photo window: lit, framed, close enough.' },
  { id: '06-exit', title: 'The exit', cam: { x: 58, y: 41.4, h: 1.6 }, look: { x: 58, y: 43.4, h: 3.6 }, torch: false, creature: null,
    lead: 'The ladder up the maintenance shaft into cold blue night air from the street hatch: the rungs silhouetted against the sky light. Relief: the light is outside.' },
];
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
for (const beat of BEATS.filter((b) => !ONLY || ONLY.includes(VIEW[b.id]))) {
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101${extra}`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  await page.evaluate(() => {
    const L = window.__l01;
    L.renderer.setAnimationLoop(null);
    for (const el of document.querySelectorAll('body > *:not(canvas)')) el.style.visibility = 'hidden';   // every overlay: HUD, toasts, prompts, menu link
    L.input.locked = true;
  });
  await page.evaluate((b) => {
    const L = window.__l01, CELL = 4;
    const w = (c) => ({ x: (c.x - 32 + 0.5) * CELL, z: (c.y - 24 + 0.5) * CELL });
    const P = L.player, cam = w(b.cam), look = w(b.look);
    P.position.set(cam.x, 0, cam.z); P.velocity?.set(0, 0, 0);
    P.yaw = Math.atan2(-(look.x - cam.x), -(look.z - cam.z));
    P.pitch = Math.atan2(b.look.h - b.cam.h, Math.hypot(look.x - cam.x, look.z - cam.z));
    if (L.flashlight.on !== b.torch) L.flashlight.toggle();
    for (let i = 0; i < 30; i++) { P.position.set(cam.x, 0, cam.z); L.sim.step(); }
    L.camera.updateMatrixWorld();
    const mesh = L.creature.ai.mesh;
    if (b.creature) {
      const c = w(b.creature); mesh.visible = true; mesh.position.set(c.x, 0, c.z);
      mesh.rotation.y = Math.atan2(-(cam.x - c.x), -(cam.z - c.z));   // #279: as the game turns it to you (its face is -z); rounds before showed its back
      mesh.traverse((o) => { o.visible = true; });
    } else mesh.visible = false;
    L.sim.frame(0);
  }, beat);
  await page.waitForTimeout(500);
  const f = `${out}/cabbagetown-sewers-r${round}-${VIEW[beat.id]}.png`;
  await page.screenshot({ path: f });
  console.log('saved', f);
}
console.log(errors.length ? `ERRORS ${JSON.stringify(errors)}` : 'no page errors');
await browser.close();
server.kill();
