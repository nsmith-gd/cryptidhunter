// #354 Sprains you can see, and climbing down a ledge, in the BUILT gym (gyms/oro-medonte.html):
//   A on top of the overlook scramble rock, facing out: the high-drop warning and 'Hold C to climb down' show
//   B jump off: a sprain, the red flash, the view jolts, the injury icon, a limp (slower, no sprint, the view sways)
//   C first aid (B): the ankle is strapped, the limp and the icon clear
//   D on top again, hold C at the edge: lowered down the face to the foot, no fall, no injury
// Run: npx vite build --base=./ && node tools/check-t354.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t354';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4654);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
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
await page.waitForFunction(() => window.__game?.ledge && window.__game?.gymTeleport);
await page.waitForTimeout(1500);
await page.mouse.click(150, 450);
await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 15000 }).catch(() => {});
await page.evaluate(() => {
  document.getElementById('oro-gym').style.opacity = '0.35';
  window.__sim = (n, each) => { for (let i = 0; i < n; i++) { __game.sim.step(); if (each?.(i)) break; } };
  window.__draw = () => __game.sim.frame(0);   // simulate only, draw once (software GL can't draw every step)
  window.__top = () => { const g = __game; g.gymTeleport('overlookTop'); g.input.consumeMouse(); g.player.pitch = -0.2; __sim(20); };
});
const shot = async (name) => { await page.evaluate(() => __draw()); await page.screenshot({ path: `${out}/${name}.png` }); };

// A the warning and the prompt at the edge
const A = await page.evaluate(() => {
  const g = __game, P = g.player; __top();
  // walk up to the edge: forward until the ledge probe sees it
  g.input.keys.add('KeyW'); __sim(120, () => !!g.ledge.probeResult); g.input.keys.delete('KeyW'); __sim(10);
  const el = document.getElementById('ledge-prompt');
  return { y: +P.position.y.toFixed(2), probe: g.ledge.probeResult && { drop: +g.ledge.probeResult.drop.toFixed(2), climb: g.ledge.probeResult.climb, warn: g.ledge.probeResult.warn }, prompt: el.style.display !== 'none' ? el.textContent : '' };
});
await shot('01-edge-warning-and-prompt');
check('A at the edge: high-drop warning + Hold C to climb down', A.probe?.warn && A.probe?.climb && /High drop/.test(A.prompt) && /Hold C to climb down/.test(A.prompt), A);

// B jump off
const B = await page.evaluate(() => {
  const g = __game, P = g.player, K = g.input.keys, h = g.survival.health, hb = h.value, flashes = g.survival.flashes ?? 0;
  P.stamina = 1; P.exhausted = false;
  K.add('KeyW'); __sim(2); K.add('Space'); __sim(1); K.delete('Space');
  let landed = false; __sim(200, () => { if (P.airborne) return false; landed = true; return true; });
  K.delete('KeyW'); __sim(2); __draw();
  // hold the flash at its brightest for the capture (it fades in real time; the capture would miss it)
  document.getElementById('hurt-flash').getAnimations().forEach((a) => { a.pause(); a.currentTime = 120; });
  return { landed, fall: P.lastLanding?.fall, result: g.terrainInjury.last?.result, lost: +(hb - h.value).toFixed(1), flashes: (g.survival.flashes ?? 0) - flashes,
    jolt: +P.joltT.toFixed(2), sprained: P.sprained, limping: P.limping, icon: getComputedStyle(document.querySelector('#survival .injury')).display !== 'none',
    iconText: document.querySelector('#survival .injury').textContent, flashOpacity: +getComputedStyle(document.getElementById('hurt-flash')).opacity };
});
await page.screenshot({ path: `${out}/02-jump-off-flash.png` });
await page.evaluate(() => document.getElementById('hurt-flash').getAnimations().forEach((a) => a.finish()));
check('B jump off: sprain, flash, jolt, icon, limp', B.landed && B.result === 'sprain' && B.lost > 0 && B.flashes >= 1 && B.jolt > 0 && B.sprained && B.limping && B.icon, B);
const B2 = await page.evaluate(() => {
  const g = __game, P = g.player, K = g.input.keys;
  P.stamina = 1; P.exhausted = false; P.stumbleFor = 0;
  K.add('KeyW'); K.add('ShiftLeft'); let sprint = false, rolls = new Set(), v = 0;
  __sim(90, (i) => { sprint ||= P.sprinting; if (i > 30) { v = Math.max(v, Math.hypot(P.velocity.x, P.velocity.z)); rolls.add(Math.sign(Math.round(g.camera.rotation.z * 100))); } });
  K.delete('ShiftLeft');
  return { sprint, topSpeed: +v.toFixed(2), sway: rolls.has(1) && rolls.has(-1) };
});
await shot('03-limping');
check('B limp: no sprint, slow, the view sways', !B2.sprint && B2.topSpeed < 3.2 && B2.sway, B2);

// C first aid clears it
const C = await page.evaluate(() => {
  const g = __game, P = g.player, h = g.survival.health, aid = h.firstAid;
  g.input.keys.delete('KeyW');
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB' }));
  const toast = document.getElementById('survival-toast').textContent;
  __sim(150); __draw();
  return { aid: [aid, h.firstAid], toast, sprains: h.sprains.length, sprained: P.sprained, limping: P.limping, icon: getComputedStyle(document.querySelector('#survival .injury')).display !== 'none' };
});
await shot('04-strapped');
check('C first aid: strapped, no limp, no icon', C.aid[1] === C.aid[0] - 1 && /Strapping/.test(C.toast) && !C.sprains && !C.sprained && !C.limping && !C.icon, C);

// D climb down
const D = await page.evaluate(() => {
  const g = __game, P = g.player, h = g.survival.health, hb = h.value, n0 = g.ledge.count, inj0 = g.terrainInjury.count; __top();
  g.input.keys.add('KeyW'); __sim(120, () => !!g.ledge.probeResult); g.input.keys.delete('KeyW'); __sim(5);
  const prompt = document.getElementById('ledge-prompt').textContent, y0 = P.position.y;
  g.input.keys.add('KeyC'); __sim(40, () => g.ledge.active?.t > 0.4);
  return { prompt, y0: +y0.toFixed(2), started: g.ledge.count - n0, midY: +P.position.y.toFixed(2), hb, inj0 };
});
await shot('05-climbing-down');
const D2 = await page.evaluate(({ hb, inj0, y0 }) => {
  const g = __game, P = g.player, h = g.survival.health;
  __sim(120, () => !g.ledge.active); g.input.keys.delete('KeyC'); __sim(30);
  const ground = g.map.heightAt(P.position.x, P.position.z);
  return { done: !g.ledge.active, y: +P.position.y.toFixed(2), down: +(y0 - P.position.y).toFixed(2), onGround: Math.abs(P.position.y - ground) < 0.15, lost: +(hb - h.value).toFixed(1),
    injuries: g.terrainInjury.count - inj0, sprained: P.sprained, limping: P.limping, landing: g.terrainInjury.last };
}, D);
await page.evaluate(() => { __game.player.yaw += Math.PI; __game.player.pitch = 0.05; __game.player.updateCamera(0); });
await shot('06-at-the-foot-looking-back');
check('D climb down: lowered to the foot, no injury', D.started === 1 && D2.done && D2.down > 2 && D2.onGround && D2.lost === 0 && D2.injuries === 0 && !D2.limping, { ...D, ...D2 });

writeFileSync(`${out}/check.txt`, lines.join('\n') + '\n');
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
