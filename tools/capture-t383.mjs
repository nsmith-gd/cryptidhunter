// #383 Natural trail and game paths: stills from the seven teleports the director named, 3:30 PM, panel hidden.
// node tools/capture-t383.mjs <outDir> <suffix>     e.g. node tools/capture-t383.mjs .ballast/media/t383 before
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2] ?? '.ballast/media/t383', suffix = process.argv[3] ?? 'after'; mkdirSync(out, { recursive: true });
const SPOTS = (process.env.SPOTS ?? 'car,trailWoods,climb,stairs,cameraPost,mantle,junction').split(',');
const PORT = Number(process.env.PORT ?? 4883);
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
console.log(errs.length ? errs.join('\n') : 'no page errors');
await browser.close(); await server.close();
