// #346 Bigger Oro-Medonte with cliff faces that funnel the walk.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORO, ORO_CLIFFS, ORO_BANK, ORO_TRAILS, ORO_ROCK_SLOPE, LEDGE, cliffSegments, cliffBlocks, oroHeight, faceProfile, needsHands } from '../src/maps/oroMedonte.js';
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
  // The meadow -> den beeline is cut: the way round goes through a gap or up a band's end ramp (#429: walkable ground,
  // no wall), never over a face that needs hands.
  const md = g.findPath(P.meadow.x, P.meadow.z, P.den.x, P.den.z), beeline = Math.hypot(P.meadow.x - P.den.x, P.meadow.z - P.den.z);
  assert.ok(pathLen(md) > beeline * 1.02, `meadow -> den ${pathLen(md).toFixed(0)} m vs beeline ${beeline.toFixed(0)} m`);
  for (let i = 1; i < md.length; i++) for (const sg of cliffSegments()) if (cross(md[i - 1], md[i], sg.a, sg.b)) {
    const m = { x: (sg.a.x + sg.b.x) / 2, z: (sg.a.z + sg.b.z) / 2 }, c = cliffBlocks().find((b) => Math.hypot(b.x - m.x, b.z - m.z) < 0.1);
    assert.ok(!needsHands(faceProfile(oroHeight, m.x, m.z, c.sides.nx, c.sides.nz, LEDGE.collide)), `the way round climbs a face at ${m.x.toFixed(0)},${m.z.toFixed(0)}`);
  }
});

// #359 The cliffs are ledges in the ground now: the face is steep, the ground at its foot and on its top is not (away
// from the gaps and band ends, where the face turns into the ramp you walk up, and the dips down to the rock steps).
const u = (c) => (c.cliff.axis === 'x' ? c.x : c.z);
const plain = (c) => ![[-Infinity, c.cliff.u[0]], [c.cliff.u[1], Infinity], ...c.cliff.gaps].some(([a, b]) => u(c) > a - LEDGE.blend - 2 && u(c) < b + LEDGE.blend + 2)
  && !(c.cliff.steps ?? []).some(([a, b]) => u(c) > a - LEDGE.stepBlend && u(c) < b + LEDGE.stepBlend);
const slope = (x, z) => Math.hypot(oroHeight(x + 0.8, z) - oroHeight(x - 0.8, z), oroHeight(x, z + 0.8) - oroHeight(x, z - 0.8)) / 1.6;
test('cliffs are ledges in walkable ground: the foot is never sprain-steep, the top is ground you can stand on', () => {
  let foot = 0, top = 0, face = Infinity, n = 0;
  for (const c of cliffBlocks().filter(plain)) {
    const { nx, nz } = c.sides;
    foot = Math.max(foot, slope(c.x - nx * 3.5, c.z - nz * 3.5));
    top = Math.max(top, slope(c.x + nx * 3.5, c.z + nz * 3.5));
    face = Math.min(face, (oroHeight(c.x + nx * 1.5, c.z + nz * 1.5) - oroHeight(c.x - nx * 1.5, c.z - nz * 1.5)) / 3);
    n++;
  }
  assert.ok(n > 60, `${n} plain stretches`);
  assert.ok(foot < TERRAIN_INJURY.steep, `steepest cliff-foot ground ${foot.toFixed(2)} < ${TERRAIN_INJURY.steep}`);
  assert.ok(top < ORO_ROCK_SLOPE + 0.1, `steepest ledge-top ground ${top.toFixed(2)}`);
  assert.ok(face > 0.9, `every face is steep rock (${face.toFixed(2)})`);
  // ...and the one known sprain spot (the rocky bank) is still steep.
  const z = (ORO_BANK.foot + ORO_BANK.top) / 2, s = Math.abs(oroHeight(ORO_BANK.x, z - 0.8) - oroHeight(ORO_BANK.x, z + 0.8)) / 1.6;
  assert.ok(s > TERRAIN_INJURY.steep, `bank slope ${s.toFixed(2)}`);
});

test('#359 the gaps are ramps up onto the ledge: walking up through a gap the slope stays under 0.45 (no rock), and it climbs 3 m+', () => {
  for (const c of ORO_CLIFFS) for (const [g0, g1] of c.gaps) {
    const um = (g0 + g1) / 2, at = (s) => (c.axis === 'x' ? { x: um, z: c.line(um) - s } : { x: c.line(um) - s, z: um });
    let prev = null, worst = 0;
    for (let s = -32; s <= 32; s += 0.5) { const p = at(s), h = oroHeight(p.x, p.z); if (prev !== null) worst = Math.max(worst, Math.abs(h - prev) / 0.5); prev = h; }
    const rise = oroHeight(at(25).x, at(25).z) - oroHeight(at(-25).x, at(-25).z);
    assert.ok(worst < 0.45, `${c.name} gap ${g0}..${g1}: steepest ${worst.toFixed(2)}`);
    assert.ok(rise > 3, `${c.name} gap ${g0}..${g1}: the ramp climbs ${rise.toFixed(1)} m onto the ledge`);
  }
});

test('no cliff sits on a campsite, the car park, the den, the meadow or the shore', () => {
  for (const [k, p] of Object.entries(P)) {
    const d = Math.min(...cliffSegments().map(({ a, b }) => { const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / ((b.x - a.x) ** 2 + (b.z - a.z) ** 2))); return Math.hypot(p.x - (a.x + (b.x - a.x) * t), p.z - (a.z + (b.z - a.z) * t)); }));
    assert.ok(d > 20, `${k} is ${d.toFixed(0)} m from the nearest cliff`);
  }
});
