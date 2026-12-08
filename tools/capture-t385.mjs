// #385 Bass Creek stills (and a clip of the mouth). Run: npx vite build --base=./ && node tools/capture-t385.mjs <outDir> [prefix] [--clip]
//   Stills from the gym's teleports: Stream (in the water), Stream bank (riffle), Creek delta, Lake shore; --clip records the mouth.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';
import { resolve, join } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t385', prefix = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : 'after', clip = process.argv.includes('--clip');
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4685);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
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
const NAMES = { stream: 'stream', streamBank: 'stream-bank', delta: 'delta', shore: 'shore', mouthView: 'mouth', mouth: 'mouth' };
const shots = clip ? ['mouth'] : (process.env.SPOTS ?? 'stream,streamBank,delta,shore,mouthView').split(',');
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gym340 && document.querySelector('#og-ro b'));
await page.waitForTimeout(1500);
await page.click('#overlay');
await page.waitForFunction(() => __game.input.locked);
for (const id of shots) {
  const info = await page.evaluate((id) => {
    const g = __game, S = g.gym340.SPOTS;
    g.gym361?.holdClock(15 * 60 + 30);
    if (!S[id] && id === 'mouth') {   // the mouth clip: on the delta's bank, looking along the outflow into the lake
      const ci = g.creekInfo?.() ?? null; S.mouth = S.mouthView ?? S.delta;
    }
    g.gymTeleport(id === 'mouth' ? (S.mouthView ? 'mouthView' : 'delta') : id);
    document.querySelector('#oro-gym').style.display = 'none';
    const p = g.player.position; return [p.x.toFixed(1), p.y.toFixed(2), p.z.toFixed(1)];
  }, id);
  console.log(id, info.join(' '));
  await page.waitForTimeout(clip ? 12000 : 2500);
  if (!clip) await page.screenshot({ path: `${out}/${prefix}-${NAMES[id] ?? id}.png` });
}
if (errors.length) console.log('ERRORS', errors);
await ctx.close(); await browser.close();
try { process.kill(-server.pid); } catch {}
if (clip) { const f = readdirSync(out).filter((n) => n.endsWith('.webm') && !n.startsWith('mouth')).at(-1); if (f) renameSync(join(out, f), join(out, 'mouth-clip.webm')); }
console.log('done');
