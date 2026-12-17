// #479 Lead signs: each lead seen from 8 m back along the trail at 17:45 and 19:15 (dusk), the prompt at 4.5 m, two trips
// (the gym's reroll between), and the gym's lead spots. Run: npx vite build --base=./ && node tools/capture-t479.mjs [dist] [out]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFile, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const dist = resolve(process.argv[2] || 'dist'), out = process.argv[3] || '.ballast/media/t479', pre = process.argv[4] || 'after';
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
const clock = (m) => page.evaluate((m) => { const g = window.__game; g.gym361.holdClock(m); g.daylight?.snap?.(); }, m);
await hide();
// the held tools (the camera's children) stay out of the shots; the camera stands on the trail 8 m before each lead
await page.evaluate(() => { const g = window.__game; g.scene.onBeforeRender = () => { for (const c of g.camera.children) if (!c.isLight) c.visible = false; };
  g.arcAt = (s) => { const T = g.map.trails[0]; let acc = 0; for (let i = 1; i < T.length; i++) { const d = Math.hypot(T[i].x - T[i - 1].x, T[i].z - T[i - 1].z); if (acc + d >= s) { const t = (s - acc) / (d || 1); return { x: T[i - 1].x + (T[i].x - T[i - 1].x) * t, z: T[i - 1].z + (T[i].z - T[i - 1].z) * t }; } acc += d; } return T.at(-1); }; });
for (let trip = 1; trip <= 2; trip++) {
  if (trip > 1) { await page.evaluate(() => document.getElementById('og-reroll')?.click()); await frames(3); }
  const leads = await page.evaluate(() => [...window.__game.levelFlow.leadPlan.leads].sort((a, b) => a.s - b.s).map((l) => ({ s: l.s, kind: l.kind, x: (l.clue ?? l).x, z: (l.clue ?? l).z, y: (l.clue ?? l).y, dx: l.dx, dz: l.dz })));
  console.log('trip', trip, leads.map((l) => `${l.kind} ${l.s.toFixed(0)} m`).join(' · '));
  for (const [i, l] of leads.entries()) for (const [m, t] of [[17 * 60 + 45, '1745'], [19 * 60 + 15, '1915']]) {
    await clock(m);
    await page.evaluate((l) => { const g = window.__game, P = g.player, c = g.arcAt(Math.max(0, l.s - 8)), x = c.x, z = c.z, y = g.map.heightAt(x, z);
      P.position.set(x, y, z); P.velocity?.set(0, 0, 0); P.yaw = Math.atan2(-(l.x - x), -(l.z - z)); P.pitch = Math.atan2(g.map.heightAt(l.x, l.z) - (y + 1.65), Math.hypot(l.x - x, l.z - z)); }, l);
    await frames(4); await page.screenshot({ path: `${out}/trip${trip}-lead${i + 1}-${Math.round(l.s)}m-${l.kind}-from8m-${t}.jpg`, quality: 88 }); console.log('shot', trip, i + 1, t);
  }
  // the prompt within 5 m (panel shown again for the prompt only), and the gym's lead spots from the car
  const l = leads[0];
  await page.evaluate((l) => { const g = window.__game, P = g.player, c = g.arcAt(Math.max(0, l.s - 4.5)), x = c.x, z = c.z, y = g.map.heightAt(x, z);
    P.position.set(x, y, z); P.yaw = Math.atan2(-(l.x - x), -(l.z - z)); P.pitch = -0.3; for (const el of document.querySelectorAll('body > div')) el.style.visibility = ''; }, l);
  await clock(18 * 60); await frames(4); await page.screenshot({ path: `${out}/trip${trip}-lead1-prompt-4m5.jpg`, quality: 88 }); await hide();
}
await page.evaluate(() => { document.getElementById('og-leadspots')?.click(); const g = window.__game, P = g.player, T = g.map.trails[0]; P.position.set(T[0].x, g.map.heightAt(T[0].x, T[0].z) + 30, T[0].z); P.yaw = Math.atan2(-(T[8].x - T[0].x), -(T[8].z - T[0].z)); P.pitch = -0.5; });
await clock(17 * 60 + 45); await frames(4); await page.screenshot({ path: `${out}/gym-show-lead-spots.jpg`, quality: 88 });
console.log('readout', await page.evaluate(() => [...document.querySelectorAll('body *')].map((e) => e.textContent).find((t) => /^Lead spots/.test(t ?? '')) ?? ''));
console.log('errors', errors.length, errors.slice(0, 3).join(' | '));
await browser.close(); server.close();
process.exit(0);
