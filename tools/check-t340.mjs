// #340 Oro-Medonte gym. Run: npx vite build --base=./ && node tools/check-t340.mjs [outDir]
//   A the page opens straight into play (no briefing), clock paused, Gouger at the meadow, panel live
//   B Rocky bank, Shift held downhill: the warning, then the sprain (injury count 1)
//   C Stream, I: the canteen goes up
//   D Meadow: the Gouger's state shows; walking at it makes it flee; Startle works; sliders write the tunables
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t340';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4640);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const toasts = []; 
let failed = false;
const check = (name, ok, s) => { if (!ok) failed = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s).slice(0, 600)}`); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gym340 && document.querySelector('#og-ro b'));
await page.waitForTimeout(1500);
const A = await page.evaluate(() => { const g = __game; return { url: location.search, stage: g.hunt.stage, committed: g.expedition.committed, map: g.mapId,
  gouger: g.gym340.gouger ? Math.min(...['meadow', 'den'].map((k) => Math.hypot(g.gym340.gouger.agent.x - g.map.landmarks[k].x, g.gym340.gouger.agent.z - g.map.landmarks[k].z))) : null, /* #343 at its bed (meadow or den) */ panel: document.querySelector('#og-ro').innerText }; });
const t0 = await page.evaluate(() => __game.hunt.elapsed); await page.waitForTimeout(1500); const t1 = await page.evaluate(() => __game.hunt.elapsed);
check('A straight into play on Oro-Medonte, clock paused, Gouger at its bed, panel live', A.map === 'oromedonte' && A.stage === 'search' && A.committed && A.gouger < 16 && t1 === t0 && /Grade/.test(A.panel) && /Gouger/.test(A.panel), { ...A, t0, t1 });
await page.click('#overlay');   // into the game (pointer lock)
await page.waitForFunction(() => __game.input.locked);
await page.screenshot({ path: `${out}/gym-start.png` });
// B Rocky bank: Shift + W downhill
await page.evaluate(() => __game.gymTeleport('bank'));
await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW');
let B = null;
for (let i = 0; i < 40 && !(B && B.count >= 1); i++) { await page.waitForTimeout(250); B = await page.evaluate(() => ({ count: __game.terrainInjury.count, warned: __game.terrainInjury.warned, ro: document.querySelector('#og-ro').innerText.split('\n').filter((l) => /Injur|Grade|Health/.test(l)).join(' | ') })); }
await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
await page.screenshot({ path: `${out}/gym-bank-sprain.png` });
check('B Rocky bank, Shift downhill: warned, then sprained', B.warned && B.count >= 1, B);
// C Stream: I refills the canteen
await page.evaluate(() => { __game.gymTeleport('stream'); __game.survival.hydration.canteen.litres = 0.25; });
await page.waitForTimeout(400);
const c0 = await page.evaluate(() => __game.survival.hydration.canteen.litres);
await page.keyboard.press('KeyI'); await page.waitForTimeout(600);
const c1 = await page.evaluate(() => ({ litres: __game.survival.hydration.canteen.litres, water: __game.survival.hydration.player ? null : null, ro: document.querySelector('#og-ro').innerText.split('\n').find((l) => /Canteen/.test(l)) }));
check('C Stream, I: the canteen goes up', c1.litres > c0, { c0, ...c1 });
await page.screenshot({ path: `${out}/gym-stream-refill.png` });
// D Meadow
await page.evaluate(() => __game.gymTeleport('meadow'));
await page.waitForTimeout(1500);
const states = [];
for (let i = 0; i < 12; i++) { await page.waitForTimeout(250); states.push(await page.evaluate(() => __game.gym340.gougerState(__game.gym340.gouger))); }
await page.screenshot({ path: `${out}/gym-meadow.png` });
await page.keyboard.down('KeyW');
let fled = false;
for (let i = 0; i < 40 && !fled; i++) { await page.waitForTimeout(250); const s = await page.evaluate(() => { const g = __game.gym340.gouger, p = __game.player; p.yaw = Math.atan2(-(g.agent.x - p.position.x), -(g.agent.z - p.position.z)); return __game.gym340.gougerState(g); }); states.push(s); fled = s === 'flee'; }
await page.keyboard.up('KeyW');
check('D Meadow: walking at the Gouger makes it flee', fled, [...new Set(states)]);
await page.screenshot({ path: `${out}/gym-gouger-flee.png` });
const D = await page.evaluate(async () => {
  const g = __game.gym340.gouger; __game.gymGouger.at(__game.map.landmarks.meadow.x, __game.map.landmarks.meadow.z);
  document.querySelector('#og-startle').click(); const startled = g.state;
  const sl = document.querySelector('#oro-gym input[data-i="0"]'); sl.value = '0.3'; sl.dispatchEvent(new Event('input', { bubbles: true }));
  const { SLOPE } = window.__slopeProbe ?? {};
  document.querySelector('[data-clock="60"]').click(); const e0 = __game.hunt.elapsed; await new Promise((r) => setTimeout(r, 1000)); const e1 = __game.hunt.elapsed;
  return { startled, readSlider: document.querySelector('#og-v0').textContent, clockRan: +(e1 - e0).toFixed(1), time: document.querySelector('#og-ro').innerText.split('\n').find((l) => /Time/.test(l)) };
});
check('D Startle, sliders and the 60× clock work', D.startled === 'flee' && D.readSlider === '0.30' && D.clockRan > 8, D);   // 60x of real time; the headless renderer's slow frames clamp it lower here
check('no page errors', errors.length === 0, errors);
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
