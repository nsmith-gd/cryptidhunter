// #493 Lake Simcoe edges (index.html?map=simcoe): both headlands, the cedar swamp and blowdown, the woods and ridge behind the
// camps, the far land with no edge, the road gate and the Point bench. Run: npx vite build --base=./ && node tools/capture-t493.mjs [dist] [out]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFile, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const dist = resolve(process.argv[2] || 'dist'), out = process.argv[3] || '.ballast/media/t493', pre = process.argv[4] || 'after';
mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const server = createServer((q, r) => { const p = join(dist, decodeURIComponent(q.url.split('?')[0])); readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }); r.end(d); }); });
await new Promise((ok) => server.listen(0, ok));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${server.address().port}/index.html?map=simcoe&dev&seed=493`);
await page.waitForFunction(() => window.__game?.map?.edges, null, { timeout: 900000, polling: 3000 });
await page.waitForTimeout(3000);
for (let i = 0; i < 2; i++) { await page.evaluate(() => document.getElementById('overlay').click()); await page.waitForTimeout(1500); }
const frames = (n = 2) => page.evaluate((n) => new Promise((ok) => { let k = 0; const f = () => (++k >= n ? ok() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const shot = async (name) => { await frames(3); await page.screenshot({ path: `${out}/${name}.jpg`, quality: 88 }); console.log('shot', name); };
console.log('edges', JSON.stringify(await page.evaluate(() => window.__game.map.edges)));
await page.evaluate(() => { const g = window.__game; g.sim.paused = true; g.scene.onBeforeRender = () => { for (const c of g.camera.children) if (!c.isLight) c.visible = false; };
  for (const e of document.querySelectorAll('body > div')) if (!e.querySelector('canvas') && e.id !== 'overlay') e.style.visibility = 'hidden'; });
// eye at (x, z) (height above the ground + 1.65), looking at (tx, ty, tz)
const view = (x, z, tx, ty, tz, up = 1.65) => page.evaluate(([x, z, tx, ty, tz, up]) => {
  const g = window.__game, P = g.player, y = g.map.heightAt(x, z);
  P.position.set(x, y, z); P.yaw = Math.atan2(-(tx - x), -(tz - z)); P.pitch = Math.atan2(ty - (y + up), Math.hypot(tx - x, tz - z));
  g.camera.position.set(x, y + up, z); g.camera.rotation.set(P.pitch, P.yaw, 0, 'YXZ'); g.camera.updateMatrixWorld(true);
}, [x, z, tx, ty, tz, up]);
const sh = (x) => page.evaluate((x) => { const L = window.__game.map; let z = 0; for (z = 30; z > -60; z -= 0.25) { const w = L.waterAt(x, z); if (w && w.kind === 'lake') break; } return z; }, x);
let z;
z = await sh(-66); await view(-66, z + 3, -95, 4, z - 6); await shot('01-west-end-headland');
z = await sh(66); await view(66, z + 3, 95, 4, z - 6); await shot('02-east-end-headland');
const P = { x: 6, z: -17.81 };   // the Point lookout
await view(P.x, P.z, -90, 3, P.z - 10); await shot('03-from-the-point-west');
await view(P.x, P.z, 95, 3, P.z - 8); await shot('04-from-the-point-east');
await view(-12, 8, -12, 18, 120); await shot('05-behind-the-camps-woods-and-ridge');
z = await sh(-60); await view(-60, z + 25, -74, (await page.evaluate((z) => window.__game.map.heightAt(-74, z + 40), z)) + 1.2, z + 40); await shot('06-west-cedar-swamp');
await view(60, 44, 90, 3, 54); await shot('07-east-blowdown');
await view(60, 72, 70, 1.4, 82); await shot('08-road-gate-from-the-pull-off');
await view(64.2, 75.6, 67.4, (await page.evaluate(() => window.__game.map.heightAt(67.4, 79.3))) + 0.7, 79.3, 1.65); await shot('09-road-gate-close');
const B = await page.evaluate(() => { const b = window.__game.scene.getObjectByName('simcoe-point-bench'); return { x: b.position.x, y: b.position.y, z: b.position.z }; });
await view(B.x + 2.6, B.z + 2.2, B.x, B.y + 0.3, B.z, 1.2); await shot('10-point-bench-on-the-rock');
z = await sh(-72); await view(-72, z + 3, -150, 0, -200, 4); await shot('11-west-beach-end-out-to-the-haze');
await view(0, 60, 0, 25, 200, 2); await shot('12-south-woods-to-the-horizon');
console.log('errors', errors.length, errors.slice(0, 3).join(' | '));
await browser.close(); server.close();
process.exit(0);
