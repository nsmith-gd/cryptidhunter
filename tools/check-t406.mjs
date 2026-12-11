// #406 check (gyms/oro-medonte.html): Stream bank. Crouched on the bank facing the creek the prompt shows; step into the
// water: a tap of Q drinks a bottle; look down: the E prompt; E: the canteen reads untreated; crouch + hold Q: hands.
//   node tools/check-t406.mjs <outDir>
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t406';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4706);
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
const hud = () => page.evaluate(() => {
  const hy = __game.survival.hydration, p = document.querySelector('#drink-prompt');
  return { bottles: hy.bottles.get(), canteen: `${hy.canteen.litres} L ${hy.canteenState}`, hands: hy.log.filter((l) => l.what === 'hands').length,
    drinks: hy.log.filter((l) => l.what === 'drink').map((l) => l.src).join(','), prompt: p && p.style.display !== 'none' ? p.innerText : null,
    meter: document.querySelector('#survival .wn')?.textContent, crouch: __game.player.crouching };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gym350);
await page.waitForTimeout(1500);
await page.click('#overlay'); await page.waitForFunction(() => __game.input.locked); await page.waitForTimeout(800);
await page.evaluate(() => { document.querySelector('#oro-gym').style.display = 'none'; __game.survival.hydration.value = 60;
  window.__toasts = []; const s = __game.survival, t0 = s.toast.bind(s); s.toast = (m) => { window.__toasts.push(m); return t0(m); }; });
R.start = await hud();
// 1. Stream bank, standing: no prompt; crouched, facing the creek, look down at it
R.bank = await page.evaluate(() => {
  const g = __game; g.gymTeleport('streamBank'); g.player.velocity.set(0, 0, 0);
  const P = g.player, fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
  // turn to the nearest water and step to ~1 m from its edge
  let best = null;
  for (let a = 0; a < 64; a++) for (let d = 0.5; d < 6; d += 0.25) {
    const x = P.position.x + Math.cos(a / 64 * 6.283) * d, z = P.position.z + Math.sin(a / 64 * 6.283) * d, w = g.map.waterAt(x, z);
    if (w && w.depth > 0.04) { if (!best || d < best.d) best = { d, x, z }; break; }
  }
  void fx; void fz;
  if (!best) return 'no water near';
  const dx = best.x - P.position.x, dz = best.z - P.position.z, L = Math.hypot(dx, dz);
  const back = Math.max(0, L - 0.9);
  P.position.x += dx / L * back; P.position.z += dz / L * back; P.position.y = g.map.heightAt(P.position.x, P.position.z);
  P.yaw = Math.atan2(-dx, -dz); P.pitch = -0.5;
  return { edge: +L.toFixed(2), moved: +back.toFixed(2) };
});
await page.waitForTimeout(500);
R.bankStanding = await hud();
await page.keyboard.down('ControlLeft'); await page.waitForTimeout(900);
R.bankCrouched = await hud();
await page.screenshot({ path: `${out}/1-bank-crouched-prompt.png` });
await page.keyboard.up('ControlLeft'); await page.waitForTimeout(700);
// 2. In the water: tap Q drinks a bottle
await page.evaluate(() => {
  const g = __game, P = g.player, fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
  for (let i = 0; i < 40 && !(g.map.waterAt(P.position.x, P.position.z)?.depth > 0.1); i++) { P.position.x += fx * 0.2; P.position.z += fz * 0.2; }
  P.position.y = g.map.heightAt(P.position.x, P.position.z); P.velocity.set(0, 0, 0); P.pitch = 0;
});
await page.waitForTimeout(800);
R.inWaterLevel = await hud();
await page.keyboard.press('KeyQ'); await page.waitForTimeout(400);
R.tapQ = { toast: await toast(), ...(await hud()) };
await page.screenshot({ path: `${out}/2-tap-q-in-water-bottle.png` });
// 3. look down: the E prompt; press E
await page.evaluate(() => { __game.player.pitch = -1.0; });
await page.waitForTimeout(500);
R.lookDown = await hud();
await page.screenshot({ path: `${out}/3-look-down-fill-prompt.png` });
await page.keyboard.press('KeyE'); await page.waitForTimeout(120);
R.pressE = { toast: await toast(), ...(await hud()) };
await page.screenshot({ path: `${out}/4-e-canteen-untreated.png` });
// 4. crouch + hold Q: cupped hands
await page.keyboard.down('ControlLeft'); await page.waitForTimeout(600);
const b0 = (await hud()).bottles;
await page.keyboard.down('KeyQ'); await page.waitForFunction(() => __game.survival.hydration.log.some((l) => l.what === 'hands')); await page.waitForTimeout(100);
R.holdQ = { toast: await toast(), ...(await hud()) };
await page.screenshot({ path: `${out}/5-crouch-hold-q-hands.png` });
await page.keyboard.up('KeyQ'); await page.waitForTimeout(400);
R.afterRelease = await hud();
R.bottleKeptOnHold = R.afterRelease.bottles === b0;
// 5. crouched tap (no hold): still a bottle, not the stream
await page.keyboard.press('KeyQ'); await page.waitForTimeout(400);
R.crouchTap = { toast: await toast(), ...(await hud()) };
await page.keyboard.up('ControlLeft');
// 6. out of water
await page.evaluate(() => { const hy = __game.survival.hydration; hy.bottles.set(0); hy.canteen.litres = 0; });
await page.keyboard.press('KeyQ'); await page.waitForTimeout(300);
R.empty = { toast: await toast() };
await page.screenshot({ path: `${out}/6-out-of-water.png` });
R.toasts = await page.evaluate(() => window.__toasts.filter((t) => !/^NOW/.test(t)));
console.log(JSON.stringify(R, null, 1));
if (errors.length) console.log('ERRORS', errors);
await browser.close(); server.kill();
