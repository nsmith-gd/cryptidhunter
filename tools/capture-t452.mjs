// #452 Stills of the parked car: dusk and night, from the road side and the trail side 30 m off, and a night still with
// the flashlight on the car's rear (the reflectors). Works on any build that has the Oro-Medonte gym (before and after).
// Run: npx vite build --base=./ && node tools/capture-t452.mjs <outDir> <prefix>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { roadPoint, ROAD_LEN } from '../src/maps/oroRoad.js';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = 'captures', prefix = 'after', only = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4831);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?t=15:30`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
await page.addStyleTag({ content: 'body > div:not(#game-root):not(:has(canvas)) { visibility: hidden !important; } #oro-gym { display: none !important; }' });
const car = await page.evaluate(() => { const e = __game.map.exit; return { x: e.x, z: e.z + 3.85 }; });
// the road side: the point on the road 30 m from the car; the trail side: the main trail's first point 30 m out
let road = null;
for (let s = 0; s <= ROAD_LEN; s += 0.5) { const p = roadPoint(s); if (Math.hypot(p.x - car.x, p.z - car.z) >= 30) { road = p; break; } }
const trail = await page.evaluate((c) => __game.map.trails[0].find((p) => Math.hypot(p.x - c.x, p.z - c.z) >= 30), car);
const near = { x: car.x + (road.x - car.x) * 0.6, z: car.z + (road.z - car.z) * 0.6 };   // 18 m behind, for the torch still
const shots = [
  ['dusk-road', 19 * 60 + 15, road, false], ['dusk-trail', 19 * 60 + 15, trail, false],
  ['night-road', 20 * 60 + 45, road, false], ['night-trail', 20 * 60 + 45, trail, false],
  ['night-torch', 20 * 60 + 45, near, true],
].filter((s) => !only || only.split(',').includes(s[0]));
for (const [name, min, at, torch] of shots) {
  await page.evaluate(({ min, at, car, torch }) => {
    const G = window.__game; G.gym361.holdClock(min);
    const y = G.map.heightAt(at.x, at.z);
    G.player.position.set(at.x, y, at.z); G.player.velocity.set(0, 0, 0);
    const dx = car.x - at.x, dz = car.z - at.z, dy = (G.map.heightAt(car.x, car.z) + 0.8) - (y + 1.65);
    G.player.yaw = Math.atan2(-dx, -dz); G.player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    G.flashlight.on = torch; G.flashlight.setLit(torch);
  }, { min, at, car, torch });
  await page.waitForTimeout(4500);
  await page.screenshot({ path: `${out}/${prefix}-${name}.png` });
  console.log('shot', name, JSON.stringify(at));
}
await browser.close(); server.kill();
console.log('errors', errors.length, errors.slice(0, 3));
