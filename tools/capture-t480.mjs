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
const until = async (fn, arg, ms = 900000) => { const t0 = Date.now(); for (;;) {   // polls, and every 30 s prints where the hunt is
  try { await page.waitForFunction(fn, arg, { timeout: 30000, polling: 250 }); return; } catch (e) { if (!/Timeout/i.test(e.message) || Date.now() - t0 > ms) throw e; }
  console.log('  ...', await page.evaluate(() => { const g = window.__game, H = g.huntGym.hunt, a = g.cryptids.cryptids.find((c) => c.profile.id === 'gouger').agent; return `${H.phase} d ${Math.hypot(a.x - g.player.position.x, a.z - g.player.position.z).toFixed(1)} ${H.log.slice(-2).map((l) => `${l.t}:${l.to}:${l.why}`).join(' / ')}`; })); } };
const shot = async (name) => { await page.screenshot({ path: `${out}/${name}.jpg`, quality: 88 }); console.log('shot', name); };
const state = () => page.evaluate(() => { const H = window.__game.huntGym.hunt; return `${H.phase} hits ${H.hits} charges ${H.charges} grace ${H.grace.toFixed(1)} last wind-up ${H.lastWindup?.toFixed(2)}`; });
// light to see it by, the view on it, the held tools out of the way
await page.evaluate(() => { const g = window.__game; g.gym361.holdClock(17 * 60 + 30); g.daylight?.snap?.(); g.scene.onBeforeRender = () => { for (const c of g.camera.children) if (!c.isLight) c.visible = false; }; });
await until(() => window.__game.huntGym.hunt.phase === 'shadow');
const face = () => page.evaluate(() => { const g = window.__game, P = g.player, a = g.cryptids.cryptids.find((c) => c.profile.id === 'gouger').agent; P.yaw = Math.atan2(-(a.x - P.position.x), -(a.z - P.position.z)); P.pitch = -0.08; });
// 1) the wind-up, square on to you (forced once it has a clear line at you); the sim held still for the stills
const windupNow = () => until(() => { const g = window.__game, H = g.huntGym.hunt, c = g.cryptids.cryptids.find((k) => k.profile.id === 'gouger');
  if (H.phase === 'shadow' && H.grace <= 0 && c.p && H.blockedAt(c.p) == null && Math.hypot(c.agent.x - c.p.x, c.agent.z - c.p.z) > 8) H.startSetup(); return H.phase === 'setup'; });
const hold = (on) => page.evaluate((on) => { window.__game.sim.paused = on; }, on);
await windupNow(); await hold(true); await face(); await frames(2); await shot('windup-red-cue-ahead'); console.log(await state());
await page.evaluate(() => { const g = window.__game, P = g.player; P.yaw += 1.6; });   // look away: the cue still points at it
await frames(2); await shot('windup-red-cue-it-is-to-your-left');
await page.evaluate(() => { const g = window.__game, cam = g.camera, a = g.cryptids.cryptids.find((c) => c.profile.id === 'gouger').agent, P = g.player.position;
  cam.userData.save = { p: cam.position.clone(), q: cam.quaternion.clone() };
  const dx = P.x - a.x, dz = P.z - a.z, d = Math.hypot(dx, dz), sx = -dz / d, sz = dx / d, x = a.x + dx / d * 3.2 + sx * 1.6, z = a.z + dz / d * 3.2 + sz * 1.6;
  cam.position.set(x, g.map.heightAt(x, z) + 0.9, z); cam.lookAt(a.x, g.map.heightAt(a.x, a.z) + 0.45, a.z); });
await frames(2); await shot('windup-pose-low-head-down');
await page.evaluate(() => { const cam = window.__game.camera, s = cam.userData.save; cam.position.copy(s.p); cam.quaternion.copy(s.q); });
await face(); await hold(false);
// open ground for the rest (the gym's spot is beside a trunk, so a charge from most sides runs into it): no blocked cell
// within 3 m, the Gouger kept where it is
await page.evaluate(() => { const g = window.__game, c = g.cryptids.cryptids.find((k) => k.profile.id === 'gouger'), grid = c.agent.grid, P = g.player.position;
  const open = (x, z) => { for (let r = 0; r <= 3; r += 0.5) for (let a = 0; a < 6.283; a += 0.4) if (!grid.isWalkable(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false; return true; };
  for (let r = 4; r < 60; r += 2) for (let a = 0; a < 6.283; a += 0.3) { const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
    if (open(x, z) && Math.abs(g.map.heightAt(x, z) - g.map.heightAt(P.x, P.z)) < 2) { P.set(x, g.map.heightAt(x, z), z); return; } } });
// 2) stand still: the hit, then "It's circling — move"
await until(() => { const g = window.__game, H = g.huntGym.hunt, c = g.cryptids.cryptids.find((k) => k.profile.id === 'gouger');
  if (H.phase === 'shadow' && H.grace <= 0 && !H.hits && c.p && H.blockedAt(c.p) == null) H.startSetup(); return H.hits >= 1; });
await hold(true); await face(); await frames(2); await shot('after-hit-its-circling-move'); console.log(await state()); await hold(false);
await page.waitForTimeout(6000); await hold(true); await face(); await frames(2); await shot('grace-circling-readout'); console.log(await state()); await hold(false);
// 3) once the grace is up: a wind-up, and you step 3 m off its line: it thunders past
await windupNow(); await hold(true);
await page.evaluate(() => { const g = window.__game, P = g.player, H = g.huntGym.hunt, px = -H.line.z, pz = H.line.x;
  for (const s of [1, -1]) { const x = P.position.x + px * 3 * s, z = P.position.z + pz * 3 * s; if (g.cryptids.cryptids.find((c) => c.profile.id === 'gouger').agent.grid?.isWalkable?.(x, z) ?? true) { P.position.set(x, g.map.heightAt(x, z), z); break; } } });
await hold(false);
await until(() => { const H = window.__game.huntGym.hunt; return H.phase !== 'setup' && H.phase !== 'charge'; }, null, 600000);
await face(); await frames(2); await shot('sidestep-it-missed'); console.log(await state(), await page.evaluate(() => window.__game.huntGym.hunt.log.slice(-3).map((l) => `${l.to}: ${l.why}`).join(' / ')));
console.log('errors', errors.length, errors.slice(0, 3).join(' | '));
await browser.close(); server.close();
process.exit(0);
