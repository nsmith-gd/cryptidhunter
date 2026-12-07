// #361 Oro-Medonte look spots: the 'before' stills from all eight spots at 3:30 PM and at 7:00 PM dusk.
// node tools/capture-t361.mjs [suffix]   (writes .ballast/media/t361/<spot>-<1530|1900>[suffix].png)
import { createServer } from 'vite';
import { createRequire } from 'module';
import { mkdirSync } from 'fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.env.OUT ?? '.ballast/media/t361', suffix = process.argv[2] ?? ''; mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 4861 }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => { Element.prototype.requestPointerLock = function () { const el = this; Object.defineProperty(document, 'pointerLockElement', { get: () => el, configurable: true }); document.dispatchEvent(new Event('pointerlockchange')); }; });
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
// the URL route: ?look=car straight to the first still
await page.goto('http://localhost:4861/gyms/oro-medonte.html?look=car&nodebugai');
await page.waitForFunction(() => window.__game?.gym361?.look.id === 'car', null, { timeout: 180000 });
await page.mouse.click(640, 360); await page.waitForTimeout(2500);
const spots = Object.keys(await page.evaluate(() => window.__game.gym361.LOOK_SPOTS));
for (const dusk of [false, true]) for (const id of spots) {
  await page.evaluate(([id, dusk]) => window.__game.gym361.lookAt(id, dusk), [id, dusk]);
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `${out}/${id}-${dusk ? '1900' : '1530'}${suffix}.png` });
  console.log(id, dusk ? 'dusk' : 'day', await page.evaluate(() => { const p = window.__game.player; return [p.position.x, p.position.y, p.position.z].map((v) => v.toFixed(1)).join(','); }));
}
console.log(errs.length ? errs.join('\n') : 'no page errors');
await browser.close(); await server.close();
