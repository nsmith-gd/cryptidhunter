// #286 The reveal: torch off it holds ~6 s with the camera hint; beam on it, eyes flare, it flinches ~0.6 s,
// then bolts to its den with "Your light drove it off..." and the guaranteed windows are still owed.
// Run: npx vite build && node tools/check-t286.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t286';
mkdirSync(out, { recursive: true });
const PORT = 4586;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(180000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 500)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const HELPERS = () => {
  const g = __l01, CELL = 4;
  const w = (c) => ({ x: (c.x - 32 + 0.5) * CELL, z: (c.y - 24 + 0.5) * CELL });
  const torch = (on) => { if (g.flashlight.on !== on) g.flashlight.toggle(); };
  window.__torch = torch;
  window.__face = (x, z, y = 1.0) => { const p = g.player, e = g.camera.position; p.yaw = Math.atan2(-(x - p.position.x), -(z - p.position.z)); p.pitch = Math.atan2(y - e.y, Math.hypot(x - e.x, z - e.z)); };
  window.__ev = (t) => g.trace.filter((e) => e.type === `creature-${t}`);
  window.__step = (s, fn) => { for (let t = 0; t < s; t += 1 / 60) { fn?.(); g.sim.step(); } };
  // Walk to the pump room (junction, west, south) until the reveal fires.
  window.__toReveal = () => {
    const route = [{ x: 32, y: 10 }, { x: 14, y: 10 }, { x: 14, y: 24 }]; let i = 0, t = 0;
    torch(true);
    while (t < 90 && i < route.length && g.creature.state !== 'reveal') {
      const c = w(route[i]), p = g.player;
      if (Math.hypot(c.x - p.position.x, c.z - p.position.z) < 0.8) { i++; continue; }
      g.input.keys.add('KeyW'); p.yaw = Math.atan2(-(c.x - p.position.x), -(c.z - p.position.z)); p.pitch = 0; g.sim.step(); t += 1 / 60;
    }
    g.input.keys.delete('KeyW');
    return g.creature.state;
  };
  // Hold still, watching: how long until the reveal ends (s).
  window.__revealLasts = (aim) => { let t = 0; const m = g.creature.mesh; while (t < 20 && g.creature.state === 'reveal') { if (aim) __face(m.position.x, m.position.z, 0.9); g.sim.step(); t += 1 / 60; } return +t.toFixed(2); };
  // Step to a cell (walking), e.g. the middle of the pump room where you can see down every way out.
  window.__walkTo = (cell) => { const c = w(cell), p = g.player; let t = 0; while (t < 20 && Math.hypot(c.x - p.position.x, c.z - p.position.z) > 0.5) { g.input.keys.add('KeyW'); p.yaw = Math.atan2(-(c.x - p.position.x), -(c.z - p.position.z)); g.sim.step(); t += 1 / 60; } g.input.keys.delete('KeyW'); };
  window.__dist = () => { const m = g.creature.mesh.position, p = g.player.position; return +Math.hypot(m.x - p.x, m.z - p.z).toFixed(1); };
  // Torch off, wait (watching around) until it's out again.
  // Torch off, wait until it's out and settled where it watches you from (its vantage).
  window.__waitOut = (s) => { torch(false); let t = 0; while (t < s && !(g.creature.mesh.visible && g.creature.state === 'linger')) { const m = g.creature.mesh; if (m.visible) __face(m.position.x, m.position.z, 0.9); g.sim.step(); t += 1 / 60; } return { t: +t.toFixed(1), state: g.creature.state, d: __dist(), vantage: g.creature.ai.vantage?.key }; };
};

async function start(seed) {
  await page.goto(`http://localhost:${PORT}/tunnel.html`);
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&seed=${seed}`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 60000 });
  await page.evaluate(HELPERS);
  while (await page.evaluate(() => __l01.overlayStage === 'setup')) await page.click('#l01-overlay');
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
  await page.waitForFunction(() => __l01.input.locked, null, { timeout: 10000 });
}
const SEED = Number(process.env.SEED ?? 211);
const toastText = () => page.evaluate(() => [...document.querySelectorAll('div')].find((d) => /drove it off|gone into the dark/.test(d.textContent) && d.style.opacity === '1' && d.children.length === 0)?.textContent ?? null);

// 1. Torch off: the full hold, with the camera hint.
await start(SEED);
check('walk into the pump room: the reveal fires', (await page.evaluate(() => __toReveal())) === 'reveal', {});
await page.evaluate(() => { const m = __l01.creature.mesh; __face(m.position.x, m.position.z, 0.9); __torch(false); __step(0.2); __l01.sim.frame?.(0); });
await page.waitForTimeout(200);
const hint = await page.evaluate(() => { const e = document.getElementById('l01-photo-hint'); return { text: e?.textContent, opacity: e?.style.opacity }; });
await page.screenshot({ path: `${out}/t286-01-torch-off-holds-camera-hint.png` });
check('torch off: "Raise the camera: right mouse" shows', hint.text === 'Raise the camera: right mouse' && hint.opacity === '1', hint);
const lasts = await page.evaluate(() => { __revealLasts(false); return +(__ev('reveal-gone').at(-1).t - __ev('reveal').at(-1).t).toFixed(2); });
check('torch off: it holds the full ~6 s against the wheel', lasts >= 5.3 && lasts <= 6.6, { seconds: lasts });
await page.evaluate(() => { __step(0.1); __l01.sim.frame?.(0); });
check('torch off: the usual "gone into the dark" message, not "drove it off"', /gone into the dark/.test(await toastText() ?? ''), { toast: await toastText() });

// 2. Retry, sweep the beam onto it: eyes flare, flinch ~0.6 s, bolt, "drove it off".
await start(SEED);
await page.evaluate(() => __toReveal());
await page.evaluate(() => { const m = __l01.creature.mesh; __torch(false); __face(m.position.x + 2.5, m.position.z, 0.9); __step(0.5); });
const sweep = await page.evaluate(() => {
  const g = __l01, m = g.creature.mesh, eye = (m.userData.features?.find((f) => /eyes/.test(f.name))?.parts ?? m.userData.head.children)[0], eye0 = eye.scale.x; let t = 0, eyeMax = 0;
  __torch(true);
  // sweep the beam across onto it, then hold it there
  for (let k = 0; k < 30 && g.creature.state === 'reveal'; k++) { __face(m.position.x + 2.5 * (1 - k / 30), m.position.z, 0.9); g.sim.step(); t += 1 / 60; }
  while (t < 10 && g.creature.state === 'reveal') {
    __face(m.position.x, m.position.z, 0.9); g.sim.step(); t += 1 / 60;
    if (m.userData.revealFlinch) { m.userData.animate(0, 0, 'reveal'); eyeMax = Math.max(eyeMax, eye.scale.x / eye0); }
  }
  const fl = __ev('flinch').find((e) => e.during === 'reveal'), gone = __ev('reveal-gone').at(-1);
  return { flinch: !!fl, flinchToGone: fl && gone ? +(gone.t - fl.t).toFixed(2) : null, eyeMax: +eyeMax.toFixed(2), drivenOff: gone?.drivenOff, state: g.creature.state, windows: g.creature.ai.windows };
});
check('beam on it: it flinches, eyes flare, and it goes after about 0.6 s', sweep.flinch && sweep.eyeMax > 1.5 && sweep.flinchToGone != null && sweep.flinchToGone >= 0.5 && sweep.flinchToGone <= 0.8 && sweep.drivenOff === true, sweep);
await page.evaluate(() => { __step(0.15); __l01.sim.frame?.(0); });
await page.waitForTimeout(150);
await page.screenshot({ path: `${out}/t286-02-beam-drove-it-off.png` });
const msg = await toastText();
check('the message: "Your light drove it off..."', msg === 'Your light drove it off. It hates the beam: next time keep it low and let it come to you.', { msg });
check('the bolt uses up no guaranteed window (still owed)', sweep.windows === 0 && await page.evaluate(() => (__l01.creature.ai.windows ?? 0) < 2), { windows: sweep.windows });
const back = await page.evaluate(() => { __walkTo({ x: 14, y: 24 }); const r = __waitOut(45); return r; });
check('it comes back out later (the guaranteed windows still come)', back.state === 'linger' && back.t < 45, back);
check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
