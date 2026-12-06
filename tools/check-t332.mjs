// #332 Photo grade scales with distance and fear shake, in game (tunnel.html?play):
//  1. Far showing: the creature under the grate in the streetlight, you ~18 m off, calm, flashlight off: grade 1, the
//     viewfinder says "Too far, ~18 m: lure it closer" and the shot says it was held back by distance.
//  2. Lured into a lamp: stand still in a work lamp's light, flashlight off, calm; it comes to the edge of the light
//     (4-8 m): grade 2+, head clear, "That's the shot that clears the level."
//  3. Close and terrified (fear 95) at ~2.5 m: marked down for shake ("Too shaky: calm down first"), well under the
//     same shot calm. Run: npm run build && node tools/check-t332.mjs [outDir]
import { gradeOf } from '../src/evidence/quality.js';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t332';
mkdirSync(out, { recursive: true });
const PORT = 4732;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
const page = await ctx.newPage();
page.setDefaultTimeout(300000);
const results = [], errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const check = (name, ok, s) => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s)}`); console.log(results.at(-1).slice(0, 700)); };
try {
  await page.goto(`http://localhost:${PORT}/tunnel.html?play&seed=101`);
  await page.waitForFunction(() => window.__l01?.warmup?.ready, null, { timeout: 300000 });
  await page.evaluate(() => window.__l01.renderer.domElement.requestPointerLock()); await page.waitForTimeout(300);
  await page.evaluate(() => {
    const L = window.__l01, P = L.player, ai = L.creature.ai;
    L.renderer.setAnimationLoop(null);
    Object.assign(ai, { revealed: true, revealedAt: ai.clock - 2, windows: 0 });   // charges not open: the light-hold threat stays out of it
    const face = (v, from) => { P.yaw = Math.atan2(-(v.x - from.x), -(v.z - from.z)); const e = 1.6, dist = Math.hypot(v.x - from.x, v.z - from.z); P.pitch = Math.atan2(0.85 - e, dist); };
    // You at `from`, it at v, lingering, held there; fear pinned.
    window.__hold = (n, v, from, fearV) => {
      for (let i = 0; i < n; i++) {
        if (L.flashlight.on) L.flashlight.toggle();
        P.position.set(from.x, L.map.heightAt(from.x, from.z), from.z); P.velocity.set(0, 0, 0);
        Object.assign(ai.agent, { x: v.x, z: v.z, path: null }); ai.mesh.position.set(v.x, 0, v.z); ai.mesh.visible = true;
        if (ai.state !== 'linger') ai.setState('linger', 'check'); ai.lingerLeft = 60; if (ai.spook) ai.spook.level = 0;
        face(v, from); ai.mesh.rotation.y = Math.atan2(-(from.x - v.x), -(from.z - v.z));
        L.fear.value = fearV; L.sim.step(); L.fear.value = fearV;
        if (i >= n - 12) L.sim.frame(0.05);
      }
    };
    window.__shoot = () => {
      Object.assign(L.photo, { enabled: true, raise: 1, cooldown: 0, lookSpeed: 0 }); L.photo.film = Math.max(L.photo.film, 1);
      const live = L.photo.liveCheck(), e = L.photo.snap(), q = e?.evidence?.quality;
      return { live: live && { key: live.key, text: live.text }, result: e?.result, Q: q?.Q, base: q?.base, distance: q?.distance, range: q?.range, shake: q?.shake, fear: q?.fear,
        problems: q?.problems, heldBack: q?.heldBack, diagnostic: q?.diagnostic, light: q?.light, toast: document.getElementById('l01-toast')?.textContent ?? '' };
    };
    // A spot `d` m from v with a clear line to it, preferring straight down the passage.
    window.__spot = (v, d) => { for (const dd of [d, d - 0.5, d + 0.5, d - 1, d + 1]) for (let k = 0; k < 72; k++) { const a = (k / 72) * Math.PI * 2, x = v.x + Math.cos(a) * dd, z = v.z + Math.sin(a) * dd;
      if (L.creature.grid.isWalkable(x, z) && ai.perception.clearLine(v.x, v.z, { x, y: 0, z })) return { x, z }; } return null; };
    window.__grate = L.creature.vantages.find((x) => x.key === 'grate');
  });
  // ---- 1. far showing ----
  const far = await page.evaluate(() => { const v = __grate, from = __spot(v, 18); if (!from) return null; __hold(40, v, from, 10); window.__farFrom = from; return __shoot(); });
  await page.evaluate(() => __hold(8, __grate, __farFrom, 10)); await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/01-far-showing-grade1.png` });
  far.grade = far.Q != null ? gradeOf(far.Q).grade : null;
  check('1. far showing (~18 m, calm, flashlight off, streetlight on it): grade 1', far.result === 'HIT' && far.grade === 1 && far.distance >= 15, far);
  check('1. the viewfinder says too far with metres before the shot', far.live?.key === 'far' && /^Too far, ~1[5-9] m: lure it closer/.test(far.live.text), far.live);
  check('1. after the shot: held back by distance ("too far (~18 m)")', far.heldBack?.[0]?.factor === 'far' && /Held back by: too far \(~1[5-9] m\)/.test(far.toast), { toast: far.toast, heldBack: far.heldBack });
  // the viewfinder line itself, raised
  await page.evaluate(() => { const L = __l01; Object.assign(L.photo, { raise: 1 }); L.photo.live = L.photo.liveCheck(); L.photo.update?.(0); L.sim.frame(0.05); });
  await page.waitForTimeout(200); await page.screenshot({ path: `${out}/02-viewfinder-too-far.png` });

  // ---- 2. lured into a lamp, flashlight off, calm ----
  const lure = await page.evaluate(() => {
    const L = __l01, P = L.player, ai = L.creature.ai;
    const pool = L.LIGHT_POOLS.find((p) => p.name === 'work-lamp:east-gallery') ?? L.LIGHT_POOLS[0];
    P.position.set(pool.x, 0, pool.z); P.velocity.set(0, 0, 0); if (L.flashlight.on) L.flashlight.toggle();
    ai.mesh.visible = false; ai.setState('den', 'check: resting'); ai.restLeft = 0; ai.lightLure = null;
    L.creature.respawnAtVantage({ creep: false });
    let t = 0; for (; t < 90; t += 1 / 60) { P.velocity.set(0, 0, 0); L.fear.value = 12; L.sim.step(); if (ai.state === 'lure' && ai.lureArrived) break; }
    return { t: +t.toFixed(1), state: ai.state, arrived: !!ai.lureArrived, dist: +ai.playerDistance.toFixed(1), pool: pool.name };
  });
  const lured = await page.evaluate(() => { const L = __l01, P = L.player, ai = L.creature.ai, v = { x: ai.agent.x, z: ai.agent.z }, from = { x: P.position.x, z: P.position.z };
    for (let i = 0; i < 30; i++) { L.fear.value = 12; const e = 1.6; P.yaw = Math.atan2(-(v.x - from.x), -(v.z - from.z)); P.pitch = Math.atan2(0.85 - e, Math.hypot(v.x - from.x, v.z - from.z)); L.sim.step(); if (i > 18) L.sim.frame(0.05); }
    return __shoot(); });
  await page.evaluate(() => { const L = __l01; for (let i = 0; i < 6; i++) { L.sim.step(); L.sim.frame(0.05); } }); await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/03-lured-lamp-clears-level.png` });
  lured.grade = lured.Q != null ? gradeOf(lured.Q).grade : null;
  check('2. lured to the edge of a lamp\'s light (4-8 m)', lure.state === 'lure' && lure.arrived && lure.dist >= 3.5 && lure.dist <= 8.5, lure);
  check('2. flashlight off, calm: grade 2+, head clear, "That\'s the shot that clears the level."', lured.result === 'HIT' && lured.grade >= 2 && lured.diagnostic && /That's the shot that clears the level\./.test(lured.toast), lured);

  // ---- 3. close and terrified vs close and calm ----
  const calm = await page.evaluate(() => { const v = __grate, from = __spot(v, 2.5); window.__close = from; __hold(30, v, from, 5); return __shoot(); });
  const scared = await page.evaluate(() => { __hold(30, __grate, __close, 95); return __shoot(); });
  await page.evaluate(() => __hold(8, __grate, __close, 95)); await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/04-close-terrified-shaky.png` });
  calm.grade = gradeOf(calm.Q ?? 0).grade; scared.grade = gradeOf(scared.Q ?? 0).grade;
  check('3. close and calm (~2.5 m): grade 3-4', calm.result === 'HIT' && calm.grade >= 3, calm);
  check('3. same shot terrified: marked down for shake ("Too shaky: calm down first"), held back by shake', scared.result === 'HIT' && scared.Q < calm.Q - 30 && scared.live?.key === 'shaky' && scared.heldBack?.[0]?.factor === 'shaky', scared);
  check('no page errors', errors.length === 0, errors.slice(0, 5));
  writeFileSync(`${out}/t332-check.json`, JSON.stringify({ results, far, lure, lured, calm, scared }, null, 1));
} finally { await browser.close(); server.kill(); }
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
