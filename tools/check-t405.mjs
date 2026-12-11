// #405 check (gyms/oro-medonte.html): F1 hides / shows the panel; at the car H opens the drive-out screen and H again
// drives out; Ctrl+W held for 10 s crouch-walks forward and the page stays; fatigue 80 (the panel's knob) darkens the
// edges steadily with no blinking.   node tools/check-t405.mjs <outDir>
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t405';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4697);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const R = {};
const start = async () => {
  await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
  await page.waitForFunction(() => window.__game?.gym350);
  await page.waitForTimeout(1500);
  await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
};
await start();
R.keyboardLock = await page.evaluate(() => ({ request: __game.input.keyboardLock, fullscreen: !!document.fullscreenElement, api: !!navigator.keyboard?.lock }));
// F1
const shown = () => page.evaluate(() => document.querySelector('#oro-gym').style.display !== 'none');
const s0 = await shown(); await page.keyboard.press('F1'); const s1 = await shown(); await page.keyboard.press('F1'); const s2 = await shown();
R.f1 = { start: s0, afterF1: s1, afterF1again: s2 };
await page.keyboard.press('F1');
// H at the car (the gym lets you leave at once)
await page.evaluate(() => { __game.gymTeleport('car'); });
await page.waitForTimeout(800);
R.elapsed = await page.evaluate(() => +__game.hunt.elapsed.toFixed(1));
await page.keyboard.press('KeyH'); await page.waitForTimeout(600);
R.firstH = await page.evaluate(() => ({ stage: __game.hunt.stage, review: !!__game.hunt.review, inZone: __game.hunt.inZone }));
await page.screenshot({ path: `${out}/1-h-drive-out-screen.png` });
await page.keyboard.press('KeyH'); await page.waitForTimeout(1200);
R.secondH = await page.evaluate(() => ({ stage: __game.hunt.stage, outcome: __game.hunt.outcome }));
await page.screenshot({ path: `${out}/2-h-again-drove-out.png` });
// Ctrl+W crouch-walk, 10 s
await start();
await page.evaluate(() => { __game.gymTeleport('trailWoods'); document.querySelector('#oro-gym').style.display = 'none'; });
await page.waitForTimeout(500);
const p0 = await page.evaluate(() => ({ x: __game.player.position.x, z: __game.player.position.z }));
await page.keyboard.down('ControlLeft'); await page.keyboard.down('KeyW');
let crouchedAll = true; for (let i = 0; i < 10; i++) { await page.waitForTimeout(1000); crouchedAll = crouchedAll && await page.evaluate(() => __game.player.crouching); }
await page.screenshot({ path: `${out}/3-ctrl-w-crouch-walk.png` });
const p1 = await page.evaluate(() => ({ x: __game.player.position.x, z: __game.player.position.z }));
await page.keyboard.up('KeyW'); await page.keyboard.up('ControlLeft');
R.ctrlW = { seconds: 10, crouchedAll, metres: +Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1), pageOpen: !page.isClosed(), pages: ctx.pages().length };
// Fatigue 80 with the panel knob
await page.evaluate(() => {
  const sl = [...document.querySelectorAll('#oro-gym label')].find((l) => /Fatigue \(set\)/.test(l.textContent))?.querySelector('input');
  sl.value = '80'; sl.dispatchEvent(new Event('input', { bubbles: true }));
});
const ks = []; for (let i = 0; i < 24; i++) { await page.waitForTimeout(250); ks.push(await page.evaluate(() => +__game.exhaustion.vignette.toFixed(3))); }
await page.screenshot({ path: `${out}/4-fatigue-80-vignette.png` });
await page.evaluate(() => { const sl = [...document.querySelectorAll('#oro-gym label')].find((l) => /Fatigue \(set\)/.test(l.textContent))?.querySelector('input'); sl.value = '100'; sl.dispatchEvent(new Event('input', { bubbles: true })); });
await page.waitForTimeout(6000);
await page.screenshot({ path: `${out}/5-fatigue-100-vignette.png` });
R.vignette = { at80: ks, steady: ks.every((k, i) => !i || k >= ks[i - 1] - 0.002), at100: await page.evaluate(() => +__game.exhaustion.vignette.toFixed(2)), fatigue: await page.evaluate(() => Math.round(__game.survival.fatigue.value)) };
console.log(JSON.stringify(R, null, 1));
if (errors.length) console.log('ERRORS', errors);
await browser.close(); server.kill();
