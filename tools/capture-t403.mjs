// #403 The car's cabin: from the driver's seat (day 3:30 PM and dusk 7:10 PM: ahead, to the passenger side, over the
// shoulder, down at the console) and from outside through each window (both sides, the windscreen, the tailgate).
// Run: npx vite build --base=./ && node tools/capture-t403.mjs <outDir> <tag>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = '.ballast/media/t403', tag = 'after'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4703);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const shots = (process.env.SHOTS ?? 'seat-ahead,seat-passenger,seat-rear,seat-console,out-left,out-right,out-front,out-rear').split(',');
try {
  await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?look=car`);
  await page.waitForFunction(() => window.__game?.gym361 && document.querySelector('#og-ro b'));
  await page.waitForTimeout(1500);
  await page.click('#overlay');
  await page.waitForFunction(() => __game.input.locked);
  await page.evaluate(() => { const el = document.getElementById('oro-gym'); if (el) el.style.display = 'none'; });
  for (const time of (process.env.TIMES ?? 'day,dusk').split(',')) {
    for (const shot of shots) {
      if (time === 'dusk' && !shot.startsWith('seat') && shot !== 'out-left' && shot !== 'out-front') continue;
      await page.evaluate(([shot, time]) => {
        const g = __game, h = g.hunt, p = g.player, car = h.car?.group ?? g.scene.getObjectByName('trailhead-car');   // (before #403: no seat, so the eye is put there by hand)
        g.gym361.holdClock(time === 'dusk' ? 19 * 60 + 10 : 15 * 60 + 30);
        h.standUp?.();
        const W = (x, z) => car.localToWorld(new g.THREE.Vector3(x, 0, z));
        if (shot.startsWith('seat')) {
          p.__pin = null;
          if (h.sitDown) h.sitDown();
          else { const at = W(-0.38, 0.24 - 0.35); p.position.copy(at); p.__pin = at.clone(); p.eyeOverride = 1.4; p.yaw = 0; p.pitch = -0.1; }
          const look = { ahead: [0, -0.1], passenger: [-1.25, -0.25], rear: [-2.3, -0.25], console: [-0.55, -0.75] }[shot.slice(5)];
          p.yaw += look[0]; p.pitch = look[1];
        } else {
          const Z0 = -0.35, side = shot.slice(4);
          const [from, at] = { left: [[-2.2, 0.0], [0.2, 0.15]], right: [[2.2, 0.45], [-0.2, 0.0]], front: [[-0.5, -3.5], [-0.3, 0.1]], rear: [[0.2, 3.9], [0, 0.6]] }[side];
          const a = W(from[0], from[1] + Z0), b = W(at[0], at[1] + Z0);
          h.seated = null; p.eyeOverride = null;
          p.position.copy(a); p.velocity.set(0, 0, 0);
          p.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); p.pitch = side === 'front' || side === 'rear' ? -0.32 : -0.42;
          p.__pin = a.clone();
        }
      }, [shot, time]);
      await page.waitForTimeout(2200);
      await page.evaluate(() => { const p = __game.player; if (p.__pin && !__game.hunt.seated) { p.velocity.set(0, 0, 0); }
      if (p.__pin && !__game.hunt.seated) { p.position.copy(p.__pin); } });
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${out}/${tag}-${time}-${shot}.png` });
      console.log('saved', time, shot);
    }
  }
} finally {
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
  await browser.close();
  try { process.kill(-server.pid); } catch {}
}
