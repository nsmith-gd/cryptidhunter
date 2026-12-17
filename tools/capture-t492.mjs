// #492 Lake Simcoe readable (gyms/igopogo.html, the real game on the shore): the objective on arrival, the tell before a
// surfacing next to fish rising, the surfacing, and fishing: a bite near rising fish (the wait fast-forwarded for the
// capture) and 'Nothing biting' elsewhere. Run: npx vite build --base=./ && node tools/capture-t492.mjs [dist] [out]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFile, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const dist = resolve(process.argv[2] || 'dist'), out = process.argv[3] || '.ballast/media/t492', pre = process.argv[4] || 'after';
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
await page.goto(`http://localhost:${server.address().port}/gyms/igopogo.html?nofly`);
await page.waitForFunction(() => window.__game?.igopogo && document.getElementById('igo-skip'), null, { timeout: 900000, polling: 3000 });
await page.waitForTimeout(2000);
await page.click('#overlay').catch(() => {}); await page.waitForTimeout(1500);
const frames = (n = 2) => page.evaluate((n) => new Promise((ok) => { let k = 0; const f = () => (++k >= n ? ok() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const shot = async (name) => { await page.screenshot({ path: `${out}/${name}.jpg`, quality: 88 }); console.log('shot', name); };
const until = (fn, arg, ms = 900000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 200 });
const hold = (on) => page.evaluate((on) => { window.__game.sim.paused = on; }, on);
const panel = (on) => page.evaluate((on) => { const p = document.getElementById('igo-gym'); if (p) p.style.display = on ? '' : 'none'; }, on);
await page.evaluate(() => { const g = window.__game; g.scene.onBeforeRender = () => { for (const c of g.camera.children) if (!c.isLight) c.visible = false; }; });
await panel(false);
const look = (x, z, pitch = -0.08) => page.evaluate(([x, z, pitch]) => { const P = window.__game.player; P.yaw = Math.atan2(-(x - P.position.x), -(z - P.position.z)); P.pitch = pitch; }, [x, z, pitch]);
const stand = (x, z) => page.evaluate(([x, z]) => { const g = window.__game, P = g.player; P.position.set(x, g.map.heightAt(x, z), z); P.velocity?.set(0, 0, 0); }, [x, z]);
// 1) arrival: the objective
await frames(3); await shot('01-objective-on-arrival');
// 2) the tell, from the Point: skip to the next window (it rises in ~7 s, its tell from ~5 s before)
await page.evaluate(() => document.getElementById('igo-skip').click());
await until(() => window.__game.igopogo.schedule?.next || true);
const obs = await page.evaluate(() => { const g = window.__game, z = g.igopogo.schedule?.next?.zone ?? g.igopogo.zone; const o = Object.values(g.map.observation ?? {}); const tgt = z ?? { x: 6, z: -55 }; o.sort((a, b) => Math.hypot(a.x - tgt.x, a.z - tgt.z) - Math.hypot(b.x - tgt.x, b.z - tgt.z)); return o[0] ?? { x: 6, z: -17.8 }; });
console.log('obs', JSON.stringify(obs)); await stand(obs.x, obs.z);
await until(() => window.__game.igopogo.tellLevel > 0.9);
await hold(true);
const ig = await page.evaluate(() => ({ ...window.__game.igopogo.pos }));
await look(ig.x, ig.z, -0.1); await frames(2); await shot('02-tell-v-wake-and-swell-from-the-point');
await hold(false);
await until(() => window.__game.igopogo.riseLevel > 0.95);
await hold(true); const ig2 = await page.evaluate(() => ({ ...window.__game.igopogo.pos })); await look(ig2.x, ig2.z, -0.06); await frames(2); await shot('04-surfaced'); await hold(false);
// 3) fish rising off the open beach, and fishing there
const spots = await page.evaluate(() => window.__game.map.fishSpots);
const shoreAt = (x) => page.evaluate((x) => { const m = window.__game.map; for (let z = 10; z > -60; z -= 0.25) { const w = m.waterAt(x, z); if (w && w.kind === 'lake' && w.depth > 0.05) return z + 2.5; } return 0; }, x);
const sp = spots[1], shore = await shoreAt(sp.x);
await stand(sp.x, shore); await look(sp.x, sp.z, -0.3); await frames(2);
await page.waitForTimeout(4000); await hold(true); await frames(2); await shot('05-fish-rising-small-rings'); console.log('rings live', await page.evaluate(() => window.__game.fishRises.live.length)); await hold(false);
console.log('lookLake', await page.evaluate(() => window.__game.lookLake()));
await page.keyboard.down('KeyE'); await page.waitForTimeout(2500); await page.keyboard.up('KeyE');
await until(() => window.__game.fishing.state === 'waiting', null, 60000);
await page.evaluate(() => { const f = window.__game.fishing; console.log('near', f.near, 'wait', f.wait); f.t = f.wait - 1.5; });   // the capture skips most of the 20-40 s wait
await until(() => window.__game.fishing.state === 'bite'); await frames(1); await hold(true); await panel(false); await frames(2); await shot('06-bite-float-under-press-E'); await hold(false);
await page.evaluate(() => { const s = window.__game.survival, t = s.toast.bind(s); s.toast = (m) => { t(m); clearTimeout(s.toastTimer); }; });   // the capture keeps each message up
await page.keyboard.press('KeyE'); await frames(1); await shot('07-caught-a-fish'); console.log('fish', await page.evaluate(() => window.__game.survival.nutrition.food.fish));
// 4) a random spot: Nothing biting
await page.waitForTimeout(3000);
const far = { x: -2 }; const shore2 = await shoreAt(far.x);
await stand(far.x, shore2); await look(far.x, shore2 - 10, -0.3); await frames(2);
await page.keyboard.down('KeyE'); await page.waitForTimeout(2500); await page.keyboard.up('KeyE');
await until(() => window.__game.fishing.state === 'waiting');
await page.evaluate(() => { const f = window.__game.fishing; f.t = f.wait - 1; });
await until(() => window.__game.fishing.state === 'idle'); await frames(1); await shot('08-nothing-biting');
console.log('errors', errors.length, errors.slice(0, 3).join(' | '));
await browser.close(); server.close();
process.exit(0);
