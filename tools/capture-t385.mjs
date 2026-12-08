// #385 Bass Creek stills (and a clip of the mouth). Based on capture-t365.mjs (same Playwright flow).
// Run: npx vite build --base=./ && node tools/capture-t385.mjs <outDir> [prefix] [--clip]
//   Stills from the gym teleports Stream, Stream bank (riffle), Creek delta and Lake shore, clock held at 3:30 PM (the
//   #361 look-spot clock). --clip records ~9 s at the mouth (also a still: 'mouth') as <outDir>/mouth-<prefix>.webm. SPOTS=delta,... to choose.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';
import { resolve, join } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || 'docs/art/oro-medonte/creek', prefix = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : 'after', clip = process.argv.includes('--clip');
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4685);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort', ...(process.env.DIST ? ['--outDir', process.env.DIST] : [])], { stdio: 'ignore' });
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
// the mouth itself (where Bass Creek crosses the shoreline), seen from the bank a few metres up and to the side
const cx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ data: new Uint8ClampedArray(4 * 64 * 64) })), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => cx }) };
await import('../src/maps/oroMedonte.js');
const M = (await import('../src/maps/oroWater.js')).creekMouth();
const MOUTH = { name: 'Mouth', x: M.x - M.dx * 10 - M.dz * 4, z: M.z - M.dz * 10 + M.dx * 4, look: [M.x + M.dx * 6, M.z + M.dz * 6], pitch: -0.32, exact: true };
const shots = clip ? ['mouth'] : (process.env.SPOTS ?? 'stream,streamBank,delta,mouth,shore').split(',');
for (const id of shots) {
  await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?look=shore`);   // look spot: clock held at 3:30 PM, panel hidden
  await page.waitForFunction(() => window.__game?.gym340 && document.querySelector('#og-ro b'));
  await page.waitForTimeout(1500);
  await page.click('#overlay');
  await page.waitForFunction(() => __game.input.locked);
  await page.waitForTimeout(300);
  await page.evaluate(([id, MOUTH]) => { const g = __game; if (id === 'mouth') { g.gym350.SPOTS.mouth = MOUTH; g.loadout?.hands?.stowAll?.('capture'); } g.gymTeleport(id); g.player.velocity.set(0, 0, 0); document.querySelector('#oro-gym').style.display = 'none'; }, [id, MOUTH]);
  await page.waitForTimeout(clip ? 9000 : 2500);
  if (!clip) await page.screenshot({ path: `${out}/${prefix}-${id}.png` });
}
if (errors.length) console.log('ERRORS', errors);
await ctx.close(); await browser.close(); server.kill();
if (clip) { const f = readdirSync(out).filter((n) => n.endsWith('.webm') && !n.startsWith('mouth')).at(-1); if (f) renameSync(join(out, f), join(out, `mouth-${prefix}.webm`)); }
console.log('done');
