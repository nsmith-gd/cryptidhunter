// #395 check (gyms/oro-medonte.html): at the stream with empty bottles and thirst at 30, hold Q: cupped hands, thirst
// rises; ~40-60 s later (sim stepped) the cramps toast and the 'Ill: untreated water' line; then the lake edge.
//   node tools/check-t395.mjs <outDir>
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t395';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4696);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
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
const R = {}, toast = () => page.evaluate(() => document.querySelector('#survival-toast')?.textContent);
const state = () => page.evaluate(() => { const hy = __game.survival.hydration; return { thirst: +hy.value.toFixed(1), drinkable: hy.drinkable, ill: hy.ill, illness: hy.illness && { incubate: +hy.illness.incubate.toFixed(1), left: +hy.illness.left.toFixed(0) }, reach: hy.waterHere() }; });
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
// the stream, bottles and canteen emptied, thirst 30 (the panel's buttons), illness certain for the check
await page.evaluate(() => {
  const g = __game, hy = g.survival.hydration; g.gymTeleport('stream'); g.player.velocity.set(0, 0, 0);
  hy.bottles.set(0); hy.canteen.litres = 0; hy.value = 30; hy.absorbing = [];
  // the panel's 'Illness chance' slider at 1, so the check always shows the cramps
  const sl = [...document.querySelectorAll('#oro-gym label')].find((l) => /Illness chance/.test(l.textContent))?.querySelector('input');
  if (sl) { sl.value = '1'; sl.dispatchEvent(new Event('input', { bubbles: true })); }
  window.__toasts = []; const t0 = g.survival.toast.bind(g.survival); g.survival.toast = (m) => { window.__toasts.push(m); return t0(m); };
});
await page.evaluate(() => { document.querySelector('#oro-gym').style.display = 'none'; });
await page.waitForTimeout(1200);
R.before = await state();
// hold Q
await page.keyboard.down('KeyQ');
await page.waitForFunction(() => __game.survival.hydration.log.some((l) => l.what === 'hands'));
await page.waitForTimeout(300);
R.holdToast = await toast();
await page.screenshot({ path: `${out}/1-hold-q-in-stream.png` });
await page.keyboard.up('KeyQ');
await page.waitForFunction(() => !__game.survival.hydration.cupping && !__game.survival.hydration.absorbing.length);
R.afterDrink = await state();
await page.screenshot({ path: `${out}/2-thirst-restored.png` });
// skip ahead through the incubation (sim stepped exactly) until the cramps start
R.cramps = await page.evaluate(() => {
  const g = __game, hy = g.survival.hydration;
  if (!hy.illness) return { note: 'no illness this time (the roll)' };
  g.gymTeleport('car'); g.player.velocity.set(0, 0, 0);   // walk off (here: back at the car), then wait
  g.sim.paused = true; let n = 0;
  for (; n < 60 * 90 && !hy.ill; n++) g.sim.step();
  for (let i = 0; i < 30; i++) g.sim.step();
  g.sim.paused = false;
  return { after: +((n + 30) / 60).toFixed(1), staminaCap: +g.player.staminaCap.toFixed(2) };
});
await page.waitForTimeout(400);
R.crampsToast = await toast(); R.ill = await state(); R.toasts = await page.evaluate(() => window.__toasts);
R.statusLine = await page.evaluate(() => document.querySelector('#survival .sick')?.textContent);
await page.screenshot({ path: `${out}/3-cramps-ill-status.png` });
// the gym panel readout
await page.keyboard.press('Escape'); await page.waitForTimeout(400);
await page.evaluate(() => { document.querySelector('#oro-gym').style.display = ''; document.querySelector('#oro-gym h3:nth-of-type(1)')?.scrollIntoView(); });
await page.waitForTimeout(300);
R.panelIll = await page.evaluate(() => [...document.querySelectorAll('#og-ro span')].map((s) => `${s.textContent}: ${s.nextElementSibling?.textContent}`).filter((t) => /^(Ill|Thirst)/.test(t)));
R.sliders = await page.evaluate(() => [...document.querySelectorAll('#oro-gym label span:first-child')].map((s) => s.textContent).filter((t) => /Thirst|Illness/.test(t)));
await page.screenshot({ path: `${out}/4-gym-panel.png` });
// the lake edge: dry feet, facing the water
R.lakeEdge = await page.evaluate(() => {
  const g = __game, hy = g.survival.hydration; g.gymTeleport('shore'); g.sim.paused = true; g.sim.step();
  const P = g.player, fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
  // walk the spot forward until the water is within reach but the feet are still dry
  let i = 0; for (; i < 120 && !(hy.waterHere() && g.map.surfaceAt(P.position.x, P.position.z) === 'dry'); i++) { P.position.x += fx * 0.25; P.position.z += fz * 0.25; g.survival.thermo.update(0); }
  const r = { walked: +(i * 0.25).toFixed(2), feet: g.map.surfaceAt(P.position.x, P.position.z), reach: hy.waterHere(), canDrink: !!hy.hold() };
  g.sim.paused = false; return r;
});
console.log(JSON.stringify(R, null, 1));
if (errors.length) console.log('ERRORS', errors);
await browser.close(); server.kill();
