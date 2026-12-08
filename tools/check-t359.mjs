// #359 Sculpted terrain. Run: npx vite build --base=./ && node tools/check-t359.mjs [outDir]
//   A every gym teleport lands you on open ground, standing (not inside a rock or a collider, not falling)
//   B no box-shaped rock anywhere: no mesh built from a BoxGeometry bigger than 0.6 m across in two directions
//   C the den gap is a ramp up onto the north cliff ledge: walk up it and along the top, you stay up there
//   D the ledge faces stop you: walk into the face from its foot, you don't get through or up
//   E walk from the car along the trail to the meadow and back without getting stuck
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const out = process.argv[2] || '.ballast/media/t359', only = process.argv[3] ?? 'ABCDE';   // e.g. ... .ballast/media/t359 E
mkdirSync(out, { recursive: true });
const PORT = Number(process.env.PORT ?? 4659);
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3000));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(600000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
let failed = false;
const check = (name, ok, s) => { if (!ok) failed = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(s).slice(0, 1400)}`); };
await page.addInitScript(() => {
  let locked = null;
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
  Element.prototype.requestPointerLock = function () { locked = this; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
  Document.prototype.exitPointerLock = function () { if (!locked) return; locked = null; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))); };
});
await page.goto(`http://localhost:${PORT}/gyms/oro-medonte.html`);
await page.waitForFunction(() => window.__game?.gym350 && document.querySelector('#og-ro b'));
await page.waitForTimeout(1500);
await page.click('#overlay');
await page.waitForFunction(() => __game.input.locked);
const pos = () => page.evaluate(() => { const g = __game, p = g.player.position; return { x: +p.x.toFixed(2), z: +p.z.toFixed(2), y: +p.y.toFixed(2), ground: +g.map.heightAt(p.x, p.z).toFixed(2), stamina: +g.player.stamina.toFixed(2) }; });

// A
if (only.includes('A')) {
  const ids = await page.evaluate(() => Object.keys(__game.gym350.SPOTS));
  const res = [];
  for (const id of ids) {
    await page.evaluate((id) => __game.gymTeleport(id), id);
    await page.waitForTimeout(2000);
    res.push(await page.evaluate((id) => {
      const g = __game, p = g.player.position, H = g.map.heightAt(p.x, p.z), V = g.THREE.Vector3;
      const inside = g.map.colliders.filter((b) => b.containsPoint(new V(p.x, p.y + 0.6, p.z))).length;
      const stand = g.map.colliders.reduce((y, b) => (p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z && b.max.y <= p.y + 0.05 ? Math.max(y, b.max.y) : y), H);
      return { id, x: +p.x.toFixed(1), z: +p.z.toFixed(1), above: +(p.y - stand).toFixed(2), inside, falling: Math.abs(g.player.velocity.y) > 0.5 };
    }, id));
  }
  check(`A all ${ids.length} teleports land on open ground`, res.every((r) => !r.inside && Math.abs(r.above) < 0.25 && !r.falling), res.filter((r) => r.inside || Math.abs(r.above) >= 0.25 || r.falling).concat([{ n: res.length }]));
}
// B
if (only.includes('B')) {
  const r = await page.evaluate(() => {
    const g = __game, bad = [], s = new g.THREE.Vector3(), box = new g.THREE.Box3();
    g.scene.traverse((o) => {
      if (!o.isMesh || o.geometry?.type !== 'BoxGeometry') return;
      for (let q = o; q; q = q.parent) if (/van|car|sign|kiosk|tent|viewmodel/i.test(q.name)) return;   // vehicles and signs are made, not rock
      o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox); box.getSize(s); o.getWorldScale(new g.THREE.Vector3());
      const w = o.getWorldScale(new g.THREE.Vector3()), d = [s.x * w.x, s.y * w.y, s.z * w.z].sort((a, b) => b - a);
      if (d[1] > 0.6) bad.push({ name: o.name || o.parent?.name, size: d.map((v) => +v.toFixed(1)), at: [Math.round(o.getWorldPosition(new g.THREE.Vector3()).x), Math.round(o.getWorldPosition(new g.THREE.Vector3()).z)] });
    });
    const named = (n) => { let k = 0; g.scene.traverse((o) => { if (o.name === n) k++; }); return k; };
    return { bad, graniteFaces: ['face0', 'face1', 'step'].map((k) => named(`cliff-${k}`)), den: named('gouger-den'), fork: named('fork-split-boulder'), junction: named('junction-moss-slab') };
  });
  check('B no box-shaped rocks (ledges dressed in #366 granite, no den block, scramble rocks, gym rigs all rough stone)', r.bad.length === 0 && r.graniteFaces.every((n) => n > 0) && r.den >= 3 && r.fork === 2 && r.junction === 1, r);
}
// steer: hold W towards each waypoint in turn, stepping the game's own simulation (sim.paused + sim.step(): the same
// physics, without drawing every frame - the software renderer is far too slow to walk a kilometre in real time).
// Stuck = moved under 1 m in 5 s of game time (then it hops and side-steps, and counts it).
const walk = (pts, { sprint = true, maxS = 900, reach = 2.5 } = {}) => page.evaluate(async ([pts, sprint, maxS, reach]) => {
  const g = __game, p = g.player, key = (code, down) => document.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
  const STEP = 1 / 60; let t = 0, i = 0, stuck = 0, mark = { x: p.position.x, z: p.position.z, t: 0 }, minY = Infinity, maxY = -Infinity, dist = 0, prev = { x: p.position.x, z: p.position.z };
  const trace = [];
  g.sim.paused = true; key('KeyW', true);
  while (i < pts.length && t < maxS) {
    for (let k = 0; k < 6; k++) { g.sim.step(); t += STEP; }
    const w = pts[i], d = Math.hypot(w.x - p.position.x, w.z - p.position.z);
    p.yaw = Math.atan2(-(w.x - p.position.x), -(w.z - p.position.z)); p.pitch = 0;
    key('ShiftLeft', sprint && p.stamina > 0.35 && !p.exhausted);
    dist += Math.hypot(p.position.x - prev.x, p.position.z - prev.z); prev = { x: p.position.x, z: p.position.z };
    minY = Math.min(minY, p.position.y); maxY = Math.max(maxY, p.position.y);
    if (t - mark.t > 5) {
      if (Math.hypot(p.position.x - mark.x, p.position.z - mark.z) < 1) {
        stuck++; trace.push({ stuckAt: [+p.position.x.toFixed(1), +p.position.z.toFixed(1)], wp: i, t: +t.toFixed(0) });
        key('Space', true); key('KeyA', true); for (let k = 0; k < 40; k++) g.sim.step(); key('Space', false); key('KeyA', false);
      }
      mark = { x: p.position.x, z: p.position.z, t };
    }
    if (d < reach) i++;
    if (!(i % 1) && (Math.round(t * 10) % 50 === 0)) await new Promise((r) => setTimeout(r, 0));
  }
  key('KeyW', false); key('ShiftLeft', false);
  for (let k = 0; k < 30; k++) g.sim.step();
  g.sim.paused = false;
  return { reached: i, of: pts.length, stuck, gameSeconds: Math.round(t), metres: Math.round(dist), at: [+p.position.x.toFixed(1), +p.position.z.toFixed(1)], minY: +minY.toFixed(1), maxY: +maxY.toFixed(1), trace };
}, [pts, sprint, maxS, reach]);
const lineN = (u) => page.evaluate((u) => __game.map.cliffs[1].line(u), u);
// C
if (only.includes('C')) {
  await page.evaluate(() => __game.gymTeleport('denGap'));
  await page.waitForTimeout(800);
  const start = await pos(), l = await lineN(-93);
  await page.screenshot({ path: `${out}/C-den-gap-foot.png` });
  const up = await walk([{ x: -93, z: l + 2 }, { x: -93, z: l - 14 }, { x: -106, z: l - 8 }, { x: -118, z: l - 6 }], { sprint: false, maxS: 120, reach: 1.5 });
  const top = await pos();
  const footY = await page.evaluate(([x, z]) => __game.map.heightAt(x, z), [-118, (await lineN(-118)) + 6]);
  await page.evaluate(() => { __game.player.yaw = Math.PI; __game.player.pitch = -0.25; });   // look back south, over the lip
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/C-on-the-ledge.png` });
  check('C up the den-gap ramp onto the north cliff ledge, standing on top', up.reached === up.of && up.stuck === 0 && top.y - footY > 4 && Math.abs(top.y - top.ground) < 0.3, { start, up, top, footBelowLip: +footY.toFixed(2), above: +(top.y - footY).toFixed(2) });
}
// D
if (only.includes('D')) {
  const l = await lineN(-120);
  await page.evaluate((l) => { const g = __game, p = g.player; p.position.set(-120, g.map.heightAt(-120, l + 6), l + 6); p.velocity.set(0, 0, 0); p.yaw = 0; p.pitch = 0.2; }, l);
  await page.waitForTimeout(500);
  const before = await pos();
  const r = await walk([{ x: -120, z: l - 10 }], { sprint: false, maxS: 5 });
  const after = await pos();
  await page.screenshot({ path: `${out}/D-at-the-face.png` });
  check('D the face stops you at its foot', after.z > l + 1.2 && after.y < before.y + 1.5, { line: +l.toFixed(1), before, after, r: { reached: r.reached } });
}
// E
if (only.includes('E')) {
  const route = await page.evaluate(() => {
    const t = __game.map.trails[0], end = t.findIndex((p) => p.x === 40 && p.z === -110);
    // on along the trail to where the north ridge game path crosses it, then that path west to the meadow (the trail's
    // rock walls are left at its openings, and the game paths are kept open)
    // #379 the paths wander now: follow the game path's own line from the crossing to the meadow, every 4 m
    const gp = __game.map.gamePaths, cross = gp.crossings(t)[2], m = gp.nearest(-20, -166), d = gp.delta(cross.s, m.s), path = [];
    for (let k = 4; k < Math.abs(d); k += 4) { const q = gp.at(cross.s + Math.sign(d) * k); path.push({ x: q.x, z: q.z }); }
    const trail = t.slice(1, end + 1).filter((p, i, a) => i % 2 === 0 || i === a.length - 1);
    return [...trail, { x: cross.x, z: cross.z }, ...path, { x: -20, z: -166 }];
  });
  // The walk is about the ground: the Gouger is sent off to the far corner, and a hunt ending is caught (not restarted).
  await page.evaluate(() => { const g = __game; g.gymGouger?.at(330, 330); window.__ended = [];
    if (g.huntFailure) g.huntFailure.onRestart = () => window.__ended.push('failure: ' + (g.huntFailure.reason?.textContent ?? ''));
    if (g.hunt) g.hunt.onRestart = () => window.__ended.push('hunt: ' + g.hunt.outcome); });
  await page.evaluate(() => __game.gymTeleport('car'));
  await page.evaluate(() => { const p = __game.player; p.position.set(-20, __game.map.heightAt(-20, 296), 296); });
  await page.waitForTimeout(800);
  const there = await walk(route, { maxS: 900 });
  await page.screenshot({ path: `${out}/E-meadow.png` });
  const back = await walk([...route.slice(0, -1).reverse(), { x: -20, z: 300 }].slice(1), { maxS: 900 });
  await page.screenshot({ path: `${out}/E-back-at-car.png` });
  const ended = await page.evaluate(() => window.__ended);
  check('E car -> meadow along the trail and back, never stuck', there.reached === there.of && back.reached === back.of && there.stuck + back.stuck === 0 && !ended.length, { there, back, ended });
}
check('no page errors', errors.length === 0, errors);
await browser.close(); server.kill();
process.exit(failed ? 1 : 0);
