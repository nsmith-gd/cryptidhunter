// #409 The radio tower and the ranger cabin: from the gym's teleports, facing the tower (or the cabin), plus the paper map.
// Run: npx vite build --base=./ && node tools/capture-t409.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t409';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4709);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(300000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gym340 && document.querySelector('#og-ro b'));
await page.waitForTimeout(1500);
await page.click('#overlay');
await page.waitForFunction(() => __game.input.locked);
await page.evaluate(() => { document.querySelector('#oro-gym').style.display = 'none'; });
const SHOTS = (process.env.SHOTS ?? 'den,shore,meadow,upperCamp,clearing_glade').split(',');
const aim = async (id, target = 'tower', pitch = 0.12) => { await page.evaluate((id) => __game.gymTeleport(id), id); await page.waitForTimeout(800); return page.evaluate(([id, target, pitch]) => {
  const G = __game;
  const t = target === 'tower' ? G.map.tower.world : G.map.cabin.group.position, p = G.player.position;
  G.player.yaw = Math.atan2(-(t.x - p.x), -(t.z - p.z)); G.player.pitch = pitch;
  return { id, dist: Math.round(Math.hypot(t.x - p.x, t.z - p.z)) };
}, [id, target, pitch]); };
for (const id of SHOTS) {
  const r = await aim(id); await page.waitForTimeout(2500);
  const k = await page.evaluate(() => __game.map.tower.k.toFixed(2));
  console.log(id, 'to tower', r.dist, 'm, stand-in scale', k);
  await page.screenshot({ path: `${out}/tower-from-${id}.png` });
}
const c = await aim('shore', 'cabin', 0.02); await page.waitForTimeout(2500); console.log('shore to cabin', c.dist, 'm');
await page.screenshot({ path: `${out}/cabin-from-shore.png` });
// dusk: the light blinks
await page.evaluate(() => { const G = __game; G.hunt.elapsed = (G.map.clock.seconds) * 0.97; });
await aim('meadow', 'tower', 0.32); await page.waitForTimeout(3000);
await page.screenshot({ path: `${out}/tower-dusk-meadow.png` });
await page.waitForTimeout(800); await page.screenshot({ path: `${out}/tower-dusk-meadow-blink.png` });
await page.evaluate(() => { __game.hunt.elapsed = 0; });
await aim('shore'); await page.waitForTimeout(1500);
await page.keyboard.press('KeyM'); await page.waitForTimeout(2000);
await page.screenshot({ path: `${out}/paper-map.png` });
if (errors.length) console.log('ERRORS', errors);
await browser.close(); server.kill();
