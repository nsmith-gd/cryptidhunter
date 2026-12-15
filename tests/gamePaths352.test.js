// #352 The Gouger's game paths on Oro-Medonte: the loop, its trail crossings (lead spots), the sign route, cliffs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORO_GAME, ORO_GAME_PATHS, ORO_TRAILS, ORO_LEAD_TRAIL, ORO_PATH_STEPS, cliffSegments, oroHeight } from '../src/maps/oroMedonte.js';
import { GamePaths } from '../src/maps/gamePaths.js';
import { planPathLeadRoute } from '../src/clues/leadSigns.js';

const cross = (a, b, c, d) => {
  const o = (p, q, r) => Math.sign((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
};

test('3-4 named game paths join into one closed loop', () => {
  assert.ok(ORO_GAME_PATHS.length >= 3 && ORO_GAME_PATHS.length <= 4);
  for (let i = 0; i < ORO_GAME_PATHS.length; i++) {
    const end = ORO_GAME_PATHS[i].pts.at(-1), next = ORO_GAME_PATHS[(i + 1) % ORO_GAME_PATHS.length].pts[0];
    assert.ok(Math.hypot(end.x - next.x, end.z - next.z) < 30, `${ORO_GAME_PATHS[i].name} runs on into the next`);
  }
  assert.ok(ORO_GAME.length > 900);
});

test('the paths never go through a cliff face: only through its gaps', () => {
  const L = ORO_GAME.loop;
  for (let i = 1; i <= L.length; i++) for (const s of cliffSegments()) assert.ok(!cross(L[i - 1], L[i % L.length], s.a, s.b), `at ${L[i - 1].x},${L[i - 1].z}`);
});

test('they go up and down the ridges (a real climb), past the middle, north and west ridges', () => {
  let lo = Infinity, hi = -Infinity;
  for (let s = 0; s < ORO_GAME.length; s += 4) { const p = ORO_GAME.at(s), y = oroHeight(p.x, p.z); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  assert.ok(hi - lo > 8, `${(hi - lo).toFixed(1)} m of rise`);
  const names = ORO_GAME_PATHS.map((p) => p.name).join(' ');
  for (const r of ['middle', 'north', 'west']) assert.match(names, new RegExp(r));
});

test('the loop crosses the hiking trail 3 times, spread along it', () => {
  const c = ORO_GAME.crossings(ORO_LEAD_TRAIL);   // #431 the leads' trail: car to the upper campsite (the tower spur crosses once more)
  assert.equal(c.length, 3);
  assert.equal(ORO_GAME.crossings(ORO_TRAILS[0]).length, 4);
  for (let i = 1; i < c.length; i++) assert.ok(c[i].trailS - c[i - 1].trailS > 40);
});

test('boulder steps sit on the paths: hop height or scramble height', () => {
  assert.ok(ORO_PATH_STEPS.length >= 4);
  for (const [s, h] of ORO_PATH_STEPS) { assert.ok(s >= 0 && s < ORO_GAME.length); assert.ok(h >= 0.6 && h <= 1.6); }
  assert.ok(ORO_PATH_STEPS.some(([, h]) => h <= 1) && ORO_PATH_STEPS.some(([, h]) => h > 1.2));
});

test('GamePaths: at / nearest / delta / wrap on a square', () => {
  const gp = new GamePaths([{ name: 'a', pts: [{ x: 0, z: 0 }, { x: 10, z: 0 }] }, { name: 'b', pts: [{ x: 10, z: 0 }, { x: 10, z: 10 }, { x: 0, z: 10 }] }]);
  assert.equal(gp.length, 40);
  assert.deepEqual([gp.at(15).x, gp.at(15).z], [10, 5]);
  assert.ok(Math.abs(gp.at(45).x - 5) < 1e-9);
  const n = gp.nearest(4, -2); assert.ok(Math.abs(n.s - 4) < 1e-9 && Math.abs(n.d - 2) < 1e-9);
  assert.equal(gp.delta(38, 2), 4);
  assert.equal(gp.pathAt(5), 'a'); assert.equal(gp.pathAt(25), 'b');
  assert.equal(gp.crossings([{ x: 5, z: -5 }, { x: 5, z: 15 }]).length, 2);
});

test('the sign route keeps to the paths, crosses the trail at every lead, and ends at a bed zone', () => {
  let seed = 11; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const zones = [{ name: 'den', x: -90, z: -275, r: 6 }, { name: 'meadow', x: -20, z: -170, r: 12 }];
  const plan = planPathLeadRoute(ORO_TRAILS[0], ORO_GAME, zones, rand);
  assert.equal(plan.leads.length, 3);
  assert.deepEqual(plan.leads.map((l) => l.kind).sort(), ['hair', 'print', 'scat']);
  const cr = ORO_GAME.crossings(ORO_TRAILS[0]);
  for (const l of plan.leads) assert.ok(cr.some((c) => Math.hypot(c.x - l.x, c.z - l.z) < 0.01), 'a lead at a crossing');
  assert.deepEqual(plan.via.filter((v) => v.lead != null).map((v) => v.lead).sort(), [0, 1, 2]);
  for (const v of plan.via) assert.ok(ORO_GAME.nearest(v.x, v.z).d < 1, 'every waypoint on a path');
  assert.ok(zones.includes(plan.zone));
  assert.ok(plan.via.some((v) => v.graze));
});
