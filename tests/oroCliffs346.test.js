// #346 Bigger Oro-Medonte with cliff faces that funnel the walk.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORO, ORO_CLIFFS, ORO_BANK, ORO_TRAILS, cliffSegments, cliffBlocks, oroHeight } from '../src/maps/oroMedonte.js';
import { NavGrid } from '../src/nav/navGrid.js';
import { TERRAIN_INJURY } from '../src/survival/terrainInjury.js';

// The places (as the map lays them out).
const P = { car: { x: -20, z: 300 }, lowerCamp: { x: -120, z: 140 }, upperCamp: { x: 80, z: -210 }, den: { x: -90, z: -280 }, meadow: { x: -20, z: -170 }, shore: { x: 190, z: 14 } };
const cross = (a, b, c, d) => {   // do segments ab and cd intersect?
  const o = (p, q, r) => Math.sign((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
};
const blocks = (a, b) => cliffSegments().some((s) => cross(a, b, s.a, s.b));
const pathLen = (pts) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) : 0), 0);

test('the map is twice the size: about twice the walk from the car to the meadow', () => {
  assert.equal(ORO.half, 360);
  const d = Math.hypot(P.car.x - P.meadow.x, P.car.z - P.meadow.z);
  assert.ok(d >= 440, `car to meadow ${d.toFixed(0)} m (was 235)`);
});

test('3-4 cliff bands on the ridges, with gaps; they block the straight line car -> meadow and meadow -> den', () => {
  assert.ok(ORO_CLIFFS.length >= 3 && ORO_CLIFFS.length <= 4);
  assert.ok(ORO_CLIFFS.reduce((n, c) => n + c.gaps.length, 0) >= 2, 'a couple of gaps');
  assert.ok(blocks(P.car, P.meadow), 'a cliff stands across the beeline from the car to the meadow');
  assert.ok(blocks(P.meadow, P.den), 'and between the meadow and the den');
});

test('the trail and its fork never cross a cliff (they go through the gaps)', () => {
  assert.equal(ORO_TRAILS.length, 2, 'the trail and one fork');
  const fork = ORO_TRAILS[1][0];
  assert.ok(ORO_TRAILS[0].some((p) => p.x === fork.x && p.z === fork.z), 'the fork leaves from a point on the trail');
  for (const t of ORO_TRAILS) for (let i = 1; i < t.length; i++) assert.ok(!blocks(t[i - 1], t[i]), `trail leg ${i} (${t[i].x}, ${t[i].z}) clear of cliffs`);
  // The trail itself goes through the middle ridge's gap: from the lower campsite to the upper one.
  assert.ok(blocks(P.lowerCamp, P.upperCamp), 'the beeline between the campsites is cut by the middle ridge cliffs');
});

test('nav grid over the cliffs: car -> meadow and meadow -> den are walkable, but only the long way round', () => {
  const boxes = cliffBlocks().flatMap((c) => c.boxes);
  const g = new NavGrid(boxes, { halfSize: ORO.half, cellSize: 1, agentRadius: 0.45, agentHeight: 1.1 });
  for (const [a, b] of [['car', 'meadow'], ['meadow', 'den'], ['lowerCamp', 'upperCamp']]) {
    const path = g.findPath(P[a].x, P[a].z, P[b].x, P[b].z);
    assert.ok(path && path.length > 1, `${a} -> ${b} reachable`);
  }
  // The meadow -> den beeline is cut: the way round goes through a gap and is clearly longer.
  const md = g.findPath(P.meadow.x, P.meadow.z, P.den.x, P.den.z), beeline = Math.hypot(P.meadow.x - P.den.x, P.meadow.z - P.den.z);
  assert.ok(pathLen(md) > beeline * 1.05, `meadow -> den ${pathLen(md).toFixed(0)} m vs beeline ${beeline.toFixed(0)} m`);
});

test('cliffs are walls on walkable ground: standing at a cliff foot is never steep enough to sprain', () => {
  let worst = 0;
  for (const { a, b } of cliffSegments()) for (const t of [0, 0.5]) {
    const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, dx = b.z - a.z, dz = -(b.x - a.x), n = Math.hypot(dx, dz);
    for (const side of [-1, 1]) {
      const fx = x + (dx / n) * 3.5 * side, fz = z + (dz / n) * 3.5 * side;   // just off the face
      const s = Math.hypot(oroHeight(fx + 0.8, fz) - oroHeight(fx - 0.8, fz), oroHeight(fx, fz + 0.8) - oroHeight(fx, fz - 0.8)) / 1.6;
      worst = Math.max(worst, s);
    }
  }
  assert.ok(worst < TERRAIN_INJURY.steep, `steepest cliff-foot ground ${worst.toFixed(2)} < ${TERRAIN_INJURY.steep}`);
  // ...and the one known sprain spot (the rocky bank) is still steep.
  const z = (ORO_BANK.foot + ORO_BANK.top) / 2, s = Math.abs(oroHeight(ORO_BANK.x, z - 0.8) - oroHeight(ORO_BANK.x, z + 0.8)) / 1.6;
  assert.ok(s > TERRAIN_INJURY.steep, `bank slope ${s.toFixed(2)}`);
});

test('no cliff sits on a campsite, the car park, the den, the meadow or the shore', () => {
  for (const [k, p] of Object.entries(P)) {
    const d = Math.min(...cliffSegments().map(({ a, b }) => { const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / ((b.x - a.x) ** 2 + (b.z - a.z) ** 2))); return Math.hypot(p.x - (a.x + (b.x - a.x) * t), p.z - (a.z + (b.z - a.z) * t)); }));
    assert.ok(d > 20, `${k} is ${d.toFixed(0)} m from the nearest cliff`);
  }
});
