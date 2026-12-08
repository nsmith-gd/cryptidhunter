// #384 Forest floor: stills from the five teleports the ticket names (3:30 PM, panel hidden), and the frame cost at the Rocky trail climb.
// node tools/capture-t384.mjs <outDir> <suffix>     e.g. node tools/capture-t384.mjs .ballast/media/t384 before
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2] ?? '.ballast/media/t384', suffix = process.argv[3] ?? 'after'; mkdirSync(out, { recursive: true });
const SPOTS = (process.env.SPOTS ?? 'trailWoods,ridgeGap,cameraPost,upperCamp,den').split(',');
const PORT = Number(process.env.PORT ?? 4884);
const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai`);
await page.waitForFunction(() => window.__game?.gym361 && window.__game.gymTeleport);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForTimeout(1500);
for (const id of SPOTS) {
  const at = await page.evaluate((id) => { const g = __game; g.gym361.holdClock(g.gym361.LOOK_TIME.day); g.gymTeleport(id); g.player.velocity.set(0, 0, 0);
    document.querySelector('#oro-gym').style.display = 'none'; const p = g.player.position; return [p.x, p.y, p.z].map((v) => v.toFixed(1)).join(','); }, id);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${id}-${suffix}.png` });
  console.log(id, at);
}
// frame cost at the heaviest spot: mean and 90th-percentile frame time over 6 s, and the renderer's draw calls and triangles
await page.evaluate(() => { const g = __game; g.gymTeleport('climb'); g.player.velocity.set(0, 0, 0); });
await page.waitForTimeout(3000);
const perf = await page.evaluate(() => new Promise((res) => { const t = []; let last = performance.now(); const end = last + 6000;
  const tick = (now) => { t.push(now - last); last = now; if (now < end) requestAnimationFrame(tick); else { t.sort((a, b) => a - b);
    const i = __game.renderer.info.render; res({ frames: t.length, meanMs: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(1), p90Ms: +t[Math.floor(t.length * 0.9)].toFixed(1), calls: i.calls, triangles: i.triangles }); } };
  requestAnimationFrame(tick); }));
console.log('perf', JSON.stringify(perf));
writeFileSync(`${out}/perf-climb-${suffix}.json`, JSON.stringify(perf, null, 1));
console.log(errs.length ? errs.join('\n') : 'no page errors');
await browser.close(); await server.close();
