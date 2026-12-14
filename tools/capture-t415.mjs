// #415 Dusk look: a still of each Oro-Medonte look spot at several held times of day.
// Run: npx vite build --base=./ && node tools/capture-t415.mjs <outDir> <tag> [times]
//   times: comma list of HH:MM (default 15:30,19:00,19:40). SPOTS=trail,shore to choose spots; FLASH=1 turns the
//   flashlight on. DIST=<folder> serves another build (e.g. a copy of the build before the change). Files: <outDir>/<tag>-<spot>-<HHMM>.jpg. Works on builds without &t (it holds the clock itself).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = '.ballast/media/t415', tag = 'after', timesArg = '15:30,19:00,19:40'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4715);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort', ...(process.env.DIST ? ['--outDir', process.env.DIST] : [])], { stdio: 'ignore', detached: true });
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
const SPOTS = (process.env.SPOTS ?? 'trailhead,trail,ridgegap,meadow,overlook,shore,glade,sedge,ridgeopening,stream,den').split(',');
const TIMES = timesArg.split(',');
try {
  await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?look=trail`);
  await page.waitForFunction(() => window.__game?.gym361 && document.querySelector('#og-ro b'));
  await page.waitForTimeout(1500);
  await page.click('#overlay');
  await page.waitForFunction(() => __game.input.locked);
  for (const time of TIMES) for (const spot of SPOTS) {
    const [h, m] = time.split(':').map(Number);
    const ok = await page.evaluate(([spot, min, flash]) => {
      const g = __game; if (!g.gym361.goLook(spot)) return false;
      g.gym361.holdClock(min);
      const el = document.getElementById('oro-gym'); if (el) el.style.display = 'none';
      if (flash) { g.flashlight.on = true; g.flashlight.setLit?.(true); }
      return true;
    }, [spot, h * 60 + m, !!process.env.FLASH]);
    if (!ok) { console.log('no spot', spot); continue; }
    await page.waitForTimeout(2500);
    await page.evaluate(([spot, min]) => { __game.gym361.goLook(spot); __game.gym361.holdClock(min); }, [spot, h * 60 + m]);
    await page.waitForTimeout(700);
    const f = `${out}/${tag}-${spot}-${time.replace(':', '')}.jpg`;
    await page.screenshot({ path: f, type: 'jpeg', quality: 88 });
    console.log('saved', f);
  }
} finally {
  console.log(errors.length ? `ERRORS ${JSON.stringify(errors.slice(0, 5))}` : 'no page errors');
  await browser.close();
  try { process.kill(-server.pid); } catch {}
}
