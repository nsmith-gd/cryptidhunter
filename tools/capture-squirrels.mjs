// #435 Close-up stills of a squirrel pinned on a maple, a white pine and a birch by the car: before (the old guessed
// cylinder, &oldclimb) and after (the real bark), face on and in profile (orbit 75 / -75 degrees round the trunk).
// Run: npx vite build --base=./ && node tools/capture-squirrels.mjs <outDir> [sp,sp] [orbit,orbit]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = 'captures', spl = 'maple,whitePine,birch', orl = '0,75,-75'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4830);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => { errors.push(e.message); console.log('pageerror', e.message); });
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?t=15:30&look=squirrel`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
await page.addStyleTag({ content: 'body > div:not(#game-root):not(:has(canvas)) { visibility: hidden !important; } #oro-gym { display: none !important; }' });
for (const sp of spl.split(',')) for (const old of [true, false]) for (const orbit of orl.split(',').map(Number)) {
  const info = await page.evaluate(([sp, old, orbit]) => { const ok = window.__game.gym435.go(sp, { old, orbit, d: orbit ? 0.75 : 1.0 }); const g = window.__game.gym435; return ok && { key: g.trunk.key, h: g.h }; }, [sp, old, orbit]);
  if (!info) { console.log('no tree', sp); continue; }
  await page.waitForTimeout(3000);
  const name = `${old ? 'before' : 'after'}-${sp}-${orbit === 0 ? 'face' : orbit > 0 ? 'right' : 'left'}.png`;
  await page.screenshot({ path: `${out}/${name}` });
  console.log('shot', name, JSON.stringify(info));
}
await browser.close(); server.kill();
console.log('errors', errors.length, errors.slice(0, 3));
