// #361 Oro-Medonte look spots: one still per spot for the look-development reference board.
// Run: npx vite build --base=./ && node tools/capture-t361.mjs [outDir] [--dusk]
//   outDir defaults to docs/art/oro-medonte/before. Day spots hold 3:30 PM; --dusk adds a 7:00 PM set (<spot>-dusk.png).
//   SPOTS=trail,den to choose. Same Playwright flow as capture-t365/t366 (vite preview, pointer-lock stub, swiftshader).
import { createRequire } from 'node:module';
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'docs/art/oro-medonte/before', dusk = process.argv.includes('--dusk');
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4661);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const SPOTS = (process.env.SPOTS ?? 'trailhead,trail,ridgegap,meadow,overlook,shore,stream,den').split(',');
const log = {};
for (const time of dusk ? ['day', 'dusk'] : ['day']) for (const spot of SPOTS) {
  await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?look=${spot}${time === 'dusk' ? '&dusk' : ''}`);
  await page.waitForFunction(() => window.__game?.gym361 && document.querySelector('#og-ro b'));
  await page.waitForTimeout(1500);
  await page.click('#overlay');
  await page.waitForFunction(() => __game.input.locked);
  await page.waitForTimeout(400);
  log[`${spot}${time === 'dusk' ? '-dusk' : ''}`] = await page.evaluate(([spot, time]) => {
    const g = __game; g.gym361.goLook(spot, { dusk: time === 'dusk' });
    document.querySelector('#oro-gym').style.display = 'none';
    const p = g.player.position; return { at: [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)], yaw: +g.player.yaw.toFixed(2), clock: Math.round(g.hunt.clockMinutes) };
  }, [spot, time]);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${spot}${time === 'dusk' ? '-dusk' : ''}.png` });
}
let commit = ''; try { commit = execSync('git rev-parse --short HEAD').toString().trim(); } catch { /* not a checkout */ }
writeFileSync(`${out}/spots.json`, JSON.stringify({ commit, captured: new Date().toISOString().slice(0, 10), spots: log }, null, 1));
if (errors.length) console.log('ERRORS', errors);
await browser.close(); server.kill();
console.log('done', commit);
