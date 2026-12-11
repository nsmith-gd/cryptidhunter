// #390 Trailhead car: stills of the parked car. node tools/capture-t390.mjs <outDir> <suffix>
// trailhead: ?look=trailhead as the director opens it (day, and &dusk); near: 3/4 front view ~8 m (day, dusk);
// far40: from the trail ~40 m north, at dusk (the extraction read); side: broadside ~5 m (day).
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2] ?? '.ballast/media/t390', suffix = process.argv[3] ?? 'after'; mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4890);
const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const errs = [];
async function shoot(query, views) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  await page.addInitScript(() => {
    let locked = null;
    Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
    Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
    Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  });
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai&${query}`);
  await page.waitForFunction(() => window.__game?.gym361 && window.__game.gymTeleport);
  await page.waitForTimeout(1500);
  await page.click('#overlay'); await page.waitForTimeout(2500);
  for (const [name, v] of views) {
    await page.evaluate((v) => { const g = __game, ex = g.HUNT.exit, cx = ex.x, cz = ex.z + 3.85;
      document.querySelector('#oro-gym').style.display = 'none';
      if (!v) return;
      g.gym361.holdClock(g.gym361.LOOK_TIME[v.t]);
      let x = cx + v.dx, z = cz + v.dz;
      if (v.trail) {   // the hiking trail's own point about v.trail metres from the car (the way a player walks back)
        const tr = g.map.trails[0], pts = tr.points ?? tr, dist = (q) => Math.hypot(q.x - cx, q.z - cz);
        const q = pts.find((q) => dist(q) >= v.trail) ?? pts[pts.length - 1]; x = q.x; z = q.z;
      }
      const p = g.player.position;
      p.set(x, g.map.heightAt(x, z) + 0.02, z); g.player.velocity.set(0, 0, 0);
      g.player.yaw = Math.atan2(-(cx - x), -(cz - z)); g.player.pitch = v.pitch ?? 0;
    }, v);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${out}/${name}-${suffix}.png` });
    console.log(name);
  }
  await page.close();
}
if (process.env.PROBE) { await shoot('', JSON.parse(process.env.PROBE)); console.log(errs.join('\n')); await browser.close(); await server.close(); process.exit(0); }
await shoot('look=trailhead', [['trailhead', null]]);
await shoot('look=trailhead&dusk', [['trailhead-dusk', null]]);
await shoot('', [
  ['near', { t: 'day', dx: -5.5, dz: -6.5, pitch: -0.1 }],
  ['side', { t: 'day', dx: 5.2, dz: 0.4, pitch: -0.12 }],
  ['near-dusk', { t: 'dusk', dx: -5.5, dz: -6.5, pitch: -0.1 }],
  ['far40-dusk', { t: 'dusk', trail: 40, pitch: -0.02 }], ['far40', { t: 'day', trail: 40, pitch: -0.02 }],
]);
console.log(errs.length ? errs.join('\n') : 'no page errors');
await browser.close(); await server.close();
