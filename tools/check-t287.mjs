// #287 The viewfinder live line in game: raise the camera on the creature, torch off and on, read the line;
// shoot when it says "Good frame" and see "This photo clears the level" and the goal line done.
// Run: npx vite build && node tools/check-t287.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t287';
mkdirSync(out, { recursive: true });
const PORT = 4587;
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
const liveText = () => page.evaluate(() => document.querySelector('#viewfinder .vf-live')?.textContent ?? '');
const frame = () => page.evaluate(() => { __step(0.05); __l01.sim.frame?.(0); });

await start(SEED);
await page.evaluate(() => __toReveal());
await page.evaluate(() => { __torch(false); __revealLasts(false); __walkTo({ x: 14, y: 24 }); });
const out1 = await page.evaluate(() => __waitOut(45));
check('after the reveal it comes out and settles where you can photograph it', out1.state === 'linger', out1);
await page.mouse.move(480, 270);
await page.mouse.down({ button: 'right' });
// Raise with the torch off, aim at it, hold still.
await page.evaluate(() => { __torch(false); const m = __l01.creature.mesh; __step(0.6, () => __face(m.position.x, m.position.z, 0.9)); });
await frame(); await page.waitForTimeout(100);
const off = { text: await liveText(), live: await page.evaluate(() => __l01.photo.live) };
await page.screenshot({ path: `${out}/t287-01-live-torch-off.png` });
check('camera up, creature in frame: one live line shows under the viewfinder', off.text.length > 0, off);
// Torch on.
await page.evaluate(() => { __torch(true); const m = __l01.creature.mesh; __step(0.4, () => __face(m.position.x, m.position.z, 0.9)); });
await frame(); await page.waitForTimeout(100);
const on = { text: await liveText(), live: await page.evaluate(() => __l01.photo.live) };
await page.screenshot({ path: `${out}/t287-02-live-torch-on.png` });
check('torch on: the line reads the new light', on.text.length > 0 && on.live && on.live.light >= off.live?.light, { off: off.live, on: on.live });
// Turn fast: blur.
const blur = await page.evaluate(() => { const m = __l01.creature.mesh; let k = 0; __step(0.3, () => { k++; __face(m.position.x + Math.sin(k * 0.9) * 1.2, m.position.z, 0.9); }); return __l01.photo.live; });
check('swinging the camera: "Hold still: it will blur" (or a worse problem first)', !blur || blur.key !== 'good', blur);
// Settle on it and close in until the line says good, then shoot.
const settle = await page.evaluate(() => {
  const g = __l01, m = g.creature.mesh; let t = 0, seen = new Set();
  while (t < 12 && m.visible) {
    __face(m.position.x, m.position.z, 0.9);
    const l = g.photo.live; if (l) seen.add(l.text);
    if (l?.key === 'good' && l.screenSize >= 0.14 && t > 0.4) break;
    if ((l?.key === 'small' || (l?.key === 'good' && l.screenSize < 0.14)) && __dist() > 8) g.input.keys.add('KeyW'); else g.input.keys.delete('KeyW');
    g.sim.step(); t += 1 / 60;
  }
  g.input.keys.delete('KeyW');
  return { t: +t.toFixed(1), live: g.photo.live, seen: [...seen], d: __dist() };
});
await frame(); await page.waitForTimeout(80);
await page.screenshot({ path: `${out}/t287-03-live-good-frame.png` });
check('held steady and close with light on it: "Good frame: shoot"', settle.live?.text === 'Good frame: shoot', settle);
await page.mouse.down({ button: 'left' }); await page.mouse.up({ button: 'left' });
await page.evaluate(() => { __step(0.15); __l01.sim.frame?.(0); });
await page.waitForTimeout(150);
await page.mouse.up({ button: 'right' });
await page.evaluate(() => { __step(0.3); __l01.sim.frame?.(0); });
await page.waitForTimeout(150);
await page.screenshot({ path: `${out}/t287-04-clears-the-level.png` });
const shot = await page.evaluate(() => {
  const rec = __l01.photo.records.filter((x) => x.kind === 'creature').at(-1);
  return { problems: rec?.quality.problems, Q: rec?.quality.Q, diagnostic: rec?.quality.diagnostic, cleared: __l01.trace.filter((e) => e.type === 'level-photo'),
    toast: document.getElementById('l01-toast')?.textContent, goal: document.getElementById('l01-goal')?.textContent };
});
check('the graded photo agrees with the live line: no problems', Array.isArray(shot.problems) && shot.problems.length === 0, shot);
check('"That\'s the shot... This photo clears the level: now find the way out."', /^That's the shot\. Grade: \w+, its head and eyes are clear\. This photo clears the level: now find the way out\.$/.test(shot.toast ?? '') && shot.cleared.length === 1, shot);
check('the goal line is done', /✓/.test(shot.goal ?? ''), { goal: shot.goal });
check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
