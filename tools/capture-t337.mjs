// #337 The rocky bank north of the lower campsite and the scripted first sprain: rush down it (Shift + W), see the
// warning, then the sprain and the health drop. node tools/capture-t337.mjs
import { createServer } from 'vite';
import { createRequire } from 'module';
import { mkdirSync, writeFileSync } from 'fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = '.ballast/media/t337'; mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 4837 }, logLevel: 'error' }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => { Element.prototype.requestPointerLock = function () { const el = this; Object.defineProperty(document, 'pointerLockElement', { get: () => el, configurable: true }); document.dispatchEvent(new Event('pointerlockchange')); }; });
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto('http://localhost:4837/index.html?map=oromedonte&dev&nodebugai');
await page.waitForFunction(() => window.__game?.overlay, null, { timeout: 120000 });
await page.waitForTimeout(3000);
await page.mouse.click(640, 600); await page.waitForTimeout(3000);
const place = (x, z, yaw, pitch = 0) => page.evaluate(([x, z, yaw, pitch]) => { const g = window.__game, p = g.player; p.position.x = x; p.position.z = z; p.position.y = g.map.heightAt(x, z) + 1.65; p.yaw = yaw; p.pitch = pitch; p.velocity?.set?.(0, 0, 0); }, [x, z, yaw, pitch]);
// 1 · the bank from the campsite edge, looking north
await place(-60, 66, 0, 0.12); await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/bank-from-campsite.png` });
// 3 · walking down the same bank (a fresh load) only warns: see the unit tests; here, the rush
// 2 · on the shelf, turn south and rush down
await place(-60, 47, Math.PI, -0.25); await page.waitForTimeout(800);
await page.evaluate(() => { const s = window.__game.survival, f = s.toast.bind(s); window.__toasts = []; s.toast = (m) => { window.__toasts.push({ m, t: performance.now() }); f(m); }; });
const log = [];
const read = async (t) => log.push({ t, ...(await page.evaluate(() => ({ health: Math.round(window.__game.survival.health.value), z: +window.__game.player.position.z.toFixed(1), slope: +window.__game.map.slopeAt(window.__game.player.position.x, window.__game.player.position.z).toFixed(2), toasts: window.__toasts.map((x) => x.m) }))) });
await read(0);
await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW');
let shotW = false, shotS = false;
for (let i = 1; i <= 24; i++) {
  await page.waitForTimeout(250); await read(i * 0.25);
  const L = log.at(-1);
  if (!shotW && L.toasts.length === 1) { shotW = true; await page.screenshot({ path: `${out}/rush-1-warning.png` }); }
  if (!shotS && L.health < 100) { shotS = true; await page.screenshot({ path: `${out}/rush-2-sprain.png` }); break; }
}
await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
writeFileSync(`${out}/rush-log.json`, JSON.stringify(log, null, 1));
console.log(JSON.stringify(log)); console.log(errs.length ? errs.join('\n') : 'no page errors');
console.log('injury', await page.evaluate(() => ({ count: window.__game.terrainInjury.count, scripted: window.__game.terrainInjury.scripted })));
await browser.close(); await server.close();
