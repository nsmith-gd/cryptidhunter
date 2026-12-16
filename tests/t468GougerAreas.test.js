// #468 A new Gouger start area and new first signs every trip: the seed picks its area (ridges, meadow edge, den side,
// lake side) and its lead signs lie on the trail stretch nearest it; a read points at where it is now, the error shrinking
// as the sign is fresher, never away.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
const any = new Proxy(function () {}, { get: (t, k) => (k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, set: () => true });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => any, style: {}, addEventListener() {} }) };
const { buildOroMedonteMap, ORO } = await import('../src/maps/oroMedonte.js');
const { NavGrid } = await import('../src/nav/navGrid.js');
const { planAreaRoute, nearestOnLine, LEADS } = await import('../src/clues/leadSigns.js');
const { wedgeFor, angleDiff, headingOf, WEDGE } = await import('../src/clues/signWedge.js');
const { setSeed, stream } = await import('../src/core/rng.js');
const { PROFILES } = await import('../src/cryptids/profiles.js');

const map = buildOroMedonteMap(new THREE.Scene());
const P = PROFILES.gouger ?? Object.values(PROFILES).find((p) => p.id === 'gouger');
const grid = new NavGrid(map.colliders, { halfSize: ORO.half, agentRadius: P.radius, agentHeight: P.height });
const sample = (x, z, r) => grid.sample(x, z, r);
const LS = map.leadSigns;
const { areaIndexFor } = await import('../src/clues/leadSigns.js');
const plan = (seed) => { setSeed(seed); return planAreaRoute(LS.trails, LS.areas, stream('levelFlow'), sample, { ...LEADS, tail: LS.tail, vary: LS.vary, areaIndex: areaIndexFor(seed, LS.areas.length) }); };
// a fresh load re-rolls its seed off last trip's area (main.js does the same)
const freshSeed = (seed, last) => { for (let k = 0; k < 20 && last && LS.areas[areaIndexFor(seed, LS.areas.length)].name === last; k++) seed = (seed * 7 + 13 + k) % 1000000000 || 1; return seed; };
const firstSign = (p) => p.leads.reduce((a, b) => (b.s < a.s ? b : a));
const DEG = Math.PI / 180;

test('#468 Oro-Medonte has several start areas and every trail for its signs', () => {
  assert.ok(LS.areas.length >= 4); assert.ok(LS.trails.length >= 2);
});

test('#468 the same seed repeats the trip exactly', () => {
  for (const s of [1, 2, 99]) assert.deepEqual(JSON.stringify(plan(s)), JSON.stringify(plan(s)));
});

test('#468 two trips in a row: its area and the first sign move', () => {
  const plans = [];
  for (let i = 0; i < 12; i++) plans.push(plan(freshSeed(i + 1, plans[i - 1]?.area)));   // each load avoids last trip's area
  assert.ok(new Set(plans.map((p) => p.area)).size >= 4, 'at least 4 of the areas used in 12 trips');
  for (let i = 1; i < plans.length; i++) {
    const a = firstSign(plans[i - 1]), b = firstSign(plans[i]);
    const moved = Math.hypot(a.x - b.x, a.z - b.z) > 10, bedMoved = Math.hypot(plans[i].zone.x - plans[i - 1].zone.x, plans[i].zone.z - plans[i - 1].zone.z) > 10;
    assert.ok(moved && bedMoved, `trip ${i} -> ${i + 1}: first sign moved ${moved}, Gouger moved ${bedMoved}`);
  }
});

test('#468 its signs lie on the trail stretch nearest its bed, the last crossing (fresh) nearest it, and every point is walkable', () => {
  for (let s = 1; s <= 30; s++) {
    const p = plan(s), T = LS.trails[p.trail];
    const area = LS.areas.find((a) => a.name === p.area);
    assert.ok(Math.hypot(p.zone.x - area.x, p.zone.z - area.z) <= area.r + 6, 'its bed is in its area');
    for (const l of p.leads) assert.ok(nearestOnLine(T, l.x, l.z).d < 2.5, 'on the trail');
    const fresh = p.leads.find((l) => l.last), dBed = (l) => Math.hypot(l.x - p.zone.x, l.z - p.zone.z);
    assert.ok(fresh && p.leads.every((l) => dBed(fresh) <= dBed(l) + 1), 'the fresh one is the crossing nearest its bed');
    for (const v of p.via) assert.ok(grid.isWalkable(v.x, v.z), `walkable via (${v.x.toFixed(1)}, ${v.z.toFixed(1)})`);
    assert.ok(p.zone.fromTrail >= 25 && p.zone.fromTrail <= 140, `bed ${p.zone.fromTrail} m off the trail`);
  }
});

test('#468 a read points at where it is now, the error shrinking as the sign is fresher, never away', () => {
  const at = { x: 0, z: 0 }, ahead = { x: -20, z: 0 };   // the old walked line points west
  let worstFresh = 0, worstOld = 0;
  for (let id = 1; id < 400; id++) for (const target of [{ x: 30, z: 5 }, { x: -3, z: -40 }, { x: 10, z: 60 }]) {
    const b = headingOf(target.x, target.z);
    const fresh = wedgeFor({ id, at, ahead, target, fresh: 1 }), old = wedgeFor({ id, at, ahead, target, fresh: 0 });
    worstFresh = Math.max(worstFresh, angleDiff(fresh.heading, b) / DEG); worstOld = Math.max(worstOld, angleDiff(old.heading, b) / DEG);
    assert.ok(angleDiff(old.heading, b) < 90 * DEG && angleDiff(old.heading, b) + old.angle / 2 < 90 * DEG, 'never points away');
  }
  assert.ok(worstFresh <= WEDGE.aim.fresh + 1e-6, `fresh worst ${worstFresh}`);
  assert.ok(worstOld <= WEDGE.aim.old + 1e-6 && worstOld > worstFresh * 2, `old worst ${worstOld}`);
});

test('#468 following three reads in a row takes you closer each time', () => {
  // walk 25 m along each read's heading from a sign; the next sign is where you stop
  for (const id0 of [3, 17, 41]) {
    const target = { x: 80, z: -60 }; let p = { x: 0, z: 0 }, d0 = Math.hypot(target.x, target.z);
    for (let k = 0; k < 3; k++) {
      const w = wedgeFor({ id: id0 + k, at: p, ahead: { x: p.x + 1, z: p.z }, target, fresh: 0.3 * k });
      p = { x: p.x + Math.sin(w.heading) * 25, z: p.z + Math.cos(w.heading) * 25 };
      const d = Math.hypot(target.x - p.x, target.z - p.z);
      assert.ok(d < d0, `read ${k + 1}: ${d.toFixed(1)} < ${d0.toFixed(1)}`); d0 = d;
    }
  }
});
