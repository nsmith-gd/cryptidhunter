// #486 Level 1 camera vs Oro-Medonte: held (1), mid-raise, and dropped by the Gouger.
// Run: npx vite build --base=./ && node tools/capture-mmxqjdh6t.mjs <outDir> <prefix>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = 'captures'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4881);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(1800000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?seed=1&t=16:00`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
await page.addStyleTag({ content: '#oro-gym { display: none !important; }' });
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const res = {};
// Oro: camera out (1), lowered in the right hand.
res.held = await page.evaluate(() => { const g = __game; if (!g.loadout.hands.has('camera')) dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit1' })); g.player.pitch = -0.1; return { right: g.loadout.hands.right, held: g.photo.held }; });
await page.waitForTimeout(1500); await shot('oro-held');
// Mid-raise: frozen part way up to the eye (the same photo-camera raise animation Level 1 uses).
await page.evaluate(() => { const p = __game.photo; p.wantRaised = true; p.raise = 0.45; p._t486 = p.update.bind(p); p.update = (dt) => { p.raise = 0.45; return p._t486(0); }; });
await page.waitForTimeout(800); await shot('oro-raising');
await page.evaluate(() => { const p = __game.photo; p.update = p._t486; p.wantRaised = false; p.raise = 0; });
await page.waitForTimeout(600);
// Dropped: the Gouger knocks it out of your hand; look down at it from 1 m.
res.dropped = await page.evaluate(() => { const g = __game, p = g.player, h = g.gougerHit; h.dropCamera(p.position.clone());
  const d = h.dropped, dx = d.x - p.position.x, dz = d.z - p.position.z, r = Math.hypot(dx, dz);
  p.position.x = d.x - dx / r * 1.0; p.position.z = d.z - dz / r * 1.0; p.yaw = Math.atan2(-dx, -dz); p.pitch = -0.95;
  return { x: +d.x.toFixed(1), z: +d.z.toFixed(1), hand: g.loadout.hands.right, parts: d.mesh.children.length }; });
await page.waitForTimeout(1500); await shot('oro-dropped');
// Level 1, for comparison: the same camera in the left hand.
await page.goto(`http://localhost:${PORT}/tunnel.html?gym&cleared&seed=101`);
await page.waitForFunction(() => window.__l01, null, { timeout: 1800000 });
await page.waitForFunction(() => /Click to start/.test(document.body.innerText), null, { timeout: 1800000 }).catch(() => {});
await page.evaluate(() => { for (const el of document.querySelectorAll('.l01-screen, #back-to-menu')) el.style.display = 'none'; __l01.input.locked = true; __l01.player.pitch = -0.1; if (!__l01.flashlight.on) __l01.flashlight.toggle(); });
await page.waitForTimeout(3000); await shot('level1-held');
res.errors = errors;
writeFileSync(`${out}/t486.json`, JSON.stringify(res, null, 1));
console.log(JSON.stringify(res));
console.log('errors', errors.length);
await browser.close(); server.kill();
