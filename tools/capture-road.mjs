// #436 Stills of the trailhead and the road behind the car: look spots by name, and `roadback` (standing behind the
// car looking south down where the road runs out, for the before shot when ?look=road did not exist yet).
// Run: npx vite build --base=./ && node tools/capture-road.mjs <outDir> <prefix> <spot,spot>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = 'captures', prefix = 'after', list = 'trailhead,road'] = process.argv.slice(2);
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
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?t=15:30`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
await page.addStyleTag({ content: 'body > div:not(#game-root):not(:has(canvas)) { visibility: hidden !important; } #oro-gym { display: none !important; }' });
for (const spot of list.split(',')) {
  if (spot === 'papermap') {   // the printed field map, straight off its canvas
    const url = await page.evaluate(() => __game.fieldMap.base.toDataURL('image/png'));
    const { writeFileSync } = await import('node:fs');
    writeFileSync(`${out}/${prefix}-papermap.png`, Buffer.from(url.split(',')[1], 'base64'));
    console.log('shot', spot); continue;
  }
  const ok = await page.evaluate((s) => {
    const G = window.__game;
    if (G.gym361.LOOK_SPOTS[s]) return G.gym361.goLook(s);
    if (s === 'roadback') {   // behind the car, eye on the way south it came in
      const e = G.map.exit; G.gym361.holdClock(G.gym361.LOOK_TIME.day);
      G.player.position.set(e.x + 0.6, G.map.heightAt(e.x + 0.6, e.z + 8.2), e.z + 8.2); G.player.velocity.set(0, 0, 0);
      G.player.yaw = Math.PI - 0.12; G.player.pitch = -0.06; return true;
    }
    return false;
  }, spot);
  if (!ok) { console.log('no spot', spot); continue; }
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${out}/${prefix}-${spot}.png` });
  console.log('shot', spot);
}
await browser.close(); server.kill();
console.log('errors', errors.length, errors.slice(0, 3));
