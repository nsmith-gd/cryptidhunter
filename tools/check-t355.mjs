// #355 Two hands and the trail-cam hitch, in the BUILT gym (gyms/oro-medonte.html):
//   A press 1 and 2: the camera (right) and the flashlight (left) go away and come back, each on its own; the hotbar shows both hands
//   B the wheel puts gear in the free hand; with both hands full it says so
//   C climb the scramble wall's 2 m rock: the climb starts with both hands empty, and they stay empty after
//   D deploy a trail cam: no new shaders compiled on that frame, and the frame takes about as long as the ones before
// Run: npx vite build --base=./ && node tools/check-t355.mjs [outDir]   (OLD=1: measure D only, for a before/after)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t355';
const OLD = !!process.env.OLD;
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4655);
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
await page.waitForFunction(() => window.__game?.gymTeleport && window.__game?.loadout);
await page.waitForTimeout(1500);
await page.mouse.click(150, 450);
await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 15000 }).catch(() => {});
await page.evaluate(() => {
  document.getElementById('oro-gym').style.opacity = '0.35';
  window.__sim = (n, each) => { for (let i = 0; i < n; i++) { __game.sim.step(); if (each?.(i)) break; } };
  window.__draw = () => __game.sim.frame(0);
  window.__key = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code })); dispatchEvent(new KeyboardEvent('keyup', { code })); };
  window.__hands = () => { const g = __game, h = g.loadout.hands; g.viewmodel.update(0); return h ? { right: h.right, left: h.left, photoHeld: g.photo.held, torchHeld: g.flashlight.held, torchLit: g.flashlight.lit,
    hud: [...document.querySelectorAll('#loadout .slot.hand')].map((e) => e.textContent.trim()), vmTorch: g.viewmodel.right.visible, vmCamera: g.viewmodel.left.visible } : null; };
  const g = __game; g.gymTeleport('car'); g.input.consumeMouse(); g.player.pitch = -0.1;
  if (g.flashlight && !g.flashlight.on) g.flashlight.toggle();
});
const shot = async (name) => { await page.evaluate(() => { __sim(2); __draw(); }); await page.screenshot({ path: `${out}/${name}.png` }); };

if (!OLD) {
  // A keys 1 and 2
  const A0 = await page.evaluate(() => __hands());
  await shot('01-both-hands-out');
  const A1 = await page.evaluate(() => { __key('Digit1'); __sim(30); return __hands(); });
  await shot('02-camera-put-away');
  const A2 = await page.evaluate(() => { __key('Digit2'); __sim(30); return __hands(); });
  await shot('03-both-put-away');
  const A3 = await page.evaluate(() => { __key('Digit1'); __key('Digit2'); __sim(30); return __hands(); });
  check('A start: camera right, flashlight left, both drawn', A0.right === 'camera' && A0.left === 'flashlight' && A0.vmTorch && A0.vmCamera && A0.hud.length === 2, A0);
  check('A 1 puts the camera away, the flashlight stays', A1.right === null && A1.left === 'flashlight' && !A1.photoHeld && A1.torchHeld && !A1.vmCamera && A1.vmTorch, A1);
  check('A 2 puts the flashlight away (and its light goes out)', A2.right === null && A2.left === null && !A2.torchHeld && !A2.torchLit && !A2.vmTorch, A2);
  check('A 1 and 2 again: both back, light back on', A3.right === 'camera' && A3.left === 'flashlight' && A3.torchLit && A3.vmTorch && A3.vmCamera, A3);

  // B wheel
  const B = await page.evaluate(() => {
    const g = __game, wheel = (d) => dispatchEvent(new WheelEvent('wheel', { deltaY: d }));
    const msgs = []; const flash = g.loadout.flash.bind(g.loadout); g.loadout.flash = (t) => { msgs.push(t); flash(t); };
    wheel(100); const full = { ...__hands(), msg: msgs.at(-1) };
    __key('Digit2'); wheel(100); const one = __hands(); wheel(100); const two = __hands();
    g.loadout.flash = flash;
    return { full, one, two };
  });
  await shot('04-gear-in-the-left-hand');
  check('B hands full: the wheel says so', B.full.right === 'camera' && B.full.left === 'flashlight' && /Hands full/.test(B.full.msg), B.full);
  check('B flashlight away: the wheel puts gear in the left hand', B.one.right === 'camera' && B.one.left && !['camera', 'flashlight'].includes(B.one.left) && B.two.left !== B.one.left, B);

  // C climb: both hands out first, then climb the wall's 2 m rock
  const C = await page.evaluate(() => {
    const g = __game, h = g.loadout.hands, P = g.player, H = g.map.heightAt;
    if (!h.has('camera')) __key('Digit1'); if (!h.has('flashlight')) __key('Digit2');
    const before = __hands(), y0 = P.position.y;
    const b = g.map.climbables.find((c) => c.userData?.name === 'scramble:wall-2m');
    const x = (b.min.x + b.max.x) / 2, z = b.max.z + 1;
    P.position.set(x, H(x, z), z); P.velocity.set(0, 0, 0); P.yaw = 0; P.pitch = 0; P.stamina = 1; P.exhausted = false;
    g.input.consumeMouse(); g.input.keys.add('KeyW'); __sim(30);
    const probe = !!g.scramble.probe?.climb;
    dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    let atStart = null; __sim(5, () => { if (g.scramble.active) { atStart = __hands(); return true; } });
    __sim(200, () => !g.scramble.active); g.input.keys.delete('KeyW'); __sim(30);
    return { before, probe, started: !!atStart, atStart, after: __hands(), onTop: Math.abs(P.position.y - b.max.y) < 0.2, y: +(P.position.y - y0).toFixed(2), top: +b.max.y.toFixed(2), slips: g.scramble.slips, count: g.scramble.count };
  });
  await shot('05-after-the-climb-hands-empty');
  check('C a climb starts with both hands empty, and they stay empty', C.before.right === 'camera' && C.before.left === 'flashlight' && C.started && C.atStart.right === null && C.atStart.left === null && C.after.right === null && C.after.left === null && C.count === 1 && C.slips === 0 && C.y > 1.5, C);
  await page.evaluate(() => { __key('Digit1'); __key('Digit2'); });
}

// D trail cam deploy: shaders compiled and frame time around the deploy. Each frame is drawn (sim.frame) and timed.
const D = await page.evaluate((OLD) => {
  const g = __game, r = g.renderer, P = g.player;
  g.gymTeleport('car'); g.input.consumeMouse(); P.yaw = 0; P.pitch = -0.15;
  if (!OLD) { if (g.loadout.hands.has('flashlight')) __key('Digit2'); }
  const time = (n) => { const ts = []; for (let i = 0; i < n; i++) { const t0 = performance.now(); __sim(1); __draw(); r.getContext().finish?.(); ts.push(performance.now() - t0); } return ts; };
  time(6);   // settle
  const base = time(6), progs0 = r.info.programs.length, carried = g.trailCams.carried;
  if (OLD) g.trailCams.place(); else __key('KeyT');
  const after = time(4), progs1 = r.info.programs.length;
  const med = [...base].sort((a, b) => a - b)[3];
  return { placed: carried - g.trailCams.carried, newShaders: progs1 - progs0, baseMs: base.map((t) => Math.round(t)), deployMs: after.map((t) => Math.round(t)), median: Math.round(med), worstAfter: Math.round(Math.max(...after)) };
}, OLD);
await shot(OLD ? '06-old-trail-cam' : '06-trail-cam-deployed');
if (OLD) console.log('OLD', JSON.stringify(D));
else check('D trail cam deploy: no shaders compiled, no long frame', D.placed === 1 && D.newShaders === 0 && D.worstAfter < D.median * 2 + 40, D);

writeFileSync(`${out}/${OLD ? 'before' : 'check'}.txt`, OLD ? `before the fix (main): ${JSON.stringify(D)}\n` : lines.join('\n') + '\n');
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
