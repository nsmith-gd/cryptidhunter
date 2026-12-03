// Camera and movement stay stable when you push against things (#117). Run: npm run check:t117 [outDir]
// Level 1 (G01 gym), driven frame by frame at a 144 Hz screen rate with the real fixed-step sim.
// Records where the camera is DRAWN each frame (what the player sees):
//  1. walking freely: the view glides (every frame moves about the same) instead of juddering at 60 Hz;
//  2. walking, then sprinting, into a tunnel wall: no snap on contact, then perfectly still;
//  3. sliding along the wall at an angle: no snaps;
//  4. stepping up onto something low (if the level has one): the eye glides up, no jump.
// Writes a chart of per-frame camera movement (drawn vs raw sim).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t117';
mkdirSync(out, { recursive: true });
const PORT = 4417;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 800, height: 480 } });
page.setDefaultTimeout(240000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 400)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});

await page.goto(`http://localhost:${PORT}/tunnel.html`);
await page.evaluate(() => sessionStorage.clear());
await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared`);
await page.waitForFunction(() => window.__l01, null, { timeout: 90000 });
while (await page.evaluate(() => __l01.overlayStage === 'setup')) await page.click('#l01-overlay');
await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
await page.waitForFunction(() => __l01.input.locked, null, { timeout: 20000 });

await page.evaluate(() => {
  const g = __l01, CELL = 4;
  g.renderer.setAnimationLoop(null);                       // we drive the frames ourselves
  window.__w = (cx, cy) => ({ x: (cx - 32 + 0.5) * CELL, z: (cy - 24 + 0.5) * CELL });
  // Record the camera as drawn (inside present, after interpolation) and the raw sim camera.
  const present = g.sim.present;
  window.__rec = [];
  g.sim.present = (dt, a) => { const c = g.camera.position, raw = g.sim.curr.get(g.camera); __rec.push({ x: c.x, y: c.y, z: c.z, rx: raw?.x ?? c.x, ry: raw?.y ?? c.y, rz: raw?.z ?? c.z }); present(dt, a); };
  // Play n frames of 1/144 s holding keys, looking along yaw. Returns the drawn per-frame moves.
  window.__play = (frames, keys, yaw) => {
    const k = g.input.keys; keys.forEach((x) => k.add(x)); if (yaw != null) g.player.yaw = yaw; g.player.pitch = 0;
    __rec.length = 0;
    for (let i = 0; i < frames; i++) g.sim.frame(1 / 144);
    keys.forEach((x) => k.delete(x));
    const d = (a, b, p = '') => Math.hypot(a[p + 'x'] - b[p + 'x'], a[p + 'y'] - b[p + 'y'], a[p + 'z'] - b[p + 'z']);
    return { drawn: __rec.slice(1).map((r, i) => d(r, __rec[i])), raw: __rec.slice(1).map((r, i) => d(r, __rec[i], 'r')), end: { ...__rec.at(-1) } };
  };
  // The ray to the nearest wall straight ahead, from the tunnel's own colliders.
  window.__wallAhead = (yaw) => {
    const p = g.player.position, dir = new g.THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const ray = new g.THREE.Ray(new g.THREE.Vector3(p.x, 1, p.z), dir), hit = new g.THREE.Vector3();
    let best = Infinity; for (const c of g.map.colliders) if (ray.intersectBox(c, hit)) best = Math.min(best, hit.distanceTo(ray.origin));
    return best;
  };
});

const stats = (a) => { const m = a.reduce((s, v) => s + v, 0) / a.length; const sd = Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length); return { mean: +m.toFixed(4), sd: +sd.toFixed(4), max: +Math.max(...a).toFixed(4), cv: +(sd / (m || 1)).toFixed(2) }; };

// 1) Walk freely down the entry tunnel (south) for 2 s.
await page.evaluate(() => { const s = __w(32, 4); __l01.player.position.set(s.x, 0, s.z); for (let i = 0; i < 10; i++) __l01.sim.step(); });
const free = await page.evaluate(() => __play(288, ['KeyW'], Math.PI));
const f = stats(free.drawn.slice(40)), fr = stats(free.raw.slice(40));
check('walking freely at a 144 Hz screen: the drawn view glides (every frame moves about the same), where the raw 60 Hz sim judders',
  f.cv < 0.25 && fr.cv > 0.6, { drawn: f, rawSim: fr });

// 2) Walk, then sprint, into the wall ahead (turn to face the tunnel's side wall: east).
const wall = await page.evaluate(() => { const yaw = -Math.PI / 2; return { yaw, dist: __wallAhead(yaw) }; });
const walkIn = await page.evaluate((yaw) => __play(432, ['KeyW'], yaw), wall.yaw);
const sprintIn = await page.evaluate((yaw) => __play(288, ['KeyW', 'ShiftLeft'], yaw), wall.yaw);
const tail = sprintIn.drawn.slice(-200);
// What you SEE when pressed against it: the nearest visible surface straight ahead vs the wall you're touching.
const seen = await page.evaluate(() => {
  const g = __l01, T = g.THREE; g.camera.updateMatrixWorld();
  const cam = g.camera.position.clone(), dir = new T.Vector3(); g.camera.getWorldDirection(dir);
  const hit = new T.Raycaster(cam, dir, 0, 50).intersectObjects(g.scene.children, true).find((h) => h.object.isMesh && h.object.visible && !/photo-camera/.test(h.object.name));
  return { touching: +__wallAhead(g.player.yaw).toFixed(2), visibleAt: hit ? +hit.distance.toFixed(2) : null, surface: hit?.object.name ?? null, cam: cam.toArray().map((v) => +v.toFixed(2)) };
});
check('pressed against the wall you SEE the wall right in front of you (the view never clips through it)', seen.visibleAt != null && seen.visibleAt <= seen.touching + 0.05 && seen.visibleAt > 0.1, seen);
check('walking, then sprinting, straight into a tunnel wall: no snap on contact (no frame moves more than a stride) and the view then stays perfectly still',
  Math.max(...walkIn.drawn, ...sprintIn.drawn) <= 6.0 / 144 * 1.1 && Math.max(...tail) < 1e-5, { wallWasM: +wall.dist.toFixed(2), maxStepWalk: +Math.max(...walkIn.drawn).toFixed(4), maxStepSprint: +Math.max(...sprintIn.drawn).toFixed(4), stillAfter: Math.max(...tail) });

// 3) Slide along the wall at a shallow angle, then wedge into a corner (keep going until something stops you).
const slide = await page.evaluate((yaw) => __play(720, ['KeyW', 'KeyD'], yaw - 0.3), wall.yaw);
check('sliding along the wall at an angle for 5 s: no snaps (no frame moves more than a walking stride)',
  Math.max(...slide.drawn) <= 3.2 / 144 * 1.1, { maxStep: +Math.max(...slide.drawn).toFixed(4), strideLimit: +(3.2 / 144 * 1.1).toFixed(4) });

// 4) Something low to step onto, if the tunnels have one (a kerb, a pipe, a crate edge).
const low = await page.evaluate(() => {
  const g = __l01, p = g.player;
  const c = g.map.colliders.find((b) => b.max.y > 0.05 && b.max.y <= 0.35 && b.max.x - b.min.x > 0.8 && b.max.z - b.min.z > 0.8);
  if (!c) return null;
  const cx = (c.min.x + c.max.x) / 2;
  p.position.set(cx, 0, c.max.z + 1.2); for (let i = 0; i < 5; i++) g.sim.step();
  const r = __play(360, ['KeyW'], 0);
  return { top: +c.max.y.toFixed(2), feet: +p.position.y.toFixed(2), maxStep: Math.max(...r.drawn), maxRise: Math.max(...__rec.slice(1).map((q, i) => Math.abs(q.y - __rec[i].y))) };
});
check('stepping up onto something low: the eye glides up, never a jump (or the tunnels have nothing low to step on)',
  low === null || (low.maxRise < 0.05), low ?? 'no low ledge in the tunnels');

// Chart: per-frame camera movement while walking freely (drawn vs raw sim), and walking into the wall.
await page.evaluate(({ free, walkIn }) => {
  const c = document.createElement('canvas'); c.width = 800; c.height = 480; c.id = 'chart';
  Object.assign(c.style, { position: 'fixed', inset: '0', zIndex: 99999, background: '#111' });
  document.body.appendChild(c);
  const x = c.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 0, 800, 480);
  const plot = (arr, y0, h, color, scale) => { x.strokeStyle = color; x.beginPath(); arr.forEach((v, i) => { const px = 40 + i * (720 / arr.length), py = y0 + h - v * scale; i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); };
  x.fillStyle = '#ddd'; x.font = '14px monospace';
  x.fillText('Camera movement per drawn frame at 144 Hz (higher = moved more that frame)', 40, 24);
  x.fillText('Walking freely: raw 60 Hz sim (red) judders 0 / big / 0; the drawn view (green) glides', 40, 52);
  const s = 200 / Math.max(...free.raw);
  plot(free.raw.slice(0, 120), 60, 170, '#e55', s * 0.8); plot(free.drawn.slice(0, 120), 60, 170, '#5e5', s * 0.8);
  x.fillStyle = '#ddd'; x.fillText('Walking, then sprinting, into a tunnel wall: smooth stop, then still (no snap)', 40, 270);
  plot(walkIn.drawn, 280, 170, '#5e5', 170 / Math.max(...walkIn.drawn));
}, { free, walkIn });
await page.screenshot({ path: `${out}/01-camera-motion-chart.png` });

check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
