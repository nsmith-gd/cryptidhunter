// #380 Swim at the surface instead of drowning. Run: npx vite build --base=./ && node tools/check-t380.mjs [outDir]
// The director's walk in gyms/oro-medonte.html:
//   A lakeshore teleport, camera in hand, wade out: swimming; nothing held (put away), the HUD says hands are free
//   B stay afloat 30 s: still swimming, eyes above the water, full air, stamina going down
//   B2 let go of Space: your head slowly goes under; hold it and you come back up
//   C dive with crouch: the underwater view switches on the very frame the eyes cross the surface (and off again)
//   D come back up, swim back to the shallows: wading, standing
//   E swim out until stamina runs out: you sink slowly (not a slip and a pop back up), air drains only under
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t380';
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4680);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
let failed = false;
const check = (name, ok, s) => { if (!ok) failed = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s).slice(0, 700)}`); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gymTeleport && document.querySelector('#og-ro b'));
await page.waitForTimeout(1500);
await page.click('#overlay');
await page.waitForFunction(() => __game.input.locked);
// The game runs on fixed 1/60 s steps; software rendering is slow, so the check drives game time itself (sim.paused)
// and after each step records where the eyes are against the surface and whether the underwater view is on.
await page.evaluate(() => {
  const g = __game; g.sim.paused = true; window.__t380 = [];
  window.__adv = (secs, stop) => {
    const f = stop ? new Function('s', `return ${stop}`) : null;
    for (let i = 0; i < secs * 60; i++) {
      g.sim.step(); g.lake.render();
      const p = g.player, w = g.map.waterAt(p.position.x, p.position.z);
      __t380.push({ eye: w ? +(g.camera.position.y - w.surface).toFixed(3) : null, tint: document.getElementById('underwater-tint')?.style.display === 'block', mode: g.lake.aquatic.mode });
      if (__t380.length > 4000) __t380.shift();
      if (f && f(g.lake.aquatic)) break;
    }
  };
});
const adv = (secs, stop = null) => page.evaluate(([a, b]) => __adv(a, b), [secs, stop]);
const shot = async (name) => { await page.evaluate(() => { __game.sim.paused = false; }); await page.waitForTimeout(500); await page.evaluate(() => { __game.sim.paused = true; }); await page.screenshot({ path: `${out}/${name}`, type: 'jpeg', quality: 80 }); };
const st = () => page.evaluate(() => {
  const g = __game, p = g.player, w = g.map.waterAt(p.position.x, p.position.z), a = g.lake.aquatic;
  return { x: +p.position.x.toFixed(1), z: +p.position.z.toFixed(1), depth: w ? +w.depth.toFixed(2) : 0, mode: a.mode, eye: w ? +(g.camera.position.y - w.surface).toFixed(2) : null,
    sink: +a.sink.toFixed(2), breath: Math.round(a.breath), stamina: +p.stamina.toFixed(3), spent: a.spent, empty: g.loadout.hands?.empty, held: g.loadout.hands ? [g.loadout.hands.left, g.loadout.hands.right] : null,
    hud: document.getElementById('water-prompt')?.textContent ?? '' };
});
const walk = async (key, until, max = 120) => {
  await page.keyboard.down(key); await page.keyboard.down('Space'); let s;
  for (let i = 0; i < max; i++) { await adv(0.25); s = await st(); if (until(s)) break; }
  await page.keyboard.up(key); return s;   // Space stays held: you keep yourself up (#mmxf9ax2k)
};

// A: wade out with the camera in hand
await page.evaluate(() => { __game.gymTeleport('shore'); __game.player.stamina = 1; const h = __game.loadout.hands; if (h && !h.has('camera')) h.toggle('camera'); });
await adv(0.5);
const A0 = await st();
const A = await walk('KeyW', (s) => s.mode === 'swimming');
await adv(0.8);
const A1 = await st();
await shot('swimming.jpg');
check('A held the camera on the shore', A0.empty === false, A0);
check('A waded out to swimming; hands emptied, HUD says so', A.mode === 'swimming' && A1.empty === true && /Hands free/.test(A1.hud), A1);
const retake = await page.evaluate(() => { __game.loadout.hands.toggle('camera'); const held = !__game.loadout.hands.empty; __adv(0.1); return held && __game.loadout.hands.empty; });
check('A taking the camera out while swimming puts it straight away', retake, { retake });

// B: 30 s afloat (treading, no input)
const B0 = await st();
const bModes = new Set();
for (let i = 0; i < 30; i++) { await adv(1); bModes.add((await st()).mode); }
const B = await st();
check('B afloat 30 s: swimming the whole time, eyes above the water, full air, stamina drained', [...bModes].join() === 'swimming' && B.eye > 0 && B.breath === 100 && B.stamina < B0.stamina - 0.1, { B0, B, modes: [...bModes] });

// B2 (#mmxf9ax2k): let go of Space and your head slowly goes under; hold it again and you're back up
await page.keyboard.up('Space');
await adv(1); const B1 = await st(); await adv(2.5); const B2 = await st();
await shot('let-go-of-space.jpg');
await page.keyboard.down('Space'); await adv(1.5); const B3 = await st();
check('B2 let go of Space: slowly under; hold it: back up', B1.mode === 'swimming' && B1.sink > 0.1 && B2.mode === 'under' && B3.mode === 'swimming' && B3.sink === 0, { B1, B2, B3 });
// C: dive with crouch, then let go
await page.evaluate(() => { __t380.length = 0; });
await page.keyboard.down('KeyC');
await adv(1.2);
const C1 = await st();
await shot('dived.jpg');
await page.keyboard.up('KeyC');
await adv(2.5);
const C2 = await st();
const frames = await page.evaluate(() => __t380.slice());
const mismatch = frames.filter((f) => f.eye != null && (f.eye < 0) !== f.tint);
const crossed = frames.findIndex((f) => f.eye < 0), tinted = frames.findIndex((f) => f.tint);
check('C dive: under, the view switches on the frame the eyes go under (and back)', C1.mode === 'under' && C1.eye < 0 && crossed >= 0 && crossed === tinted && mismatch.length === 0,
  { C1, frames: frames.length, crossed, tinted, mismatch: mismatch.slice(0, 3) });
check('C let go: back at the surface, air refilled', C2.mode === 'swimming' && C2.eye > 0 && C2.breath === 100, C2);

// D: swim back to the shallows
const D = await walk('KeyS', (s) => s.mode === 'wading', 160);
check('D swam back: wading again', D.mode === 'wading', D);

// E: swim out until spent; you sink, slowly
await page.evaluate(() => { __game.player.stamina = 0.12; });
const E1 = await walk('KeyW', (s) => s.spent, 160);
const E2 = await st(); await adv(2); const E3 = await st();
const rate = (E3.sink - E2.sink) / 2;
check('E spent: sinking slowly, air drains once the head is under', E1.spent && rate > 0.05 && rate < 0.4 && (E3.eye >= 0 || E3.breath < 100) && (E3.eye < 0 || E3.breath === 100), { E1, E2, E3, rate });
await adv(3);
const E4 = await st();
await shot('spent-sinking.jpg');
check('E still spent and under (no pop back up)', E4.spent && E4.mode === 'under' && E4.breath < 100, E4);
const E5 = await walk('KeyS', (s) => s.mode === 'wading', 200);
check('E swam back to the shallows: standing, not spent', E5.mode === 'wading' && !E5.spent, E5);
console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
