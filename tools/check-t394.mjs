// #394 check: the Oro-Medonte gym starts at the car; Ctrl crouches, Q drinks, Z eats, X straps a sprain; the Settings
// key list; and a timed full sprint from the car up the trail (sim stepped exactly, so it compares builds fairly).
//   node tools/check-t394.mjs <outDir> [label]      DIST=<build dir> to check another build (default dist/)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t394', label = process.argv[3] || 'after';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4694);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort', ...(process.env.DIST ? ['--outDir', process.env.DIST] : [])], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const R = {};
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
R.spawn = await page.evaluate(() => { const p = __game.player.position, c = __game.gym350.SPOTS.car; return { fromCar: +Math.hypot(p.x - c.x, p.z - c.z).toFixed(2) }; });
await page.evaluate(() => { document.querySelector('#oro-gym').style.display = 'none'; });
await page.screenshot({ path: `${out}/${label}-1-spawn-at-car.png` });
// Sprint: stepped sim from the car up the trail, from a full bar until it runs out
R.sprint = await page.evaluate(() => {
  const g = __game, P = g.player; g.sim.paused = true; g.gymTeleport('car');
  P.stamina = 1; P.exhausted = false; g.survival.fatigue.value = 0; P.fatiguePenalty = 0;
  for (let i = 0; i < 10; i++) g.sim.step();
  g.input.keys.add('KeyW'); g.input.keys.add('ShiftLeft');
  const p0 = P.position.clone(); let n = 0;
  for (; n < 60 * 40 && !P.exhausted; n++) g.sim.step();
  g.input.keys.delete('KeyW'); g.input.keys.delete('ShiftLeft');
  const r = { seconds: +(n / 60).toFixed(1), metres: +Math.hypot(P.position.x - p0.x, P.position.z - p0.z).toFixed(0) };
  g.sim.paused = false; g.gymTeleport('car'); P.stamina = 1; P.exhausted = false;
  return r;
});
// Ctrl: crouch
await page.keyboard.down('ControlLeft'); await page.waitForTimeout(600);
R.ctrlCrouches = await page.evaluate(() => __game.player.crouching);
await page.screenshot({ path: `${out}/${label}-2-ctrl-crouch.png` });
await page.keyboard.up('ControlLeft'); await page.waitForTimeout(600);
R.standsAgain = await page.evaluate(() => !__game.player.crouching);
// Q: drink
const water = () => page.evaluate(() => +__game.survival.hydration.drinkable.toFixed(3));
const w0 = await water(); await page.keyboard.press('KeyQ'); await page.waitForTimeout(300);
R.qDrinks = { before: w0, after: await water(), toast: await page.evaluate(() => document.querySelector('#survival-toast')?.textContent) };
await page.screenshot({ path: `${out}/${label}-3-q-drink.png` });
// Z: eat
await page.evaluate(() => { __game.survival.nutrition.energy = 40; });
await page.keyboard.press('KeyZ'); await page.waitForTimeout(300);
R.zEats = await page.evaluate(() => ({ energy: Math.round(__game.survival.nutrition.energy), toast: document.querySelector('#survival-toast')?.textContent }));
// X: strap a sprain
await page.evaluate(() => __game.survival.health.injure({ cause: 'a turned ankle (test)', damage: 1, wound: 'sprain' }));
await page.waitForTimeout(300);
await page.keyboard.press('KeyX'); await page.waitForTimeout(400);
R.xStraps = await page.evaluate(() => ({ strapping: !!__game.survival.health.bandaging?.sprain, toast: document.querySelector('#survival-toast')?.textContent }));
await page.screenshot({ path: `${out}/${label}-4-x-strap-sprain.png` });
// B: use item no longer on Q (Q pressed above didn't use the hand item); the old keys do nothing
R.oldKeys = await page.evaluate(() => { const w = __game.survival.hydration.drinkable; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' })); return __game.survival.hydration.drinkable === w; });
// Settings key list
await page.keyboard.press('Escape'); await page.waitForTimeout(500);
await page.evaluate(() => { document.querySelector('#overlay')?.classList.remove('hidden'); document.querySelector('[data-act="open"]')?.click(); });
await page.evaluate(() => [...document.querySelectorAll('#settings-panel button')].find((b) => /Ctrl/.test(b.textContent))?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/${label}-5-settings-keys.png` });
R.settingsKeys = await page.evaluate(() => document.querySelector('#settings-panel')?.innerText.match(/(Crouch|Drink|Eat|First aid|Use item)[^\n]*\n?[^\n]*/g)?.map((s) => s.replace(/\s+/g, ' ')));
console.log(JSON.stringify(R, null, 1));
if (errors.length) console.log('ERRORS', errors);
await browser.close(); server.kill();
