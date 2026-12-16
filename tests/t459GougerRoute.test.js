// #459 The Gouger's per-trip route: which game path it set out on, where it started, which way round it walked and where
// it crossed the hiking trail all come from the run seed; the same seed repeats it, and every point is valid on the
// fixed terrain (walkable on its nav grid, out of the lake, the crossings on the trail).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
const any = new Proxy(function () {}, { get: (t, k) => (k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, set: () => true });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => any, style: {}, addEventListener() {} }) };
const { buildOroMedonteMap, ORO, ORO_GAME, ORO_LEAD_TRAIL } = await import('../src/maps/oroMedonte.js');
const { NavGrid } = await import('../src/nav/navGrid.js');
const { lakeSD } = await import('../src/maps/oroWater.js');
const { planPathLeadRoute, LEADS, VARY } = await import('../src/clues/leadSigns.js');
const { distToPolyline } = await import('../src/maps/forest.js');
const { setSeed, stream } = await import('../src/core/rng.js');
const { PROFILES } = await import('../src/cryptids/profiles.js');

const map = buildOroMedonteMap(new THREE.Scene());
const P = PROFILES.gouger ?? Object.values(PROFILES).find((p) => p.id === 'gouger');
const grid = new NavGrid(map.colliders, { halfSize: ORO.half, agentRadius: P.radius, agentHeight: P.height });
const sample = (x, z, r) => grid.sample(x, z, r);
const LS = map.leadSigns, zones = map.spawnZones.gouger;
const plan = (seed) => { setSeed(seed); return planPathLeadRoute(LS.trail, LS.gamePaths, zones, stream('levelFlow'), sample, { ...LEADS, tail: LS.tail, vary: LS.vary }); };
const key = (p) => JSON.stringify({ s: p.start, z: p.zone, l: p.leads.map((l) => [l.x, l.z, l.kind]) });

test('#459 Oro-Medonte asks for a per-trip route', () => { assert.ok(LS.vary); });

test('#459 the same seed repeats the route exactly', () => {
  for (const s of [1, 2, 777]) assert.equal(key(plan(s)), key(plan(s)));
});

test('#459 different seeds start it in different places, on different paths and both ways round', () => {
  const plans = Array.from({ length: 12 }, (_, i) => plan(i + 1));
  const starts = new Set(plans.map((p) => `${Math.round(p.start.x)},${Math.round(p.start.z)}`));
  assert.ok(starts.size >= 11, `${starts.size} distinct starts of 12`);
  assert.ok(new Set(plans.map((p) => p.start.path)).size >= 3, 'starts on at least 3 of the game paths');
  assert.ok(new Set(plans.map((p) => p.dir)).size === 2, 'both ways round the loop');
  const beds = new Set(plans.map((p) => `${Math.round(p.zone.x / 5)},${Math.round(p.zone.z / 5)}`));
  assert.ok(beds.size >= 6, `${beds.size} distinct beds`);
  assert.notEqual(key(plan(1)), key(plan(2)));
  // where it crosses the trail moves too
  const cs = plans.map((p) => p.leads[0].s), spread = Math.max(...cs) - Math.min(...cs);
  assert.ok(new Set(cs.map((v) => v.toFixed(1))).size >= 10 && spread > 100, `first-sign spread ${spread.toFixed(0)} m up the trail`);
});

test('#459 every point of the route is valid on the fixed terrain', () => {
  for (let s = 1; s <= 8; s++) {
    const p = plan(s);
    for (const v of [...p.via, p.zone]) {
      assert.ok(grid.isWalkable(v.x, v.z), `seed ${s}: ${v.x.toFixed(1)},${v.z.toFixed(1)} walkable`);
      assert.ok(lakeSD(v.x, v.z) > 0, `seed ${s}: out of the lake`);
      assert.ok(Math.abs(v.x) < ORO.half && Math.abs(v.z) < ORO.half);
    }
    for (const l of p.leads) {
      assert.ok(distToPolyline(l.x, l.z, LS.trail) < 2.5, `seed ${s}: lead on the trail`);
      const sh = Math.abs(l.shift); assert.ok(sh >= VARY.shift[0] - 1e-9 && sh <= VARY.shift[1] + 1e-9);
      assert.ok(Math.hypot(l.x - l.cross.x, l.z - l.cross.z) < VARY.shift[1] + 3, 'near the path crossing');
    }
    assert.ok(ORO_GAME.nearest(p.start.x, p.start.z).d < 3, 'it set out on a game path');
    assert.equal(p.via.filter((v) => v.lead != null).at(-1).lead, p.leads.findIndex((l) => l.last), 'the sign marked last is the one it crossed last');
    assert.equal(p.leads.filter((l) => l.last).length, 1);
    assert.ok(p.leads.length >= 1 && p.leads.length <= 3);
    const lastL = p.leads.find((l) => l.last), tailM = Math.hypot(p.zone.x - lastL.x, p.zone.z - lastL.z);
    assert.ok(tailM < 155, `seed ${s}: its bed ${tailM.toFixed(0)} m from the sign it crossed last`);
    assert.ok(p.metres < 1850, `seed ${s}: ${p.metres} m fits the fast-forward`);
    const a = grid.sample(p.start.x, p.start.z, 2), b = grid.sample(p.zone.x, p.zone.z, 3);
    if (s <= 3) assert.ok(grid.findPath(p.via[0].x, p.via[0].z, p.via[8].x, p.via[8].z)?.length > 1, 'it can walk off from its start');
    assert.ok(a && b);
  }
});

test('#459 the lead signs are placed from the seed along its route: the first sign differs between seeds', () => {
  const plans = Array.from({ length: 10 }, (_, i) => plan(i + 1));
  const first = (p) => p.leads[0];   // the first sign a hiker comes to, walking up from the car
  const f1 = first(plan(1)), f2 = first(plan(2));
  assert.ok(Math.hypot(f1.x - f2.x, f1.z - f2.z) > 1 || f1.kind !== f2.kind, 'seed 1 and seed 2 first signs differ');
  const firsts = plans.map((p) => `${first(p).x.toFixed(1)},${first(p).z.toFixed(1)}`);
  assert.equal(new Set(firsts).size, 10, 'ten seeds, ten first-sign spots');
  assert.ok(new Set(plans.map((p) => first(p).kind)).size >= 2, 'its kind varies too');
  assert.deepEqual(first(plan(5)), first(plan(5)), 'same seed, same first sign');
  for (const p of plans) for (const l of p.leads) {
    assert.ok(distToPolyline(l.x, l.z, LS.trail) <= VARY.tread + 0.01, 'on the tread');
    assert.ok(l.route && Math.abs(Math.hypot(l.route.dx, l.route.dz) - 1) < 1e-6, 'it knows the line it crossed on');
    assert.ok(Math.abs(l.off) <= VARY.signOff);
    const v = p.via.find((w) => w.lead === p.leads.indexOf(l));
    assert.ok(v && v.x === l.x && v.z === l.z, 'the sign is a waypoint of its walk');
  }
});

test('director: the first sign can be any of the trail crossings, picked evenly', () => {
  const n = 60, byCross = new Map();
  for (let i = 1; i <= n; i++) { const f = plan(i).leads[0]; const k = `${Math.round(f.cross.x)},${Math.round(f.cross.z)}`; byCross.set(k, (byCross.get(k) ?? 0) + 1); }
  assert.equal(byCross.size, ORO_GAME.crossings(LS.trail).length, [...byCross].join(' '));
  for (const [k, c] of byCross) assert.ok(c >= n / 6, `${k}: ${c} of ${n}`);
});
