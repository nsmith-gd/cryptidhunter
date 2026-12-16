// #464 Ground evidence: the gym's evidence sampler (each sign fresh and old, and a deer print) on leaf litter, pine
// needles and the meadow at 15:30, 19:15 and 20:15 (torch on), and two shots of the Gouger's own signs on the trail.
// Run: npx vite build --base=./ && node tools/capture-t464.mjs [distDir] [outDir] [prefix]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFile, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const dist = resolve(process.argv[2] || 'dist'), out = process.argv[3] || '.ballast/media/t464', pre = process.argv[4] || 'after', only = process.argv[5] ? process.argv[5].split(',') : null;   // only: e.g. meadow (and no trail shots)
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
await page.goto(`http://localhost:${server.address().port}/gyms/oro-medonte.html?nodebugai&nofly`);
await page.waitForFunction(() => window.__game?.overlay && window.__game.gym361, null, { timeout: 900000, polling: 5000 });
await page.waitForTimeout(3000);
await page.click('#overlay'); await page.waitForTimeout(2000); await page.keyboard.press('F1');
const hide = () => page.evaluate(() => { for (const el of document.querySelectorAll('body > div')) if (!el.querySelector('canvas')) el.style.visibility = 'hidden'; });
const frames = (n = 2) => page.evaluate((n) => new Promise((ok) => { let k = 0; const f = () => (++k >= n ? ok() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
// (unused here) (the ring nearest the lower campsite) and hold it lit, in any build
const light = () => page.evaluate(() => {
  const g = window.__game, cs = g.campSite; if (!cs) return false;
  if (g.gymLightFire) return !!g.gymLightFire();
  const lc = g.map.places.find((p) => p.id === 'lowerCamp');
  const ring = cs.rings.reduce((b, r) => (Math.hypot(r.x - lc.x, r.z - lc.z) < Math.hypot(b.x - lc.x, b.z - lc.z) ? r : b), cs.rings[0]);
  ring.lit = true; ring.left = 1e9; ring.fire.group.visible = true; return true;
});
const torch = (on) => page.evaluate((on) => { const f = window.__game.flashlight; f.batteryLife = Infinity; f.battery = Math.max(f.battery ?? 1, 1); f.held = true; f.on = on; f.setLit(on); }, on);
const clock = (m) => page.evaluate((m) => { const g = window.__game; g.gym361.holdClock(m); g.daylight?.snap?.(); }, m);
await hide();
// the sampler on each ground, at 15:30, 19:15 and 20:15 (torch on at 20:15)
for (const [spot, name] of [['sampler', 'litter'], ['samplerneedles', 'needles'], ['samplermeadow', 'meadow']]) {
  if (only && !only.includes(name)) continue;
  const ok = await page.evaluate((s) => !!window.__game.gym361.LOOK_SPOTS[s], spot); if (!ok) { console.log('no spot', spot); continue; }
  for (const [m, t] of [[15 * 60 + 30, '1530'], [19 * 60 + 15, '1915'], [20 * 60 + 15, '2015']]) {
    await page.evaluate(([s, m]) => window.__game.gym361.goLook(s, { t: m }), [spot, m]); await clock(m); await torch(m > 20 * 60);
    await frames(4); await page.screenshot({ path: `${out}/${pre}-sampler-${name}-${t}.jpg`, quality: 88 }); console.log(pre, name, t);
  }
}
await torch(false);
// two shots of the Gouger's own signs on the trail (the nearest lead hair or droppings, and a print pair), at 19:15
const real = only ? [] : await page.evaluate(() => {
  const g = window.__game, own = g.clues.clues.filter((c) => c.cryptidId === 'gouger'), p = g.player.position;
  const pick = (f) => own.filter(f).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  return [pick((c) => c.type === 'hair' || c.type === 'scat'), pick((c) => c.type === 'footprint' && !c.data?.lead) ?? pick((c) => c.type === 'footprint')].filter(Boolean).map((c) => ({ type: c.type, x: c.x, z: c.z, y: c.y, lead: !!c.data?.lead }));
});
console.log('real signs', JSON.stringify(real));
await clock(19 * 60 + 15);
for (const [i, c] of real.entries()) {
  await page.evaluate((c) => { const g = window.__game, P = g.player; let best = null;
    for (let a = 0; a < 16; a++) { const x = c.x + Math.cos(a / 16 * 6.283) * 2.2, z = c.z + Math.sin(a / 16 * 6.283) * 2.2, y = g.map.heightAt(x, z);
      if (!g.map.colliders.some((b) => !b.step && b.max.y > y + 0.3 && x > b.min.x - 0.4 && x < b.max.x + 0.4 && z > b.min.z - 0.4 && z < b.max.z + 0.4) && (!best || y < best.y)) best = { x, z, y }; }
    best ??= { x: c.x + 2.2, z: c.z, y: g.map.heightAt(c.x + 2.2, c.z) };
    P.position.set(best.x, best.y, best.z); P.velocity?.set(0, 0, 0); P.yaw = Math.atan2(-(c.x - best.x), -(c.z - best.z)); P.pitch = Math.atan2(c.y - (best.y + 1.65), 2.2); }, c);
  await frames(4); await page.screenshot({ path: `${out}/${pre}-trail-sign-${i + 1}-${c.type}.jpg`, quality: 88 }); console.log(pre, 'trail sign', i + 1, c.type);
}
console.log('errors', errors.length, errors.slice(0, 3).join(' | '));
await browser.close(); server.close();
process.exit(0);
