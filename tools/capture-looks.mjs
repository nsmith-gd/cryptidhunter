// Stills of the Oro-Medonte gym's look spots, in the game's own frame (HUD hidden), for before/after sheets.
// Run: npx vite build --base=./ && node tools/capture-looks.mjs <outDir> <prefix> <spot,spot,...> [extra query, e.g. "&t=16:30"]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = 'captures', prefix = 'after', list = 'trail', extra = '&t=15:30'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4830);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?${extra.replace(/^&/, '')}`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
await page.addStyleTag({ content: 'body > div:not(#game-root):not(:has(canvas)) { visibility: hidden !important; } #oro-gym { display: none !important; }' });
for (const spot of list.split(',')) {
  const ok = await page.evaluate((s) => window.__game.gym361.goLook(s), spot);
  if (!ok) { console.log('no spot', spot); continue; }
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${out}/${prefix}-${spot}.png` });
  console.log('shot', spot, JSON.stringify(await page.evaluate(() => { const g = window.__game?.gym425; return g ? { cells: g.cells, bare: g.bare, filled: g.filled } : null; })));
}
await browser.close(); server.kill();
console.log('errors', errors.length, errors.slice(0, 3));
