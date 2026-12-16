// #454 Stills of the woods from 5 fixed spots (trail fork, upper campsite approach, ridge walk, den approach, off-trail
// between the two ridges) at 3:30 PM, with the F6 profiler's live lines on screen (fps, draws, triangles, kit instances).
// Works on any build with the Oro-Medonte gym (before and after). Run: npx vite build --base=./ && node tools/capture-t454.mjs <outDir> <prefix>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const [out = 'captures', prefix = 'after', only = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4833);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(1800000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html?t=15:30&profile`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
await page.addStyleTag({ content: 'body > div:not(#game-root):not(:has(canvas)):not(#profiler-panel) { visibility: hidden !important; } #oro-gym { display: none !important; }' });
// [name, x, z, look x, look z, pitch]
const SPOTS = [
  ['fork', -22, 5, -5, -12, -0.05],                  // the trail fork (on the trail)
  ['upper-camp-approach', 55, -158, 80, -210, -0.04], // the trail climbing to the upper campsite
  ['ridge-walk', -40, 65, 40, 35, -0.08],             // along the middle ridge's top, behind its cliff
  ['den-approach', -80, -209, -96, -236, 0.02],       // the game path at the den gap
  ['off-trail', -50, -46, -82, -82, -0.04],           // in the woods between the two ridges, ~35 m off the trail
].filter((s) => !only || only.split(',').includes(s[0]));
const stats = {};
for (const [name, x, z, lx, lz, pitch] of SPOTS) {
  await page.evaluate(({ x, z, lx, lz, pitch }) => {
    const G = window.__game; G.gym361.holdClock(15 * 60 + 30); G.daylight?.snap?.();
    G.player.position.set(x, G.map.heightAt(x, z), z); G.player.velocity.set(0, 0, 0);
    G.player.yaw = Math.atan2(-(lx - x), -(lz - z)); G.player.pitch = pitch;
  }, { x, z, lx, lz, pitch });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${out}/${prefix}-${name}.png` });
  stats[name] = await page.evaluate(() => { const G = window.__game, k = G.kitCull?.stats ?? {}; return { calls: G.renderer.info.render.calls, tris: G.renderer.info.render.triangles, kitDrawn: k.drawn, kitInstances: k.instances, kitTris: k.tris, panel: document.querySelector('#prof-stats')?.textContent ?? '' }; });
  console.log('shot', name, JSON.stringify(stats[name]));
}
writeFileSync(`${out}/${prefix}-stats.json`, JSON.stringify(stats, null, 1));
await browser.close(); server.kill();
console.log('errors', errors.length, errors.slice(0, 3));
