// #427 Underwater stills: the lakebed look spot (just past the weed line, facing deeper water) and a walk along the
// bottom straight out from the Lake shore spot (eyes held about 0.9 m over the bed, breath held).
// node tools/capture-t427.mjs <outDir> [prefix]
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2], pre = process.argv[3] ?? 'after', PORT = Number(process.env.PORT ?? 4927); mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });   // software GL: the first frame's shader compiles can take minutes
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(900000);
await page.addInitScript(() => { let l = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => l, configurable: true }); Element.prototype.requestPointerLock = function () { l = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); }; });
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai&look=shore`);
await page.waitForFunction(() => window.__game?.gym361); await page.waitForTimeout(1500); await page.click('#overlay'); await page.waitForTimeout(2500);
// the spots: metres out from the shore spot toward the lake's middle (the lakebed spot: 2 m past where the bed passes 2.6 m)
const shots = await page.evaluate(() => {
  const g = __game, P = g.player.position, lake = g.map.lake, d = Math.hypot(lake.x - P.x, lake.z - P.z), ux = (lake.x - P.x) / d, uz = (lake.z - P.z) / d;
  const at = (m) => ({ x: P.x + ux * m, z: P.z + uz * m });
  const depth = (p) => { const w = g.map.waterAt(p.x, p.z); return w ? w.depth : 0; };
  let weed = 0; for (let m = 0; m < 60; m += 0.5) if (depth(at(m)) > 2.6) { weed = m; break; }
  window.__shot0 = { x: P.x, z: P.z, ux, uz };
  return [['lakebed', weed + 2], ['walk-14m', 14], ['walk-20m', 20], ['walk-28m', 28], ['walk-38m', 38]].map(([n, m]) => ({ n, ...at(m), depth: +depth(at(m)).toFixed(2), m }));
});
console.log(JSON.stringify(shots));
for (const s of shots) {
  await page.evaluate((s) => {
    const g = __game, a = g.lake.aquatic, o = window.__shot0;
    g.gym361.holdClock(g.gym361.LOOK_TIME.day);
    if (g.gymLakebedHold) g.gymLakebedHold(false);
    a.update = () => {}; a.breath = 100;
    g.player.position.set(s.x, g.map.floorAt(s.x, s.z), s.z); g.player.velocity.set(0, 0, 0);
    g.player.yaw = Math.atan2(-o.ux, -o.uz); g.player.pitch = -0.12;
    const surf = g.map.waterAt(s.x, s.z)?.surface ?? 0, bed = g.map.heightAt(s.x, s.z);
    if (s.depth > 1.3) { a.setEye(Math.min(0.3, bed + 0.9 - surf)); a.set('under', 'capture'); }
    const p = document.querySelector('#oro-gym'); if (p) p.style.display = 'none';
  }, s);
  await page.waitForTimeout(5000);
  await page.screenshot({ path: `${out}/${pre}-${s.n}.png` });
  console.log(s.n, s.depth);
}
await browser.close(); await server.close();
