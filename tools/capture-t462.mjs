// #462 Dusk-to-night smoothness: stills at 18:30, 19:00, 19:15, 19:40, 20:00, 20:15 from the Trail (woods) and Meadow look
// spots, plus a timelapse of the Play dusk span (18:30 -> 20:30, one frame every 2 trip minutes, the light easing between
// frames as in play). The clock is driven from outside so the same script captures any build (before and after).
// Run: npx vite build --base=./ && node tools/capture-t462.mjs [distDir] [outDir] [prefix]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFile } from 'node:fs';
import { join, extname, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const dist = resolve(process.argv[2] || 'dist'), out = process.argv[3] || '.ballast/media/t462', pre = process.argv[4] || 'after';
mkdirSync(`${out}/frames-${pre}`, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const server = createServer((q, r) => { const p = join(dist, decodeURIComponent(q.url.split('?')[0])); readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }); r.end(d); }); });
await new Promise((ok) => server.listen(0, ok));
const PORT = server.address().port;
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
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?nodebugai&nofly`);
await page.waitForFunction(() => window.__game?.overlay && window.__game.gym361, null, { timeout: 900000, polling: 5000 });
await page.waitForTimeout(3000);
await page.click('#overlay'); await page.waitForTimeout(2000); await page.keyboard.press('F1');
await page.evaluate(() => { for (const el of document.querySelectorAll('body > div')) if (!el.querySelector('canvas')) el.style.visibility = 'hidden'; });
const frames = (n = 2) => page.evaluate((n) => new Promise((ok) => { let k = 0; const f = () => (++k >= n ? ok() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const at = (m, snap) => page.evaluate(([m, snap]) => { const g = window.__game; g.gym361.holdClock(m); if (snap) g.daylight?.snap?.(); }, [m, snap]);
const hm = (m) => `${Math.floor(m / 60)}${String(m % 60).padStart(2, '0')}`;
const STILLS = [18 * 60 + 30, 19 * 60, 19 * 60 + 15, 19 * 60 + 40, 20 * 60, 20 * 60 + 15];
for (const spot of ['trail', 'meadow']) {
  await page.evaluate((s) => window.__game.gym361.goLook(s, { t: 18 * 60 + 30 }), spot);
  await page.evaluate(() => { for (const el of document.querySelectorAll('body > div')) if (!el.querySelector('canvas')) el.style.visibility = 'hidden'; });
  for (const m of STILLS) { await at(m, true); await frames(3); await page.screenshot({ path: `${out}/${pre}-${spot}-${hm(m)}.jpg`, quality: 88 }); console.log(pre, spot, hm(m)); }
  // the timelapse: 18:30 -> 20:30, 2 trip minutes a frame, eased in between (no snap after the first)
  await at(18 * 60 + 30, true); await frames(3);
  for (let i = 0, m = 18 * 60 + 30; m <= 20 * 60 + 30; m += 2, i++) {
    await at(m, false); await frames(1);
    await page.screenshot({ path: `${out}/frames-${pre}/${spot}-${String(i).padStart(3, '0')}.jpg`, quality: 85 });
  }
  console.log(pre, spot, 'timelapse done');
}
console.log('errors', errors.length, errors.slice(0, 3).join(' | '));
await browser.close(); server.close();
process.exit(0);
