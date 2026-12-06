// #346 Bigger Oro-Medonte with cliffs. Run: npx vite build --base=./ && node tools/check-t346.mjs [outDir]
//   A the game loads Oro-Medonte (index.html?map=oromedonte) without errors, cliffs in the scene, the car start
//   B the Gouger's nav grid: car -> meadow walkable, the path detours round the cliffs (longer than the beeline)
//   C stills: from the car, the middle ridge gap, the fork sign, the den gap, a high view over the cliff bands
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t346';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4646);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(300000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
let failed = false;
const check = (name, ok, s) => { if (!ok) failed = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s).slice(0, 600)}`); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const t0 = Date.now();
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gym340);
const loadS = (Date.now() - t0) / 1000;
await page.waitForTimeout(1500);
const A = await page.evaluate(() => { const g = __game; return { map: g.mapId, bounds: g.map.bounds, cliffs: !!g.scene.getObjectByName('oro-cliffs'), colliders: g.map.colliders.length, trees: g.map.trees, trails: g.map.trails.length, signs: g.map.signs?.length ?? null,
  carToMeadow: Math.round(Math.hypot(g.map.exit.x - g.map.landmarks.meadow.x, g.map.exit.z - g.map.landmarks.meadow.z)) }; });
check('A Oro-Medonte loads: twice the size, cliff bands in the scene, trail + fork', A.map === 'oromedonte' && A.bounds === 360 && A.cliffs && A.trails === 2 && A.carToMeadow > 440, { ...A, loadS });
const B = await page.evaluate(() => {
  const g = __game, G = g.gym340.gouger, L = g.map.landmarks, grid = G.agent.grid;
  const len = (p) => p ? p.reduce((s, q, i) => (i ? s + Math.hypot(q.x - p[i - 1].x, q.z - p[i - 1].z) : 0), 0) : null;
  const t = performance.now(), cm = grid.findPath(g.map.exit.x, g.map.exit.z - 6, L.meadow.x, L.meadow.z), ms = performance.now() - t;
  const md = grid.findPath(L.meadow.x, L.meadow.z, L.den.x, L.den.z + 5);
  return { carMeadow: len(cm), carMeadowBeeline: Math.hypot(g.map.exit.x - L.meadow.x, g.map.exit.z - 6 - L.meadow.z), findMs: Math.round(ms), meadowDen: len(md), meadowDenBeeline: Math.hypot(L.meadow.x - L.den.x, L.meadow.z - L.den.z - 5), gouger: G.state };
});
check('B the Gouger can walk car -> meadow and meadow -> den, round the cliffs', B.carMeadow > B.carMeadowBeeline && B.meadowDen > B.meadowDenBeeline * 1.05, B);
await page.click('#overlay');
await page.waitForFunction(() => __game.input.locked);
const shot = async (name, x, z, tx, tz, y = null, pitch = 0) => {
  await page.evaluate(([x, z, tx, tz, y, pitch]) => { const g = __game, p = g.player; p.position.set(x, y ?? g.map.heightAt(x, z), z); p.velocity.set(0, 0, 0); p.yaw = Math.atan2(-(tx - x), -(tz - z)); p.pitch = pitch; }, [x, z, tx, tz, y, pitch]);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${name}.png` });
};
await page.evaluate(() => document.querySelector('#oro-gym') && (document.querySelector('#oro-gym').style.display = 'none'));
await shot('from-car', -17, 294, -28, 256);
await shot('middle-ridge-gap', -52, 104, -45, 60);
await shot('cliff-band-middle-ridge', -110, 110, -100, 70);
await shot('trail-fork', -18, 10, -20, -30);
await shot('den-gap', -93, -192, -93, -240);
await shot('upper-camp-cliffs', 80, -195, 80, -240);
const C = await page.evaluate(() => ({ fps: __game.profiler?.fps ?? null, draws: __game.renderer.info.render.calls }));
check('C stills captured; no page errors', errors.length === 0, { errors, ...C });
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
