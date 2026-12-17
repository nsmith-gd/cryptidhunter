// #480 The Gouger's wind-up and post-hit grace in the hunt gym (gyms/oro-medonte.html?hunt): the wind-up (low, head down,
// the red pulsing direction cue), the hit and its "It's circling — move" status line, and a sidestep that makes it miss.
// Run: npx vite build --base=./ && node tools/capture-t480.mjs [dist] [out]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFile, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const dist = resolve(process.argv[2] || 'dist'), out = process.argv[3] || '.ballast/media/t480', pre = process.argv[4] || 'after';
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
await page.goto(`http://localhost:${server.address().port}/gyms/oro-medonte.html?hunt&nodebugai&nofly`);
await page.waitForFunction(() => window.__game?.overlay && window.__game.gym361 && window.__game.huntGym, null, { timeout: 900000, polling: 5000 });
await page.waitForTimeout(3000);
await page.click('#overlay'); await page.waitForTimeout(2000); await page.keyboard.press('F1');
const frames = (n = 2) => page.evaluate((n) => new Promise((ok) => { let k = 0; const f = () => (++k >= n ? ok() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const until = (fn, arg, ms = 600000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 250 });
const shot = async (name) => { await page.screenshot({ path: `${out}/${name}.jpg`, quality: 88 }); console.log('shot', name); };
const state = () => page.evaluate(() => { const H = window.__game.huntGym.hunt; return `${H.phase} hits ${H.hits} charges ${H.charges} grace ${H.grace.toFixed(1)} last wind-up ${H.lastWindup?.toFixed(2)}`; });
// light to see it by, the view on it, the held tools out of the way
await page.evaluate(() => { const g = window.__game; g.gym361.holdClock(17 * 60 + 30); g.daylight?.snap?.(); g.scene.onBeforeRender = () => { for (const c of g.camera.children) if (!c.isLight) c.visible = false; }; });
await until(() => window.__game.huntGym.hunt.phase === 'shadow');
const face = () => page.evaluate(() => { const g = window.__game, P = g.player, a = g.cryptids.cryptids.find((c) => c.profile.id === 'gouger').agent; P.yaw = Math.atan2(-(a.x - P.position.x), -(a.z - P.position.z)); P.pitch = -0.08; });
// 1) the wind-up, square on to you
await until(() => { const H = window.__game.huntGym.hunt; if (H.phase === 'shadow' && H.grace <= 0) H.startSetup(); return H.phase === 'setup'; });
await face(); await frames(2); await shot('windup-low-head-down-red-cue'); console.log(await state());
// 2) stand still: the hit, then "It's circling — move"
await until(() => window.__game.huntGym.hunt.hits >= 1, null, 600000);
await face(); await frames(2); await shot('after-hit-its-circling-move'); console.log(await state());
await page.waitForTimeout(4000); await face(); await frames(2); await shot('grace-circling-readout'); console.log(await state());
// 3) once the grace is up: a wind-up, and you step 3 m off its line: it thunders past
await until(() => { const H = window.__game.huntGym.hunt; if (H.phase === 'shadow' && H.grace <= 0) H.startSetup(); return H.phase === 'setup'; }, null, 600000);
await face(); await frames(1);
await page.evaluate(() => { const g = window.__game, P = g.player, H = g.huntGym.hunt, px = -H.line.z, pz = H.line.x;
  for (const s of [1, -1]) { const x = P.position.x + px * 3 * s, z = P.position.z + pz * 3 * s; if (g.cryptids.cryptids[0].agent.grid?.isWalkable?.(x, z) ?? true) { P.position.set(x, g.map.heightAt(x, z), z); break; } } });
await until(() => { const H = window.__game.huntGym.hunt; return H.phase !== 'setup' && H.phase !== 'charge'; }, null, 600000);
await face(); await frames(2); await shot('sidestep-it-missed'); console.log(await state(), await page.evaluate(() => window.__game.huntGym.hunt.log.slice(-3).map((l) => `${l.to}: ${l.why}`).join(' / ')));
console.log('errors', errors.length, errors.slice(0, 3).join(' | '));
await browser.close(); server.close();
process.exit(0);
