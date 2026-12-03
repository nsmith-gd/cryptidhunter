// A forgiving first encounter and first photo (#188). Run: npm run check:t188 [outDir]
// G01 gym fixture (fixed seed). New attempt, walk into the pump room:
//  1. the reveal holds about 6 s if you just stand there, and the "Raise the camera: right mouse" hint shows;
//  2. a second attempt: torch straight on it during the reveal: it flinches, then bolts (#286: was 'holds 2 s more');
//  3. it comes back within about 30 s, within 25 m of you;
//  4. before any photo, torch held on it and walking at it: it backs off facing you, never "startled";
//  5. raise the camera (right mouse) with the torch ON, fumbling the aim a little, and shoot: a creature
//     photo, logged as 'first-photo' with its grade;
//  6. after that, today's rules: torch held on it, it bolts (startled) after the usual ~1 s flinch.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t188';
mkdirSync(out, { recursive: true });
const PORT = 4488;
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

// 1. The reveal, just standing there.
await start(SEED);
check('walk into the pump room: the reveal fires', (await page.evaluate(() => __toReveal())) === 'reveal', {});
await page.evaluate(() => { const m = __l01.creature.mesh; __face(m.position.x, m.position.z, 0.9); __torch(false); __step(0.2); __l01.sim.frame?.(0); });
await page.waitForTimeout(200);
const hint = await page.evaluate(() => { const e = document.getElementById('l01-photo-hint'); return { text: e?.textContent, opacity: e?.style.opacity }; });
await page.screenshot({ path: `${out}/01-reveal-with-camera-hint.png` });
check('the reveal shows "Raise the camera: right mouse"', hint.text === 'Raise the camera: right mouse' && hint.opacity === '1', hint);
const lasts = await page.evaluate(() => 0.2 + __revealLasts(false));
check('standing still, the reveal holds about 6 s (was 2.6)', lasts >= 5.3 && lasts <= 6.6, { seconds: lasts });

// 2. Torch on it at the reveal: flinch, then it bolts within about a second (#286).
await start(SEED);
await page.evaluate(() => __toReveal());
const torchReveal = await page.evaluate(() => { __torch(true); const t0 = __l01.creature.ai.revealLeft; const held = __revealLasts(true); return { held, flinch: __ev('flinch').some((e) => e.during === 'reveal'), revealLeftAtContact: +t0.toFixed(2) }; });
check('torch straight on it at the reveal: it flinches, then bolts (#286)', torchReveal.flinch && torchReveal.held <= 1.2, torchReveal);

// 3. It comes back soon and near.
const back = await page.evaluate(() => { __walkTo({ x: 14, y: 24 }); const t0 = __l01.trace.filter((e) => e.type === 'creature-reveal-gone').at(-1)?.t ?? 0; const r = __waitOut(40); return { ...r, sinceGone: +(__l01.simTime - t0).toFixed(1), showing: __ev('emerging').at(-1)?.vantage }; });
check('it comes back within about 30 s and settles within 25 m of you to be photographed', back.d <= 25.5 && back.t <= 30, back);

// 4. Before any photo: torch on it and walking at it: backs off, never startled.
const careless = await page.evaluate(() => {
  const g = __l01, m = g.creature.mesh; __torch(true); let t = 0; const d0 = __dist();
  while (t < 6 && m.visible) { __face(m.position.x, m.position.z, 0.9); if (__dist() > 9) g.input.keys.add('KeyW'); else g.input.keys.delete('KeyW'); g.sim.step(); t += 1 / 60; }
  g.input.keys.delete('KeyW');
  return { d0, d: __dist(), state: g.creature.state, backedOff: __ev('backed-off').length, startled: __ev('startled').length, visible: m.visible };
});
check('no photo yet: torch held on it and walking at it, it backs off facing you and is never "startled"', careless.startled === 0 && (careless.backedOff >= 1 || careless.visible), careless);

// 5. Raise the camera (right mouse), torch on, a little fumbling, shoot.
const out5 = await page.evaluate(() => (__l01.creature.state === 'linger' || __l01.creature.state === 'flinch' || __l01.creature.state === 'backoff') && __l01.creature.mesh.visible ? { already: __l01.creature.state, d: __dist() } : __waitOut(40));
await page.mouse.move(480, 270);
await page.evaluate(() => { __torch(true); const m = __l01.creature.mesh; __face(m.position.x + 0.3, m.position.z, 1.0); });
await page.mouse.down({ button: 'right' });
await page.evaluate(() => { const m = __l01.creature.mesh; let k = 0; __step(0.5, () => { k++; __face(m.position.x + Math.sin(k * 0.3) * 0.25, m.position.z, 0.9); }); __face(m.position.x, m.position.z, 0.9); __step(0.1); });
await page.mouse.down({ button: 'left' }); await page.mouse.up({ button: 'left' });
await page.evaluate(() => { __step(0.1); __l01.sim.frame?.(0); });
await page.waitForTimeout(250);
await page.screenshot({ path: `${out}/02-first-photo-torch-on.png` });
await page.mouse.up({ button: 'right' });
const first = await page.evaluate(() => ({ shot: (({ result, reason, distance, visible, samples }) => ({ result, reason, distance, visible, samples }))(__l01.photo.log.at(-1) ?? {}), cam: [__l01.player.position.x, __l01.player.position.z].map((v) => +v.toFixed(1)), mon: [__l01.creature.mesh.position.x, __l01.creature.mesh.position.z].map((v) => +v.toFixed(1)), beam: __l01.creature.ai.perception?.beamLevel, observed: __l01.creature.ai.perception?.observed, log: __l01.trace.filter((e) => e.type === 'first-photo'), photos: __l01.photo.records.filter((x) => x.kind === 'creature').length, torch: __l01.flashlight.on, flag: __l01.creature.firstPhoto }));
check('with the torch on and some fumbling, a creature photo is taken and logged as first-photo with its grade', first.photos >= 1 && first.log.length === 1 && first.log[0].grade != null && first.flag, { ...first, waited: out5 });

// 6. After the photo: today's rules.
const after = await page.evaluate(() => {
  const g = __l01; let r = __waitOut(40); const m = g.creature.mesh; const s0 = __ev('startled').length; let t = 0;
  __torch(true);
  while (t < 6 && __ev('startled').length === s0 && m.visible) { __face(m.position.x, m.position.z, 0.9); g.sim.step(); t += 1 / 60; }
  return { waited: r, boltedAfter: +t.toFixed(2), startled: __ev('startled').length - s0, why: __ev('startled').at(-1)?.why };
});
check('after the first photo, the old rules: torch held on it, it bolts after the short flinch', after.startled === 1 && after.boltedAfter < 2.5, after);
check('it never touches you', await page.evaluate(() => __l01.health === 100), {});
check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
