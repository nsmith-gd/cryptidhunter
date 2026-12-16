// #463 The lit campfire as a night landmark: stills at 19:40 and 20:15 from 'Campsite (fire lit)' and 'Campfire from the
// trail, 80 m', and a walk down the trail toward the fire at 20:15 (frames from 80 m to 8 m). The spots come from the
// build's own look spots, or (for an older build without them) from a JSON file of { campFire, campFire80, path }.
// Run: npx vite build --base=./ && node tools/capture-t463.mjs [distDir] [outDir] [prefix] [spots.json]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFile, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const dist = resolve(process.argv[2] || 'dist'), out = process.argv[3] || '.ballast/media/t463', pre = process.argv[4] || 'after', spotsFile = process.argv[5];
mkdirSync(`${out}/frames-${pre}`, { recursive: true });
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
await page.goto(`http://localhost:${server.address().port}/gyms/oro-medonte.html?nodebugai&nofly`);
await page.waitForFunction(() => window.__game?.overlay && window.__game.gym361, null, { timeout: 900000, polling: 5000 });
await page.waitForTimeout(3000);
await page.click('#overlay'); await page.waitForTimeout(2000); await page.keyboard.press('F1');
const hide = () => page.evaluate(() => { for (const el of document.querySelectorAll('body > div')) if (!el.querySelector('canvas')) el.style.visibility = 'hidden'; });
const frames = (n = 2) => page.evaluate((n) => new Promise((ok) => { let k = 0; const f = () => (++k >= n ? ok() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
// light the lower camp's fire (the ring nearest the lower campsite) and hold it lit, in any build
const light = () => page.evaluate(() => {
  const g = window.__game, cs = g.campSite; if (!cs) return false;
  if (g.gymLightFire) return !!g.gymLightFire();
  const lc = g.map.places.find((p) => p.id === 'lowerCamp');
  const ring = cs.rings.reduce((b, r) => (Math.hypot(r.x - lc.x, r.z - lc.z) < Math.hypot(b.x - lc.x, b.z - lc.z) ? r : b), cs.rings[0]);
  ring.lit = true; ring.left = 1e9; ring.fire.group.visible = true; return true;
});
let spots = spotsFile && existsSync(spotsFile) ? JSON.parse(readFileSync(spotsFile, 'utf8')) : null;
if (!spots) {   // read them off this build's look spots; the walk: the trail from 80 m back to 8 m short of the camp's way in
  spots = {};
  for (const k of ['campfire', 'campfire80']) {
    await page.evaluate((k) => window.__game.gym361.goLook(k), k); await frames(2);
    spots[k] = await page.evaluate(() => { const p = window.__game.player; return { x: p.position.x, z: p.position.z, yaw: p.yaw, pitch: p.pitch }; });
  }
  spots.fire = await page.evaluate(() => { const r = window.__game.gymLightFire(); return { x: r.x, z: r.z }; });
  spots.path = await page.evaluate(([a, f]) => {
    const T = window.__game.map.trails[0], near = (p) => T.reduce((b, q, i) => (Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(T[b].x - p.x, T[b].z - p.z) ? i : b), 0);
    const i0 = near(a), i1 = near(f), pts = [];
    for (let i = i0; i <= i1; i++) pts.push({ x: T[i].x, z: T[i].z });
    const out = []; let acc = 0;   // resample every 2 m, stop 8 m from the fire
    for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); for (let s = 0; s < l; s += 2) { const u = s / l, x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * u, z = pts[i - 1].z + (pts[i].z - pts[i - 1].z) * u; if (Math.hypot(x - f.x, z - f.z) > 8) out.push({ x, z }); } }
    return out;
  }, [spots.campfire80, spots.fire]);
  writeFileSync(`${out}/spots.json`, JSON.stringify(spots));
}
console.log('lit', await light());
await hide();
const stand = (s) => page.evaluate((s) => { const g = window.__game, p = g.player; p.position.set(s.x, g.map.heightAt(s.x, s.z), s.z); p.velocity?.set(0, 0, 0);
  if (s.yaw != null) { p.yaw = s.yaw; p.pitch = s.pitch ?? -0.05; } else { p.yaw = Math.atan2(-(s.lx - s.x), -(s.lz - s.z)); p.pitch = -0.04; } }, s);
const clock = (m) => page.evaluate((m) => { const g = window.__game; g.gym361.holdClock(m); g.daylight?.snap?.(); }, m);
for (const [k, name] of [['campfire', 'campsite'], ['campfire80', 'trail-80m']]) for (const [m, t] of [[19 * 60 + 40, '1940'], [20 * 60 + 15, '2015']]) {
  await clock(m); await stand(spots[k]); await light(); await frames(4); await page.screenshot({ path: `${out}/${pre}-${name}-${t}.jpg`, quality: 88 }); console.log(pre, name, t);
}
await clock(20 * 60 + 15);
for (let i = 0; i < spots.path.length; i++) {
  const p = spots.path[i], q = spots.path[Math.min(spots.path.length - 1, i + 3)];
  const ahead = i + 3 < spots.path.length ? q : spots.fire;
  await stand({ x: p.x, z: p.z, lx: (ahead.x * 0.6 + spots.fire.x * 0.4), lz: (ahead.z * 0.6 + spots.fire.z * 0.4) });
  await frames(2); await page.screenshot({ path: `${out}/frames-${pre}/walk-${String(i).padStart(3, '0')}.jpg`, quality: 85 });
}
console.log('walk frames', spots.path.length, 'errors', errors.length, errors.slice(0, 3).join(' | '));
await browser.close(); server.close();
process.exit(0);
