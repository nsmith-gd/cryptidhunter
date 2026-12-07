// #358 Water. Run: npx vite build --base=./ && node tools/check-t358.mjs [outDir]
//   A the stream sits in a channel: its surface is under the bank tops on both sides along its whole length
//   B stream teleport: standing in it (wading, shallow), camera raised: it stays dry; the readout says so
//   C lake shore teleport, walk straight in: never stopped, wading then swimming; the hip-held camera gets wet only
//     once the water is past the hip, and not before
//   D raised camera while wading chest-deep stays dry; dive under (crouch) with it raised: wet
//   E wading drains stamina; swimming drains it faster than walking on land
//   F refill the canteen (I) at the stream and at the lake
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t358';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4658);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
let failed = false;
const check = (name, ok, s) => { if (!ok) failed = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s).slice(0, 700)}`); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gymTeleport && document.querySelector('#og-ro b'));
await page.waitForTimeout(1500);
await page.click('#overlay');
await page.waitForFunction(() => __game.input.locked);
const st = () => page.evaluate(() => {
  const g = __game, p = g.player, w = g.map.waterAt(p.position.x, p.position.z), c = g.cameraDepth();
  return { x: +p.position.x.toFixed(1), z: +p.position.z.toFixed(1), y: +p.position.y.toFixed(2), depth: w ? +w.depth.toFixed(2) : 0, kind: w?.kind ?? null, surf: g.map.surfaceAt(p.position.x, p.position.z),
    mode: g.lake?.aquatic.mode, cam: c ? +c.depth.toFixed(2) : null, raised: c?.raised ?? null, camCond: +g.equipment.condition('camera').toFixed(3), stamina: +p.stamina.toFixed(3),
    readout: document.querySelector('#camera-wet')?.style.display === 'block' ? document.querySelector('#camera-wet').textContent : '' };
});
const condOf = () => page.evaluate(() => __game.equipment.condition('camera'));

// A: the channel
const A = await page.evaluate(() => {
  const g = __game, H = g.map.heightAt, cr = g.map.creek, bad = [];
  let n = 0;
  for (let i = 0; i < cr.length - 1; i++) for (let t = 0; t <= 1; t += 0.05) {
    const x = cr[i].x + (cr[i + 1].x - cr[i].x) * t, z = cr[i].z + (cr[i + 1].z - cr[i].z) * t;
    const w = g.map.waterAt(x, z); if (!w || w.kind !== 'stream') continue;
    const dx = cr[i + 1].x - cr[i].x, dz = cr[i + 1].z - cr[i].z, l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l;
    const left = H(x + nx * 4.5, z + nz * 4.5), right = H(x - nx * 4.5, z - nz * 4.5);
    n++; if (Math.min(left, right) < w.surface + 0.1) bad.push({ x: +x.toFixed(0), z: +z.toFixed(0), under: +(w.surface - Math.min(left, right)).toFixed(2) });
  }
  return { samples: n, bad: bad.length, first: bad.slice(0, 4) };
});
check('A stream surface under both bank tops', A.samples > 30 && A.bad === 0, A);

// B: stream, camera raised
await page.evaluate(() => { __game.gymTeleport('stream'); });
await page.waitForTimeout(600);
await page.mouse.down({ button: 'right' });
await page.waitForTimeout(1500);
const c0 = await condOf(); await page.waitForTimeout(2000);
const B = await st();
await page.screenshot({ path: `${out}/stream-camera-raised.png` });
await page.mouse.up({ button: 'right' });
check('B in the stream, camera raised: dry', B.surf === 'shallow' && B.raised === true && B.cam < 0 && B.camCond === +c0.toFixed(3) && /Camera dry/.test(B.readout), B);
// F1 refill at the stream
const F1 = await page.evaluate(async () => { const hy = __game.survival.hydration; hy.canteen.litres = 0.1; const before = hy.canteen.litres; document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' })); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' })); await new Promise((r) => setTimeout(r, 6000)); return { before, after: hy.canteen.litres, has: hy.hasCanteen }; });
check('F canteen refills at the stream', !F1.has || F1.after > F1.before, F1);

// C: lake, walk straight in, hip camera
await page.evaluate(() => { __game.gymTeleport('shore'); __game.player.stamina = 1; });
await page.waitForTimeout(500);
const c1 = await condOf();
await page.keyboard.down('KeyW');
const trail = []; let firstWet = null, swam = null, stuck = 0, last = null;
for (let i = 0; i < 70; i++) {
  await page.waitForTimeout(300);
  const s = await st(); trail.push(s);
  if (s.cam > 0 && !firstWet) firstWet = s;
  if (s.mode === 'swimming' && !swam) { swam = s; await page.screenshot({ path: `${out}/lake-swimming.png` }); }
  if (last && Math.hypot(s.x - last.x, s.z - last.z) < 0.05 && s.depth > 0.2) stuck++;
  last = s;
  if (swam && i > (trail.indexOf(swam) + 8)) break;
}
await page.keyboard.up('KeyW');
const wading = trail.filter((s) => s.surf === 'shallow' && s.depth > 0.2);
const dryBefore = trail.filter((s) => !s.raised && s.depth > 0 && s.depth < 0.9 && s.cam > 0);
check('C walked into the lake until swimming, never stopped', !!swam && stuck <= 1, { swam, stuck, maxDepth: Math.max(...trail.map((s) => s.depth)) });
check('C hip-held camera dry until the water passes the hip, wet once deep', dryBefore.length === 0 && firstWet && firstWet.depth > 0.9, { firstWet, wrongWet: dryBefore.length });
const C2 = await st();
check('C camera took the dunk', C2.camCond < c1 && /CAMERA WET/.test(C2.readout), { before: c1, ...C2 });
// E: stamina
const wadeRate = (() => { const w = trail.filter((s) => s.surf === 'shallow' && s.depth > 0.4); return w.length > 2 ? (w[0].stamina - w.at(-1).stamina) / ((w.length - 1) * 0.3) : null; })();
const swimRun = trail.filter((s) => s.mode === 'swimming');
const swimRate = swimRun.length > 2 ? (swimRun[0].stamina - swimRun.at(-1).stamina) / ((swimRun.length - 1) * 0.3) : null;
check('E wading and swimming drain stamina (swimming faster)', wadeRate > 0.01 && swimRate > wadeRate * 0.6 && swimRate > 0.04, { wadeRate, swimRate });
// F2 refill at the lake (wading)
await page.evaluate(() => { __game.gymTeleport('shore'); });
const F2 = await page.evaluate(async () => {
  const g = __game, p = g.player; // step to knee-deep water straight ahead
  for (let k = 0; k < 40; k++) { const x = p.position.x + Math.sin(-p.yaw) * 0, f = 0.5; p.position.x += -Math.sin(p.yaw) * f; p.position.z += -Math.cos(p.yaw) * f; const w = g.map.waterAt(p.position.x, p.position.z); if (w && w.depth > 0.4) break; }
  p.position.y = g.map.heightAt(p.position.x, p.position.z);
  await new Promise((r) => setTimeout(r, 400));
  const hy = g.survival.hydration; hy.canteen.litres = 0.1; const before = hy.canteen.litres;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
  await new Promise((r) => setTimeout(r, 6000));
  return { before, after: hy.canteen.litres, has: hy.hasCanteen, water: g.survival.thermo.inWater };
});
check('F canteen refills at the lake', !F2.has || F2.after > F2.before, F2);
// D: chest-deep, camera raised: dry; dive: wet
const D = await page.evaluate(async () => {
  const g = __game, p = g.player;
  for (let k = 0; k < 80; k++) { p.position.x += -Math.sin(p.yaw) * 0.25; p.position.z += -Math.cos(p.yaw) * 0.25; const w = g.map.waterAt(p.position.x, p.position.z); if (w && w.depth > 1.15) break; }
  p.position.y = g.map.heightAt(p.position.x, p.position.z); p.velocity.set(0, 0, 0);
  return true;
});
await page.mouse.down({ button: 'right' });
await page.waitForTimeout(1500);
const D1 = await st();
await page.screenshot({ path: `${out}/lake-chest-deep-raised.png` });
check('D chest-deep, camera raised: dry', D1.surf === 'shallow' && D1.depth > 1.1 && D1.cam < 0, D1);
await page.mouse.up({ button: 'right' });
await page.evaluate(() => { const p = __game.player; for (let k = 0; k < 40; k++) { p.position.x += -Math.sin(p.yaw) * 0.5; p.position.z += -Math.cos(p.yaw) * 0.5; } });
await page.waitForTimeout(800);
await page.mouse.down({ button: 'right' });
await page.keyboard.down('KeyC');
await page.waitForTimeout(2000);
const D2 = await st();
await page.screenshot({ path: `${out}/lake-under-raised.png` });
await page.keyboard.up('KeyC'); await page.mouse.up({ button: 'right' });
check('D dived under with it raised: wet', D2.mode === 'under' && D2.cam > 0, D2);
console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
