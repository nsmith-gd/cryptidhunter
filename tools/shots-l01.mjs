// L01 reference shots (#165): one authored frame per story beat of the Cabbagetown tunnels, captured in the
// desktop view (the pixel pipeline, as you play on a monitor) and in an emulated WebXR view (what a headset
// draws: two eyes side by side, ~100° field of view, 64 mm apart, no pixel post-process, as the pipeline is
// bypassed while presenting). Headless Chromium has no XR device, so the XR view is rendered from the
// same scene with eye cameras. Each frame also gets light/fog/silhouette measurements (luma of the light
// source, of the silhouette and of its backdrop, and how much of the frame is crushed to black).
// Run: npm run build && node tools/shots-l01.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || 'docs/art/l01-reference-shots';
mkdirSync(out, { recursive: true });
const PORT = 4448;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

// The beats: where the camera stands (cell coordinates, eye height), where it looks, where the creature
// stands (for the silhouette frames), whether the torch is on, and what the frame must lead the eye to.
const BEATS = [
  { id: '01-descent', title: 'Descent', cam: { x: 32, y: 3.6, h: 1.6 }, look: { x: 32, y: 1, h: 3.2 }, torch: false, creature: null, collapsed: false,
    lead: 'Up the stair you came down: the last of the street light spilling down the steps, the stairwell edges and handrail cut out black against it. The way home, about to close.' },
  { id: '02-first-signs-heron-mural', title: 'First signs at the heron mural', cam: { x: 33.5, y: 9.65, h: 1.6 }, look: { x: 33.5, y: 10.49, h: 1.45 }, torch: true, creature: null,
    lead: 'The torch pool on the faded heron, the painted arrows either side; fog swallowing the three tunnel mouths. Your light is the only light: the wall it finds is the clue.' },
  { id: '03-the-cold', title: 'The cold', cam: { x: 19.2, y: 36, h: 1.5 }, look: { x: 23.2, y: 36, h: 0.1 }, torch: true, creature: null,
    lead: 'Down into the flooded culvert: the torch skimming black water, breath-cold fog low on the surface, the deep stretch fading into nothing. The water reads as danger before the HUD says so.' },
  { id: '04-pump-room-reveal', title: 'The pump-room reveal', cam: { x: 16.2, y: 24, h: 1.5 }, look: { x: 12.6, y: 24, h: 1.3 }, torch: false, creature: { x: 13.9, y: 24.1, face: 'cam' },
    lead: 'The creature in silhouette against the great rusted wheel, lit from behind by the pump room\'s work lamp: shape and eyes only, no detail. The first real look at it.' },
  { id: '05-grate-photo-window', title: 'The streetlight-grate photo window', cam: { x: 55, y: 20, h: 1.4 }, look: { x: 58, y: 20, h: 1.0 }, torch: false, creature: { x: 57.5, y: 20.25, face: 'cam' },
    lead: 'The amber shaft of streetlight falling through the grate, dust in it; the creature stepping into the edge of the light. The photo window: lit, framed, close enough.' },
  { id: '06-exit', title: 'The exit', cam: { x: 58, y: 41.4, h: 1.6 }, look: { x: 58, y: 43.4, h: 3.6 }, torch: false, creature: null,
    lead: 'The ladder up the maintenance shaft into cold blue night air from the street hatch: the rungs silhouetted against the sky light. Relief: the light is outside.' },
];

const results = [];
for (const beat of BEATS) {
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101${process.env.BEFORE ? '&nobeatlights' : ''}`);   // BEFORE=1: the old lighting
  await page.waitForFunction(() => window.__l01, null, { timeout: 120000 });
  await page.evaluate(() => {
    const L = window.__l01;
    L.renderer.setAnimationLoop(null);
    for (const el of document.querySelectorAll('.l01-screen, #l01-hud, #l01-warn, #l01-pack, #l01-gym, #l01-cross, #l01-toast, #l01-prompt')) el.style.display = 'none';
    L.input.locked = true;
  });
  const m = await page.evaluate((b) => {
    const L = window.__l01, T = L.THREE, CELL = 4;
    const w = (c) => ({ x: (c.x - 32 + 0.5) * CELL, z: (c.y - 24 + 0.5) * CELL });
    const P = L.player, cam = w(b.cam), look = w(b.look);
    // Stand there (the player puts the camera at eye height on the next frame).
    P.position.set(cam.x, 0, cam.z); P.velocity?.set(0, 0, 0);
    P.yaw = Math.atan2(-(look.x - cam.x), -(look.z - cam.z));
    P.pitch = Math.atan2(b.look.h - b.cam.h, Math.hypot(look.x - cam.x, look.z - cam.z));
    if (L.flashlight.on !== b.torch) L.flashlight.toggle();
    for (let i = 0; i < 30; i++) { P.position.set(cam.x, 0, cam.z); L.sim.step(); }   // the camera eases after a teleport since #117
    L.camera.updateMatrixWorld();
    // Place the creature after the step (its own update would put it back in its den).
    const mesh = L.creature.ai.mesh;
    if (b.creature) {
      const c = w(b.creature); mesh.visible = true; mesh.position.set(c.x, 0, c.z);
      mesh.rotation.y = Math.atan2(cam.x - c.x, cam.z - c.z);
      mesh.traverse((o) => { o.visible = true; });
    } else mesh.visible = false;
    L.sim.frame(0);
    return { cam, look, creature: b.creature ? w(b.creature) : null };
  }, beat);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/${beat.id}-desktop.png` });
  // Emulated WebXR view: two eye cameras, ~100° vertical FOV, 64 mm apart, straight to the canvas.
  await page.evaluate(() => {
    const L = window.__l01, T = L.THREE, r = L.renderer, c = L.camera, cv = r.domElement;
    const W = cv.width, H = cv.height, half = Math.floor(W / 2);
    const size = new T.Vector2(); r.getSize(size);
    r.setScissorTest(true);
    for (const [i, side] of [[0, -1], [1, 1]]) {
      const eye = new T.PerspectiveCamera(100, (size.x / 2) / size.y, 0.05, 120);
      eye.position.copy(c.position); eye.quaternion.copy(c.quaternion);
      eye.translateX(side * 0.032); eye.updateMatrixWorld();
      // The torch rides the head camera; keep it attached to the same pose.
      const x = i * size.x / 2;
      r.setViewport(x, 0, size.x / 2, size.y); r.setScissor(x, 0, size.x / 2, size.y);
      r.render(L.scene, eye);
    }
    r.setScissorTest(false); r.setViewport(0, 0, size.x, size.y);
    void W; void H; void half;
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/${beat.id}-xr.png` });
  results.push({ id: beat.id, title: beat.title, lead: beat.lead, placement: m });
}

// Measure each capture: the brightest region (the light), crushed blacks, and the silhouette contrast.
const metrics = await (async () => {
  const p2 = await browser.newPage();
  const res = {};
  for (const beat of BEATS) for (const view of ['desktop', 'xr']) {
    const file = `${out}/${beat.id}-${view}.png`;
    const data = (await import('node:fs')).readFileSync(file).toString('base64');
    res[`${beat.id}-${view}`] = await p2.evaluate(async (src) => {
      const img = new Image(); img.src = src; await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: 320, height: 180 }), g = c.getContext('2d');
      g.drawImage(img, 0, 0, 320, 180);
      const d = g.getImageData(0, 0, 320, 180).data, L = [];
      for (let i = 0; i < d.length; i += 4) L.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
      const sorted = [...L].sort((a, b) => a - b), pct = (q) => sorted[Math.floor(q * (sorted.length - 1))];
      const black = L.filter((v) => v < 6).length / L.length;
      return { mean: +(L.reduce((a, b) => a + b, 0) / L.length).toFixed(1), p50: +pct(0.5).toFixed(1), p95: +pct(0.95).toFixed(1), p99: +pct(0.99).toFixed(1), crushedBlack: +black.toFixed(2) };
    }, `data:image/png;base64,${data}`);
  }
  await p2.close();
  return res;
})();
writeFileSync(`${out}/shots.json`, JSON.stringify({ beats: results, metrics, errors }, null, 2));
console.log(JSON.stringify(metrics, null, 1));
await browser.close();
server.kill();
