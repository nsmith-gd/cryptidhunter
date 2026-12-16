// #453 A time-lapse strip (8 stills from the trail fork at evenly spaced trip times) and the frames of a 20-second clip at
// real speed from 6:30 PM (stepped through the clock at the game's own 1x rate, 4 frames a real second).
// Run: npx vite build --base=./ && node tools/capture-t453.mjs <outDir> <prefix> [strip|clip|strip,clip]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = 'captures', prefix = 'after', what = 'strip,clip'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4832);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
page.setDefaultTimeout(1800000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?t=17:30`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
await page.addStyleTag({ content: 'body > div:not(#game-root):not(:has(canvas)) { visibility: hidden !important; } #oro-gym { display: none !important; }' });
// the trail fork, facing the split boulder and snag (the gym's 'Trail fork' teleport)
const at = async (min, plusSec = 0) => page.evaluate(([min, plusSec]) => {
  const G = window.__game; G.gym361.holdClock(min); G.hunt.elapsed += plusSec; G.daylight?.snap?.();
  const x = -22, z = 5, lx = -5, lz = -12;
  G.player.position.set(x, G.map.heightAt(x, z), z); G.player.velocity.set(0, 0, 0);
  G.player.yaw = Math.atan2(-(lx - x), -(lz - z)); G.player.pitch = -0.12;
  G.flashlight.on = false; G.flashlight.setLit(false);
}, [min, plusSec]);
const fmt = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}${String(Math.round(m % 60)).padStart(2, '0')}`;
const C = await page.evaluate(() => ({ ...__game.hunt.clockCfg }));
if (what.includes('strip')) {
  for (let i = 0; i < 8; i++) {
    const m = C.startMin + (C.endMin - C.startMin) * i / 7;
    await at(m); await page.waitForTimeout(4000);
    await page.screenshot({ path: `${out}/${prefix}-strip-${i}-${fmt(m)}.png` });
    console.log('strip', i, fmt(m));
  }
}
if (what.includes('clip')) {
  mkdirSync(`${out}/${prefix}-clip`, { recursive: true });
  // real seconds from 6:30 PM on the trip's own pace (the gym's clock hold puts the trip at 6:30, then real seconds on)
  await at(18 * 60 + 30); await page.waitForTimeout(4000);
  for (let f = 0; f < 80; f++) {
    await at(18 * 60 + 30, f / 4); await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${prefix}-clip/f${String(f).padStart(3, '0')}.png` });
    if (f % 10 === 0) console.log('clip', f);
  }
}
await browser.close(); server.kill();
console.log('errors', errors.length, errors.slice(0, 3));
