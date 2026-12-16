// #445 Captures: the gravel road behind the car, your own boot prints (walked for real, then a longer loop laid along a
// path off the trail), looking back along them standing / crouched / by torchlight at night, and the paper map.
// Run: npx vite build --base=./ && node tools/capture-t445.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t445';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4845);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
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
await page.goto(`http://localhost:${PORT}/${process.env.PAGE ?? 'gyms/oro-medonte.html?nodebugai&nocull'}`);
await page.waitForFunction(() => window.__game?.overlay && window.__game.playerPrints, null, { timeout: 900000, polling: 5000 });
await page.waitForTimeout(3000);
if (!process.env.PAGE) { await page.click('#overlay'); await page.waitForTimeout(2000); await page.keyboard.press('F1'); }
else {
  await page.click('#prep-panel button[data-act="commit"]').catch(() => page.evaluate(() => window.__game.expedition.commit()));
  await page.waitForTimeout(1500);
  await page.mouse.click(640, 360); await page.waitForTimeout(2500);
  await page.evaluate(() => { const g = window.__game; if (!g.overlay.classList.contains('hidden')) { g.overlay.classList.add('hidden'); g.input.locked = true; g.hunt.start?.(); } });
}
const shot = async (name) => { await page.waitForTimeout(1800); await page.screenshot({ path: `${out}/${name}.jpg`, quality: 85 }); console.log('saved', name); };
const put = (x, z, yaw, pitch = -0.08) => page.evaluate(([x, z, yaw, pitch]) => {
  const g = window.__game, p = g.player; p.position.set(x, g.map.heightAt(x, z), z); p.velocity?.set(0, 0, 0); p.yaw = yaw; p.pitch = pitch;
}, [x, z, yaw, pitch]);
const clock = (mins) => page.evaluate((mins) => { const g = window.__game; if (g.gym361) { g.gym361.holdClock(mins); return; } const C = g.map.clock; g.hunt.elapsed = Math.max(0, (mins - C.startMin) / (C.endMin - C.startMin) * C.seconds); }, mins);
const car = await page.evaluate(() => ({ x: window.__game.HUNT.exit.x, z: window.__game.HUNT.exit.z }));

// 1. the road behind the car, from the car park (facing south, +z), and from further back looking along it
await put(car.x + 4, car.z - 6, Math.PI + 0.15); await shot('road-from-car');
await put(car.x - 9, car.z + 40, -0.2, -0.05); await shot('road-looking-back-to-car');

// 2. real walking: hold W off the trail for a while, check prints were laid
const W0 = { x: car.x - 40, z: car.z - 30 };
await put(W0.x, W0.z, Math.PI * 0.75);
const n0 = await page.evaluate(() => window.__game.playerPrints.count);
await page.keyboard.down('KeyW'); await page.waitForTimeout(25000); await page.keyboard.up('KeyW');
const walked = await page.evaluate(() => ({ count: window.__game.playerPrints.count, at: { x: window.__game.player.position.x, z: window.__game.player.position.z } }));
console.log('walked for real: prints', n0, '->', walked.count, 'now at', JSON.stringify(walked.at));

// 3. a longer wander off the trail (laid along a path through the prints' own update, 0.35 m per step)
const end = await page.evaluate(([sx, sz]) => {
  const g = window.__game, P = g.playerPrints; let x = sx, z = sz, h = -2.3;
  for (let i = 0; i < 260; i++) { h += Math.sin(i * 0.05) * 0.03; x += Math.sin(h) * 0.35; z += Math.cos(h) * 0.35; g.player.position.set(x, g.map.heightAt(x, z), z); P.update(0.25, g.player.position, { grounded: true }); }
  return { x, z, h, count: P.count };
}, [W0.x - 12, W0.z - 4]);
console.log('wander: prints', end.count);
// stand at the end and turn round to look back along them (yaw faces where you came from)
const back = end.h + Math.PI, yawBack = Math.atan2(-Math.sin(back), -Math.cos(back));
await put(end.x, end.z, yawBack, -0.38); await shot('prints-look-back-standing');
await page.evaluate(() => { window.__game.player.crouchLatched = true; }); await shot('prints-look-back-crouched');
await page.evaluate(() => { window.__game.player.crouchLatched = false; });
await clock(19 * 60 + 50);
await page.evaluate(() => { const f = window.__game.flashlight; if (!f.on) f.toggle(); });
await put(end.x, end.z, yawBack, -0.5); await shot('prints-night-torchlight');
await page.evaluate(() => { const f = window.__game.flashlight; if (f.on) f.toggle(); });
await clock(17 * 60 + 40);
// 4. the paper map
await page.keyboard.press('KeyM'); await shot('map-road');
console.log(errors.length ? errors.join('\n') : 'no page errors');
await browser.close(); process.kill(-server.pid);
