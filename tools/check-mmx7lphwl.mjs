// Director (#189 follow-up): the tunnel creature is threatening, not deadly. (1) Very close (under ~6 m)
// it frightens you a little even while you look straight at it. (2) After your first photo, rush or
// crowd it at close range and it lunges: a hiss, a dash, a swipe (fear spike, a small hit that never
// takes you below 25 health), then it bolts. Before the first photo it never lunges (#188 forgiving).
// Run: npm run build && node tools/check-mmx7lphwl.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/mmx7lphwl';
mkdirSync(out, { recursive: true });
const PORT = 4496;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 400)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
try {
  await page.goto(`http://localhost:${PORT}/gyms/tunnel-creature.html`);
  await page.waitForFunction(() => window.__l01 && window.__tcGym);
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
  await page.waitForFunction(() => __l01.input.locked);
  await page.evaluate(() => {
    const g = __l01;
    window.__face = (x, z) => { const p = g.player; p.yaw = Math.atan2(-(x - p.position.x), -(z - p.position.z)); p.pitch = -0.05; };
    window.__run = (secs, each = () => {}) => { for (let t = 0; t < secs; t += 1 / 60) { each(); g.sim.step(); } };
    window.__putAt = (d) => {   // the creature out, lingering, d metres in front of you (in sight)
      const c = g.creature, ai = c.ai, p = g.player.position;
      for (let k = 0; k < 48; k++) { const a = k / 48 * Math.PI * 2, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
        if (c.grid.isWalkable(x, z) && ai.perception.clearLine(x, z, p)) {
          ai.agent.x = x; ai.agent.z = z; ai.agent.path = null; c.mesh.position.set(x, 0, z); c.mesh.visible = true;
          Object.assign(ai, { revealed: true, windows: 99, grateShown: true, lingerLeft: 99, vantage: { key: 'check', light: 'dark', den: c.dens[0] } });
          ai.setState('linger', 'check'); __face(x, z); return true; } }
      return false;
    };
  });
  // 1. Close, looking right at it, torch off: a modest rise; at 12 m looking at it: none from it.
  const close = await page.evaluate(() => { const g = __l01, m = g.creature.mesh.position; if (g.flashlight.on) g.flashlight.toggle();
    // (before the first photo it lets you this close: the forgiving first encounter; later, the lure)
    __putAt(12); g.fear.value = 20; __run(3, () => __face(m.x, m.z)); const far = { fear: +g.fear.value.toFixed(1), close: g.creature.close, watching: g.creature.watching };
    __putAt(5.2); g.fear.value = 20; let closeFrames = 0, watchFrames = 0; __run(3, () => { __face(m.x, m.z); if (g.creature.close) closeFrames++; if (g.creature.watching) watchFrames++; });
    return { far, near: { fear: +g.fear.value.toFixed(1), closeFrames, watchFrames, state: g.creature.state, reasons: g.fear.reasons, dist: +g.creature.ai.playerDistance.toFixed(1) } }; });
  await page.evaluate(() => __l01.sim.frame(0));
  await page.screenshot({ path: `${out}/01-close-and-looking-fear-rises.png` });
  check('looking straight at it from 12 m: it adds no fear', !close.far.close && !close.far.watching, close.far);
  check('looking straight at it from about 5 m: it still pulls fear up a little (about 3 a second, on top of the light rule)', close.near.closeFrames > 150 && close.near.watchFrames === 0 && close.near.reasons.includes('it is right there'), close.near);

  // 2. Rush it (sprint at it) from close range: it lunges and swipes, then bolts. Not lethal.
  const lunge = await page.evaluate(() => { const g = __l01, m = g.creature.mesh.position; g.creature.photographed();
    __putAt(6.9); g.fear.value = 10; const h0 = g.health;
    g.input.keys.add('KeyW'); g.input.keys.add('ShiftLeft');
    let t = 0; while (t < 4 && !g.trace.some((e) => e.type === 'creature-lunge')) { __face(m.x, m.z); g.sim.step(); t += 1 / 60; }
    g.input.keys.delete('KeyW'); g.input.keys.delete('ShiftLeft');
    const lunge = g.trace.find((e) => e.type === 'creature-lunge'); const fearNow = g.fear.value;
    __run(0.4); g.sim.frame(0);
    return { start: g.trace.find((e) => e.type === 'creature-lunge-start') ?? null, lunge: lunge ?? null, hit: g.trace.find((e) => e.type === 'creature-hit') ?? null, h0, health: g.health, fear: +fearNow.toFixed(1), state: g.creature.state, toast: document.getElementById('l01-toast').textContent };
  });
  await page.screenshot({ path: `${out}/02-it-lunged.png` });
  check('rush it close up (after the first photo): it lunges at you and swipes', !!lunge.start && !!lunge.lunge, lunge);
  check('...a fear spike and at most a small hit (never below 25 health), then it bolts', lunge.fear >= 40 && lunge.h0 - lunge.health <= 12 && lunge.health >= 25 && ['startled', 'den'].includes(lunge.state), { fear: lunge.fear, h0: lunge.h0, health: lunge.health, state: lunge.state, toast: lunge.toast });

  // 3. It can never kill you: repeated hits at low health stop at the floor.
  const floor = await page.evaluate(() => { const g = __l01, m = g.creature.mesh.position; g.health = 30;
    for (let i = 0; i < 3; i++) { g.creature.ai.lastLunge = -1e9; __putAt(6.9); g.input.keys.add('KeyW'); g.input.keys.add('ShiftLeft'); __run(2.5, () => __face(m.x, m.z)); g.input.keys.delete('KeyW'); g.input.keys.delete('ShiftLeft'); __run(0.5); }
    return { health: g.health, ended: g.ended, hits: g.trace.filter((e) => e.type === 'creature-hit').length }; });
  check('it never kills you: health stops at 25 however often it strikes', floor.health >= 25 && !floor.ended, floor);

  // 4. Before the first photo (#188 forgiving): rushing it never sets off a lunge.
  await page.goto(`http://localhost:${PORT}/gyms/tunnel-creature.html`);
  await page.waitForFunction(() => window.__l01 && window.__tcGym);
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay'); await page.waitForFunction(() => __l01.input.locked);
  const forgiving = await page.evaluate(() => { const g = __l01, c = g.creature, ai = c.ai, m = c.mesh.position, p = g.player.position;
    const face = () => { g.player.yaw = Math.atan2(-(m.x - p.x), -(m.z - p.z)); };
    g.input.keys.add('KeyW'); g.input.keys.add('ShiftLeft');
    for (let t = 0; t < 4; t += 1 / 60) { face(); g.sim.step(); }
    g.input.keys.delete('KeyW'); g.input.keys.delete('ShiftLeft');
    return { firstPhoto: c.firstPhoto, lunges: g.trace.filter((e) => e.type === 'creature-lunge-start').length, closest: +c.closest.toFixed(1) }; });
  check('before your first photo it never lunges (the forgiving first encounter)', !forgiving.firstPhoto && forgiving.lunges === 0, forgiving);
} catch (e) { check('no exception', false, String(e)); }
check('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close(); server.kill();
const fails = results.filter((r) => r.startsWith('FAIL')).length;
console.log(`\n${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
