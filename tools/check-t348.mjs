// #348 Jump (Space) and falls, in the BUILT gym (gyms/oro-medonte.html):
//   A the JUMP & FALLS section: sliders, 'Last fall' readout, drop-test buttons; the greybox is solid
//   B walk off the 2, 4 and 8 m ledges: 2 m nothing, 4 m stumble (or sprain at the 4 m line), 8 m bad fall + health
//   C rock hop: sprint, jump the 1 m step, then the 2 m gap to the second rock
//   D no stamina: Space does nothing and the bar flashes; C mid-jump cancels
//   E the controls hint says 'Space jump'
// Run: npx vite build --base=./ && node tools/check-t348.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t348';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4648);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => { errors.push(e.message); console.log('PAGEERROR', e.message); });
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 300)); });
const lines = []; let failed = false;
const check = (name, ok, s) => { if (!ok) failed = true; lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(lines.at(-1).slice(0, 1200)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gym348);
await page.waitForTimeout(1500);
await page.mouse.click(150, 450);
await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 15000 }).catch(() => {});
await page.evaluate(() => { document.getElementById('oro-gym').style.opacity = '0.35'; });

const A = await page.evaluate(() => {
  const labels = [...document.querySelectorAll('#oro-gym label')].map((l) => l.textContent);
  return { sliders: ['Jump height', 'Jump distance, walking', 'Jump stamina cost', 'stumble above', 'sprain above', 'bad fall above'].every((n) => labels.some((t) => t.includes(n))),
    drops: [...document.querySelectorAll('[data-drop]')].map((b) => b.dataset.drop), hop: !!document.getElementById('og-hop'), fall: document.getElementById('og-fall').textContent };
});
check('A JUMP & FALLS section', A.sliders && A.drops.join() === '2,4,8' && A.hop && /Last fall/.test(A.fall), A);

// Drive the real sim: hold keys in the game's input, step frames.
const drive = (fn) => page.evaluate(fn);
await drive(() => { window.__sim = (n, each) => { const g = __game; for (let i = 0; i < n; i++) { g.sim.step(); each?.(i); } }; window.__step = (n, each) => { const g = __game; for (let i = 0; i < n; i++) { g.sim.step(); each?.(i); } g.sim.frame(0); };   /* simulate only, draw once (software GL can't draw every step) */ });
const B = {};
console.log('stepping');
for (const h of process.env.ONLY_HOP ? [] : [2, 4, 8]) {
  await page.click(`[data-drop="${h}"]`);
  if (h === 8) { await drive(() => { __step(1); }); await page.screenshot({ path: `${out}/01-ledge-8m.png` }); }
  B[h] = await drive((h) => {
    const g = __game, P = g.player, hb = g.survival.health.value;
    P.limpFor = 0; P.stumbleFor = 0; g.terrainInjury.cooldown = 0; P.stamina = 1;
    g.input.consumeMouse(); P.yaw = 0;
    g.input.keys.add('KeyW'); let landed = null;
    __step(240, () => { if (!landed && P.lastLanding && performance.now() - P.lastLanding.t < 5000 && !P.airborne && P.position.y < g.map.heightAt(P.position.x, P.position.z) + 0.1) { landed = true; g.input.keys.delete('KeyW'); } });
    g.input.keys.delete('KeyW');
    return { fall: P.lastLanding?.fall, result: g.terrainInjury.last?.result, health: +(hb - g.survival.health.value).toFixed(1), limp: Math.round(P.limpFor), readout: document.getElementById('og-fall').textContent };
  }, h);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/0${[2, 4, 8].indexOf(h) + 2}-after-${h}m.png` });
}
if (!process.env.ONLY_HOP) {
check('B 2 m: nothing', Math.abs(B[2].fall - 2) < 0.3 && B[2].result === 'none' && B[2].health === 0, B[2]);
check('B 4 m: stumble, no health cost', B[4].fall > 2.5 && B[4].fall < 4.05 && B[4].result === 'stumble' && B[4].health === 0, B[4]);
check('B 8 m: bad fall, health cost, limp', Math.abs(B[8].fall - 8) < 0.3 && B[8].result === 'bad fall' && B[8].health >= 18 && B[8].limp > 0, B[8]);
}

// C Rock hop: sprint at the 1 m step, jump; then sprint across the first rock and jump the 2 m gap.
await page.click('#og-hop');
const C = await drive(() => {
  const g = __game, P = g.player, K = g.input.keys, [r1, r2] = g.gym348.HOP;
  P.limpFor = 0; P.stumbleFor = 0; P.stamina = 1; P.exhausted = false;
  g.input.consumeMouse(); P.yaw = 0;   // the button click's mouse travel would turn the view (pointer lock is mocked)
  K.add('KeyW'); K.add('ShiftLeft');
  const tapJump = () => { K.add('Space'); __sim(1); K.delete('Space'); };
  let n = 0; while (P.position.z > r1.z + r1.d / 2 + 2.3 && n++ < 300) __sim(1);
  tapJump(); n = 0; while ((P.airborne || !P.grounded) && n++ < 120) __sim(1);
  const onStep = +(P.position.y - r1.top).toFixed(2);
  n = 0; while (P.position.z > r1.z - r1.d / 2 + 0.5 && n++ < 200) __sim(1);
  const take2 = { z: +P.position.z.toFixed(2), y: +(P.position.y - r1.top).toFixed(2), sprint: P.sprinting, stamina: +P.stamina.toFixed(2), vz: +P.velocity.z.toFixed(2), grounded: P.grounded, limp: P.limpFor, stumble: P.stumbleFor };
  tapJump(); take2.vzAfter = +P.velocity.z.toFixed(2); take2.x = +(P.position.x - r1.x).toFixed(2); take2.vy = +P.velocity.y.toFixed(2); n = 0; let peak = -9; while ((P.airborne || !P.grounded) && n++ < 120) { __sim(1); peak = Math.max(peak, P.position.y - r1.top); } take2.peak = +peak.toFixed(2);
  K.delete('KeyW'); K.delete('ShiftLeft'); __sim(2);
  __sim(0); __game.sim.frame(0);
  return { take2, onStep, onRock2: +(P.position.y - r2.top).toFixed(2), z: +P.position.z.toFixed(1), r2: [r2.z - r2.d / 2, r2.z + r2.d / 2] };
});
await page.screenshot({ path: `${out}/05-rock-hop.png` });
check('C clears the 1 m step and the 2 m gap', Math.abs(C.onStep) < 0.05 && Math.abs(C.onRock2) < 0.05, C);

// D too tired: no jump, bar flashes; C cancels.
const D = await drive(() => {
  const g = __game, P = g.player, K = g.input.keys;
  P.stamina = 0.03; K.add('Space'); __sim(1); K.delete('Space'); __sim(1);
  const denied = P.jumpDenied > 0 && !P.airborne;
  __game.sim.frame(0);
  const note = document.body.innerText.includes('too tired to jump');
  return { denied, note };
});
await page.screenshot({ path: `${out}/06-too-tired.png` });
const D2 = await drive(() => {
  const g = __game, P = g.player, K = g.input.keys; __sim(40);
  P.stamina = 1; P.exhausted = false; const y0 = P.position.y; K.add('Space'); __sim(1); K.delete('Space'); __sim(3); K.add('KeyC');
  let peak = 0; __sim(40, () => { peak = Math.max(peak, P.position.y - y0); }); K.delete('KeyC'); __sim(20);
  __game.sim.frame(0);
  return { peak: +peak.toFixed(2) };
});
check('D no stamina: no jump, bar flashes; C cancels a jump', D.denied && D.note && D2.peak < 0.6, { ...D, ...D2 });

// E hint
const hint = await (await fetch(`http://localhost:${PORT}/index.html`)).text();
check("E controls hint: 'Space jump'", /Space jump/.test(hint), {});
check('no page errors', errors.length === 0, errors.slice(0, 5));
writeFileSync(`${out}/check.txt`, lines.join('\n') + '\n');
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
