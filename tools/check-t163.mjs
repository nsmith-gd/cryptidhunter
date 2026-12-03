// L01 guaranteed reveal + repeat photo windows (#163). Run: npm run check:t163 [outDir]
// Three attempts with different seeds (G01 gym fixture, fresh each time). Each: walk into the pump
// room (the reveal: the creature against the rusted wheel, then gone), then on along the escape route
// past the streetlight grate, SCARING it whenever it shows (torch held on it). Every attempt still
// gets the reveal plus at least two later showings, one at the grate. At the grate (seed 1) a photo
// with the torch OFF records it in the streetlight. It never touches you; each showing is its own event.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t163';
mkdirSync(out, { recursive: true });
const PORT = 4463;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 900, height: 540 } });
page.setDefaultTimeout(180000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 420)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const HELPERS = () => {
  const g = __l01, CELL = 4;
  const w = (c) => ({ x: (c.x - 32 + 0.5) * CELL, z: (c.y - 24 + 0.5) * CELL });
  const ROUTE = [{ x: 32, y: 10 }, { x: 14, y: 10 }, { x: 14, y: 24 }, { x: 14, y: 10 }, { x: 32, y: 10 }, { x: 50, y: 10 }, { x: 58, y: 10 }, { x: 58, y: 20 }, { x: 40, y: 20 }, { x: 40, y: 32 }, { x: 52, y: 32 }, { x: 52, y: 40 }, { x: 58, y: 40 }];
  let i = 0;
  const torch = (on) => { if (g.flashlight.on !== on) g.flashlight.toggle(); };
  window.__face = (x, z, y = 1.0) => { const p = g.player, e = g.camera.position; p.yaw = Math.atan2(-(x - p.position.x), -(z - p.position.z)); p.pitch = Math.atan2(y - e.y, Math.hypot(x - e.x, z - e.z)); };
  window.__ev = (t) => g.trace.filter((e) => e.type === `creature-${t}`);
  // Walk the route with W; stop early (returning why) when the creature is out where you can see it.
  let seen = 0;   // showings already dealt with: stop only for a NEW one
  window.__walk = (maxS = 60, stopOn = ['reveal', 'linger', 'creep', 'flinch']) => {
    torch(true);
    let t = 0;
    while (t < maxS && i < ROUTE.length && !g.ended) {
      const c = w(ROUTE[i]), p = g.player;
      if (Math.hypot(c.x - p.position.x, c.z - p.position.z) < 0.8) { i++; continue; }
      g.input.keys.add('KeyW'); p.yaw = Math.atan2(-(c.x - p.position.x), -(c.z - p.position.z)); p.pitch = 0;
      g.sim.step(); t += 1 / 60;
      const n = g.trace.filter((e) => e.type === 'creature-showing' || e.type === 'creature-reveal').length;
      if (n > seen && stopOn.includes(g.creature.state) && g.creature.mesh.visible) { seen = n; g.input.keys.delete('KeyW'); return { stop: g.creature.state, leg: i }; }
    }
    g.input.keys.delete('KeyW');
    return { stop: i >= ROUTE.length ? 'route-end' : 'time', leg: i };
  };
  // Shine the torch right on it until it bolts (a scare).
  window.__scare = () => {
    // Torch straight on it, walking at it until it bolts (light held on it, or you get too close).
    const m = g.creature.mesh, p = g.player; torch(true); let t = 0;
    while (t < 20 && g.creature.mesh.visible && !['startled', 'withdraw', 'den', 'hidden'].includes(g.creature.state)) {
      __face(m.position.x, m.position.z, 0.8);
      if (Math.hypot(m.position.x - p.position.x, m.position.z - p.position.z) > 12) g.input.keys.add('KeyW'); else g.input.keys.delete('KeyW');
      g.sim.step(); t += 1 / 60;
    }
    g.input.keys.delete('KeyW');
    return g.creature.state;
  };
  // Stand still in the dark (torch off) and wait for it to show: the guaranteed windows come back.
  window.__waitDark = (s) => { torch(false); let t = 0; const n0 = g.trace.filter((e) => e.type === 'creature-showing').length;
    while (t < s && !(g.trace.filter((e) => e.type === 'creature-showing').length > n0 && g.creature.mesh.visible)) { g.sim.step(); t += 1 / 60; }
    seen = g.trace.filter((e) => e.type === 'creature-showing' || e.type === 'creature-reveal').length; return g.creature.state; };
  window.__routeLeg = () => i;
  // Follow the hint toast back toward the streetlight grate: stop 20 m short of it, in the dark, facing it.
  window.__backToGrate = () => {
    const back = [{ x: 52, y: 40 }, { x: 52, y: 32 }, { x: 40, y: 32 }, { x: 40, y: 20 }, { x: 54, y: 20 }]; let j = 0, t = 0;
    while (j < back.length && t < 120) { const c = w(back[j]), p = g.player;
      if (Math.hypot(c.x - p.position.x, c.z - p.position.z) < 0.8) { j++; continue; }
      g.input.keys.add('KeyW'); p.yaw = Math.atan2(-(c.x - p.position.x), -(c.z - p.position.z)); p.pitch = 0; g.sim.step(); t += 1 / 60; }
    g.input.keys.delete('KeyW'); torch(false); const gr = w({ x: 58, y: 20 }); __face(gr.x, gr.z, 0.9); return j;
  };
};

const stats = [];
const SEEDS = (process.env.SEEDS ?? '211,322,433').split(',').map(Number);
for (const [k, seed] of SEEDS.map((s, n) => [n + 1, s])) {
  await page.goto(`http://localhost:${PORT}/tunnel.html`);
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&seed=${seed}`);
  await page.waitForFunction(() => window.__l01, null, { timeout: 60000 });
  await page.evaluate(HELPERS);
  while (await page.evaluate(() => __l01.overlayStage === 'setup')) await page.click('#l01-overlay');   // #164: the newsletter first
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
  await page.waitForFunction(() => __l01.input.locked, null, { timeout: 10000 });
  // #188: before your first creature photo it can't be scared off (it backs off instead). This check is
  // about the rules after that, so count the first photo as taken (check:t188 covers the forgiving part).
  await page.evaluate(() => __l01.creature.photographed());
  let scares = 0, photoAtGrate = null, revealShot = false;
  for (let leg = 0; leg < 40; leg++) {
    let r = await page.evaluate(() => __walk(60));
    if (r.stop === 'reveal') {
      if (!revealShot && k === 1) { await page.evaluate(() => { const m = __l01.creature.mesh; __face(m.position.x, m.position.z, 0.9); __l01.sim.frame?.(0); }); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/01-reveal-against-the-wheel.png` }); revealShot = true; }
      await page.evaluate(() => __scare()); scares++;
      continue;
    }
    if (r.stop === 'route-end') {
      // Still owed a window? Do what the toast says: go back toward the streetlight grate and wait in the dark.
      const owed = await page.evaluate(() => { const c = __l01.creature.ai; return c.windows < 2 || !c.grateShown; });
      if (!owed) break;
      await page.evaluate(() => __backToGrate());
      const st = await page.evaluate(() => __waitDark(120));
      if (!['linger', 'creep', 'flinch'].includes(st)) break;
      r.stop = 'linger';
    }
    if (['linger', 'creep', 'flinch'].includes(r.stop)) {
      const atGrate = await page.evaluate(() => __ev('showing').at(-1)?.vantage === 'grate');
      if (atGrate && k === 1 && !photoAtGrate) {
        // Torch off, frame it in the streetlight and take a real photo.
        // Torch off and still: let it settle in the streetlight (it holds while you're careful).
        await page.evaluate(() => { const g = __l01, m = g.creature.mesh; if (g.flashlight.on) g.flashlight.toggle(); for (let t = 0; t < 12 && g.creature.state !== 'linger' && m.visible; t += 1 / 60) { __face(m.position.x, m.position.z, 0.9); g.sim.step(); } __face(m.position.x, m.position.z, 0.9); });
        await page.mouse.move(450, 270);
        await page.evaluate(() => { const m = __l01.creature.mesh; __face(m.position.x, m.position.z, 0.9); });
        await page.mouse.down({ button: 'right' }); await page.evaluate(() => { for (let i = 0; i < 30; i++) __l01.sim.step(); });
        await page.mouse.down({ button: 'left' }); await page.mouse.up({ button: 'left' });
        await page.evaluate(() => { for (let i = 0; i < 5; i++) __l01.sim.step(); __l01.sim.frame?.(0); });
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${out}/02-grate-window-in-the-streetlight.png` });
        await page.mouse.up({ button: 'right' });
        photoAtGrate = await page.evaluate(() => { const r = __l01.photo.records.filter((x) => x.kind === 'creature').at(-1); return r ? { Q: r.quality.Q, light: r.quality.light, torch: __l01.flashlight.on, event: r.eventId } : null; });
      }
      await page.evaluate(() => __scare()); scares++;
      continue;
    }
  }
  const s = await page.evaluate((LOG) => { const process = { env: { T163_LOG: LOG } }; const g = __l01, c = g.creature.ai; return { reveal: __ev('reveal').length, windows: c.windows, grate: c.grateShown, showings: __ev('showing').map((e) => e.vantage), when: __ev('showing').map((e) => `${e.vantage}@${Math.round(e.t)}`), plan: __ev('reveal')[0]?.plan, log: process.env.T163_LOG ? g.trace.filter((e) => /^creature-(emerging|showing|startled|slipped|reveal)/.test(e.type)).map((e) => `${Math.round(e.t)} ${e.type.slice(9)} ${e.vantage ?? e.why ?? ''} ${e.distance ?? ''}`) : undefined,
    events: [...new Set(g.photo.records.filter((x) => x.kind === 'creature').map((x) => x.eventId))].length, closest: +g.creature.closest.toFixed(1), health: g.health, startled: __ev('startled').length, gone: __ev('gone').length, afterScare: (() => { const t0 = __ev('startled')[0]?.t; return t0 == null ? 0 : __ev('showing').filter((e) => e.t > t0).length; })() }; }, process.env.T163_LOG ?? '');
  stats.push({ seed, scares, ...s, photoAtGrate }); if (s.log) console.log(s.log.join('\n'));
  check(`seed ${seed}: the pump-room reveal, then at least two later windows (one at the streetlight grate); scared off ${s.startled}x and still came back (${s.afterScare} window(s) after the first scare)`,
    s.reveal === 1 && s.windows >= 2 && s.grate && s.startled >= 1 && s.afterScare >= 1 && s.health === 100, { scares, ...s, log: undefined });
}
const g1 = stats[0].photoAtGrate;
check('at the grate the streetlight lets you frame it with the torch OFF: the photo records it (grade not guaranteed)', !!g1 && g1.torch === false && g1.light > 0.1, g1);
check('the windows differ between seeds (seeded per attempt: where and when)', new Set(stats.map((s) => s.when.join(','))).size >= 2, stats.map((s) => s.when));
check('it never touches you: no damage in any attempt', stats.every((s) => s.health === 100), stats.map((s) => s.closest));

check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
