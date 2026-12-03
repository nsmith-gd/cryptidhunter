// Tunnel creature stalks you (#198). Run: npm run check:t198 [outDir]
// In tunnel.html?gym&cleared&threat=fast: after the pump-room reveal, walk on down the exit route in
// the dark with the torch off. It starts following 12-20 m behind (never nearer than 9 m), its footsteps
// stop when you stop, and when you turn round with the torch on it ducks away (a glimpse, not a scare).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t198';
mkdirSync(out, { recursive: true });
const PORT = 4498;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(240000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 600)); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});

try {
  await page.goto(`http://localhost:${PORT}/tunnel.html?gym&seed=1&cleared&threat=fast`);
  await page.waitForFunction(() => window.__l01);
  await page.waitForFunction(() => window.__l01?.warmup?.ready ?? true, null, { timeout: 120000 }); await page.click('#l01-overlay');
  await page.waitForFunction(() => __l01.input.locked);
  const walk = await page.evaluate(() => {
    const g = __l01, P = g.player, ai = g.creature.ai;
    const torch = (on) => { if (g.flashlight.on !== on) g.flashlight.toggle(); };
    const W = (c) => ({ x: (c.x - 32 + 0.5) * 4, z: (c.y - 24 + 0.5) * 4 });
    const step = () => g.sim.step();
    // 1. The reveal, from the pump-room doorway.
    const r = ai.tunnel.reveal, dx = r.room.x - r.at.x, dz = r.room.z - r.at.z, d = Math.hypot(dx, dz) || 1;
    P.position.set(r.at.x + dx / d * 8, 0, r.at.z + dz / d * 8);
    for (let i = 0; i < 60 * 9; i++) { P.yaw = Math.atan2(-(r.at.x - P.position.x), -(r.at.z - P.position.z)); step(); }
    const revealed = !!ai.revealed;
    // 2. On down the exit route from the pump room, torch off, at a walk (1.5 m/s), facing ahead.
    torch(false);
    const route = g.exitTrail.route, i0 = route.findIndex((c) => c.x === 13 && c.y === 24) >= 0 ? route.findIndex((c) => c.x === 13 && c.y === 24) : route.findIndex((c) => Math.hypot(W(c).x - r.room.x, W(c).z - r.room.z) < 3);
    const pts = route.slice(Math.max(0, i0)).map(W);
    let seg = 0, t = 0, minD = Infinity, stalkAt = null, behind = [], steps = 0, startEvents = g.trace.length;
    const sim = { stalkStarted: false };
    while (seg < pts.length - 1 && t < 150) {
      const a = pts[seg], b = pts[seg + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
      const cur = { x: P.position.x, z: P.position.z }, rem = Math.hypot(b.x - cur.x, b.z - cur.z), mv = 1.5 / 60;
      if (rem <= mv) { P.position.set(b.x, 0, b.z); seg++; } else P.position.set(cur.x + (b.x - cur.x) / rem * mv, 0, cur.z + (b.z - cur.z) / rem * mv);
      P.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); P.pitch = 0; void L;
      step(); t += 1 / 60;
      if (g.creature.stalking) {
        if (!stalkAt) stalkAt = { t: +t.toFixed(1), seg };
        const m = g.creature.mesh.position, dd = Math.hypot(m.x - P.position.x, m.z - P.position.z);
        minD = Math.min(minD, dd);
        const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
        behind.push(((m.x - P.position.x) * fx + (m.z - P.position.z) * fz) / (dd || 1));
        if (t - stalkAt.t > 6) break;   // stalking for a while: stop here
      }
    }
    const moving = g.creature.speed;
    const dist = g.creature.stalking ? +g.creature.ai.playerDistance.toFixed(1) : null;
    // 3. Stop and listen: it stops too (no footsteps).
    for (let i = 0; i < 60 * 2.5; i++) step();
    const stoppedSpeed = g.creature.speed, stillStalking = g.creature.stalking;
    const ev = g.trace.slice(startEvents).map((e) => e.type);
    return { revealed, stalkAt, minDist: +minD.toFixed(1), behindAvg: behind.length ? +(behind.reduce((a, b) => a + b, 0) / behind.length).toFixed(2) : null, movingSpeed: moving, dist, stoppedSpeed, stillStalking, events: ev.filter((e) => e.startsWith('creature')), t: +t.toFixed(1), scares: ai.scares };
  });
  check('after the reveal, walking on in the dark, it starts stalking', walk.revealed && !!walk.stalkAt, walk);
  check('it follows behind you, never nearer than 9 m', walk.minDist >= 9 && walk.behindAvg < -0.3, { minDist: walk.minDist, behindAvg: walk.behindAvg, dist: walk.dist });
  check('when you stop, it stops (its footsteps stop)', walk.stillStalking && walk.stoppedSpeed === 0, { movingSpeed: walk.movingSpeed, stoppedSpeed: walk.stoppedSpeed });
  await page.evaluate(() => __l01.sim.frame(0));
  await page.screenshot({ path: `${out}/01-torch-off-it-follows-behind.png` });
  // 4. Turn round with the torch on: it ducks away.
  const turn = await page.evaluate(() => {
    const g = __l01, P = g.player, ai = g.creature.ai, m = g.creature.mesh.position;
    if (!g.flashlight.on) g.flashlight.toggle();
    let glimpse = null, shot = null;
    for (let i = 0; i < 60 * 3; i++) {
      const e = g.camera.position;
      P.yaw = Math.atan2(-(m.x - P.position.x), -(m.z - P.position.z)); P.pitch = Math.atan2(0.8 - e.y, Math.hypot(m.x - e.x, m.z - e.z));
      g.sim.step();
      if (!glimpse && g.trace.some((x) => x.type === 'creature-stalk-glimpse')) { glimpse = { t: +(i / 60).toFixed(2), visible: g.creature.mesh.visible, state: ai.state }; shot = true; break; }
    }
    return { glimpse, scares: ai.scares, fear: Math.round(g.fear.value), toast: document.getElementById('l01-toast')?.textContent ?? '' };
  });
  await page.evaluate(() => __l01.sim.frame(0));
  await page.screenshot({ path: `${out}/02-turn-round-it-ducks-away.png` });
  const after = await page.evaluate(() => { const g = __l01; for (let i = 0; i < 60 * 2; i++) g.sim.step(); g.sim.frame(0); return { visible: g.creature.mesh.visible, state: g.creature.ai.state, scares: g.creature.ai.scares }; });
  await page.screenshot({ path: `${out}/03-gone-into-the-dark.png` });
  check('turn round with the torch on and you catch it ducking away (not a scare)', !!turn.glimpse && turn.glimpse.visible && turn.scares === 0 && !after.visible, { turn, after });
} catch (e) {
  check('ran without throwing', false, String(e));
}
check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
