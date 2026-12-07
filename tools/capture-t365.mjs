// #365 Water look stills (and a creek clip). Run: npx vite build --base=./ && node tools/capture-t365.mjs <outDir> [prefix] [--clip]
//   Stills from the gym's teleports: shore, overlook, stream (and the delta, after). --clip records the flowing creek (webm).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';
import { resolve, join } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t365', prefix = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : 'after', clip = process.argv.includes('--clip');
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4665);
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
const shots = (process.env.SPOTS ?? 'shore,overlook,stream').split(',');
for (const id of clip ? ['stream'] : shots) {
  await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?look=${id}`);
  await page.waitForFunction(() => window.__game?.gym340 && document.querySelector('#og-ro b'));
  await page.waitForTimeout(1500);
  await page.click('#overlay');
  await page.waitForFunction(() => __game.input.locked);
  await page.evaluate((id) => { const g = __game; if (!new URLSearchParams(location.search).get('look') || !g.gymLook) { g.gymTeleport(id === 'overlook' && g.gym340.SPOTS.overlook ? 'overlook' : id); } document.querySelector('#oro-gym').style.display = 'none'; }, id);
  await page.waitForTimeout(clip ? 9000 : 2500);
  if (!clip) await page.screenshot({ path: `${out}/${prefix}-${id}.png` });
}
if (errors.length) console.log('ERRORS', errors);
await ctx.close(); await browser.close(); server.kill();
if (clip) { const f = readdirSync(out).filter((n) => n.endsWith('.webm') && !n.startsWith('creek')).at(-1); if (f) renameSync(join(out, f), join(out, 'creek-flow.webm')); }
console.log('done');
