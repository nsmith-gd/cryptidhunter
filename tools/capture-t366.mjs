// #366 Cliff look stills. Run: npx vite build --base=./ && node tools/capture-t365.mjs <outDir> [prefix] [--clip]
//   Stills from the gym look spots: the middle ridge gap, the den gap and the overlook (SPOTS=a,b to choose).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';
import { resolve, join } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t366', prefix = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : 'after', clip = process.argv.includes('--clip');
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4666);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...(clip ? { recordVideo: { dir: out, size: { width: 960, height: 540 } } } : {}) });
const page = await ctx.newPage();
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const shots = (process.env.SPOTS ?? 'ridgeGap,denGap,overlook,ridgeCliff,denCliff').split(',');
// Capture-only views straight at the faces (injected into the gym's spots, so they work on any build):
const EXTRA = {
  ridgeCliff: { name: 'Middle ridge cliff, west of the gap', x: -64, z: 97, look: [-72, 80], pitch: 0.18 },
  denCliff: { name: 'North cliffs, west of the den gap', x: -114, z: -203, look: [-121, -220], pitch: 0.2 },
};
for (const id of clip ? ['stream'] : shots) {
  await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html${EXTRA[id] ? '' : `?look=${id}`}`);
  await page.waitForFunction(() => window.__game?.gym340 && document.querySelector('#og-ro b'));
  await page.waitForTimeout(1500);
  await page.click('#overlay');
  await page.waitForFunction(() => __game.input.locked);
  await page.evaluate(([id, extra]) => { const g = __game; if (extra) { g.gym340.SPOTS[id] = extra; g.gymTeleport(id); } else if (!new URLSearchParams(location.search).get('look') || !g.gymLook) { g.gymTeleport(id === 'overlook' && g.gym340.SPOTS.overlook ? 'overlook' : id); } document.querySelector('#oro-gym').style.display = 'none'; }, [id, EXTRA[id] ?? null]);
  await page.waitForTimeout(clip ? 9000 : 2500);
  if (!clip) await page.screenshot({ path: `${out}/${prefix}-${id}.png` });
}
// The kit sheet: the look-dev scene's granite cliff (cliff band, step, scree, loose rocks) and the lineup.
if (process.env.KIT !== '0' && !clip) for (const cam of ['oro-cliff', 'oro']) {
  await page.goto(`http://localhost:${PORT}/lookdev.html?subject=oro-kit&cam=${cam}`);
  await page.waitForFunction(() => window.__lookdev);
  await page.evaluate(() => window.__lookdev.ready);
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${out}/${prefix}-kit-${cam}.png` });
}
if (errors.length) console.log('ERRORS', errors);
await ctx.close(); await browser.close(); server.kill();
if (clip) { const f = readdirSync(out).filter((n) => n.endsWith('.webm') && !n.startsWith('creek')).at(-1); if (f) renameSync(join(out, f), join(out, 'creek-flow.webm')); }
console.log('done');
