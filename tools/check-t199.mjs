// Scare events (#199). Run: npm run check:t199 [outDir]
// tunnel.html?gym&cleared&threat=fast: after the pump-room reveal, walk the exit route at a normal pace.
// Within a few minutes at least three different scare events happen, never two within 20 s (fast mode),
// none in the first 30 s of control, fear jumps at each, and a work lamp that went out comes back on.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const out = process.argv[2] || '.ballast/media/t199';
mkdirSync(out, { recursive: true });
const PORT = 4499;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(400000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 900)); };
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
  // A screenshot the moment each kind first happens.
  await page.evaluate(() => {
    const g = __l01, P = g.player, ai = g.creature.ai;
    window.__shots = {};
    const W = (c) => ({ x: (c.x - 32 + 0.5) * 4, z: (c.y - 24 + 0.5) * 4 });
    const r = ai.tunnel.reveal, dx = r.room.x - r.at.x, dz = r.room.z - r.at.z, d = Math.hypot(dx, dz) || 1;
    P.position.set(r.at.x + dx / d * 8, 0, r.at.z + dz / d * 8);
    window.__route = g.exitTrail.route.map(W);
    window.__seg = window.__route.findIndex((p) => Math.hypot(p.x - r.room.x, p.z - r.room.z) < 3);
    window.__fearBefore = [];
  });
  // 1. Reveal, then stand in the pump room till 32 s of control have passed.
  const early = await page.evaluate(() => {
    const g = __l01, r = g.creature.ai.tunnel.reveal, P = g.player;
    while (g.simTime < 12) { P.yaw = Math.atan2(-(r.at.x - P.position.x), -(r.at.z - P.position.z)); g.sim.step(); }
    // then face on down the way out (as you would when leaving the room) and wait for 30 s of control
    const a = __route[__seg], b = __route[__seg + 3];
    while (g.simTime < 32) { P.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); g.sim.step(); }
    const first = g.trace.find((e) => e.type === 'scare');
    return { revealed: g.creature.ai.revealed, firstScareAt: first ? first.t ?? null : null, simTime: +g.simTime.toFixed(1) };
  });
  // 2. Walk on down the route at 1.6 m/s, torch on, facing the way you go; up to 4 minutes; shoot each new kind.
  const kinds = new Set();
  for (let chunk = 0; chunk < 48; chunk++) {
    const r = await page.evaluate(() => {
      const g = __l01, P = g.player, pts = __route;
      if (!g.flashlight.on) g.flashlight.toggle();
      const n0 = g.trace.filter((e) => e.type === 'scare').length;
      for (let i = 0; i < 300; i++) {
        if (__seg >= pts.length - 1) __seg = Math.max(0, __seg - 40);   // reached the ladder: wander back a bit
        const b = pts[__seg + 1], cur = P.position, rem = Math.hypot(b.x - cur.x, b.z - cur.z), mv = 1.6 / 60;
        if (rem <= mv) { P.position.set(b.x, 0, b.z); __seg++; } else P.position.set(cur.x + (b.x - cur.x) / rem * mv, 0, cur.z + (b.z - cur.z) / rem * mv);
        const a = pts[__seg], c = pts[Math.min(pts.length - 1, __seg + 1)];
        if (a !== c) P.yaw = Math.atan2(-(c.x - a.x), -(c.z - a.z)); P.pitch = -0.05;
        const fb = g.fear.value;
        g.sim.step();
        const sc = g.trace.filter((e) => e.type === 'scare');
        if (sc.length > n0) { const e = sc.at(-1); __fearBefore.push({ kind: e.kind, before: Math.round(fb), after: Math.round(g.fear.value) }); g.sim.frame(0); return { kind: e.kind, t: +g.simTime.toFixed(1) }; }
      }
      return null;
    });
    if (r && !kinds.has(r.kind)) {
      kinds.add(r.kind);
      if (r.kind === 'cross') await page.evaluate(() => { const g = __l01; for (let i = 0; i < 12; i++) g.sim.step(); g.sim.frame(0); });
      await page.screenshot({ path: `${out}/0${kinds.size}-${r.kind}.png` });
    }
    if (kinds.size >= 4) break;
  }
  const res = await page.evaluate(() => {
    const g = __l01, sc = g.trace.filter((e) => e.type === 'scare');
    // Let any lamp that's out come back (up to 45 s more, standing still).
    for (let i = 0; i < 60 * 45 && g.scares.lampsOut.length; i++) g.sim.step();
    const backs = g.trace.filter((e) => e.type === 'scare-lamp-back').map((e) => e.lamp);
    const lamps = g.creature.lamps.map((l) => ({ name: l.name, on: l.children.find((o) => o.isPointLight).intensity > 0 }));
    const times = sc.map((e) => e.t ?? null);
    return { events: sc.map((e) => ({ kind: e.kind, t: e.t, fear: e.fear })), backs, lamps, lampsOut: g.scares.lampsOut.length, fearJumps: __fearBefore, simTime: +g.simTime.toFixed(1), times };
  });
  check('no scare before the reveal and the first 30 s of control', early.revealed && (early.firstScareAt == null || early.firstScareAt >= 30), early);
  check('at least three different scare events within a few minutes', kinds.size >= 3, { kinds: [...kinds], count: res.events.length, simTime: res.simTime });
  const traceTimes = res.times, gaps = traceTimes.slice(1).map((t, i) => +(t - traceTimes[i]).toFixed(1));
  check('never two events within the gap (20 s in fast mode)', gaps.every((g) => g >= 19.9), { gaps });
  check('fear jumps at each event', res.fearJumps.length > 0 && res.fearJumps.every((f) => f.after > f.before || f.before >= 95), res.fearJumps);
  check('a work lamp that went out comes back on', !res.events.some((e) => e.kind === 'lamp') || (res.backs.length > 0 && res.lampsOut === 0 && res.lamps.every((l) => l.on)), { backs: res.backs, lamps: res.lamps });
  check('events written to the log', res.events.length > 0, { events: res.events, traceTimes });
} catch (e) {
  check('ran without throwing', false, String(e));
}
check('no page errors', errors.length === 0, errors);
await browser.close();
server.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
