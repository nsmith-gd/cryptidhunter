// #479 Lead signs a trail walker can't miss: lead 1 25-45 m from the car on every trip, the other two inside the stretch
// everyone walks, every one on the tread; seeded and moving every trip; a trampled patch ~1.5 m across; within 5 m and
// roughly facing it the prompt says something disturbed the ground here.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
const any = new Proxy(function () {}, { get: (t, k) => (k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, set: () => true });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => any, style: {}, addEventListener() {} }) };
globalThis.addEventListener ??= () => {};
const { buildOroMedonteMap, ORO } = await import('../src/maps/oroMedonte.js');
const { NavGrid } = await import('../src/nav/navGrid.js');
const { planAreaRoute, nearestOnLine, polylineLength, layLead, LEADS, EARLY, areaIndexFor, stepRuns, clearOfRuns } = await import('../src/clues/leadSigns.js');
const { setSeed, stream } = await import('../src/core/rng.js');
const { PROFILES } = await import('../src/cryptids/profiles.js');
const { trampledPatch } = await import('../src/clues/clueTypes.js');
const { ClueFinder, LEAD_NOTICE } = await import('../src/journal/clueFinder.js');

const map = buildOroMedonteMap(new THREE.Scene());
const P = PROFILES.gouger ?? Object.values(PROFILES).find((p) => p.id === 'gouger');
const grid = new NavGrid(map.colliders, { halfSize: ORO.half, agentRadius: P.radius, agentHeight: P.height });
const LS = map.leadSigns, main = LS.trails[0];
const plan = (seed) => { setSeed(seed); return planAreaRoute(LS.trails, LS.areas, stream('levelFlow'), (x, z, r) => grid.sample(x, z, r), { ...LEADS, tail: LS.tail, vary: LS.vary, early: LS.early, areaIndex: areaIndexFor(seed, LS.areas.length) }); };
const seeds = Array.from({ length: 24 }, (_, i) => i * 7919 + 3);

test('#479 Oro-Medonte asks for early leads, and the walked stretch ends before the first fork', () => {
  assert.ok(LS.early);
  const fork = Math.min(...LS.trails.slice(1).map((t) => nearestOnLine(main, t[0].x, t[0].z).s));
  assert.ok(EARLY.walk < fork, `walk ${EARLY.walk} < fork ${Math.round(fork)}`);
});

test('#479 on every trip: lead 1 25-45 m from the car, all three inside the walked stretch, on the tread, the fresh one last', () => {
  for (const s of seeds) {
    const p = plan(s), by = [...p.leads].sort((a, b) => a.s - b.s);
    assert.equal(p.leads.length, 3);
    assert.ok(by[0].s >= 25 && by[0].s <= 45, `seed ${s}: lead 1 at ${by[0].s.toFixed(1)} m`);
    for (const l of p.leads) {
      assert.ok(l.s <= EARLY.walk + 1e-6, `seed ${s}: ${l.s.toFixed(0)} m inside the walked stretch`);
      assert.equal(l.trail, 0, 'on the main trail');
      assert.ok(!LS.early.avoid.some(([a, b]) => l.s > a && l.s < b), `seed ${s}: ${l.s.toFixed(0)} m is clear of the rock staircases`);
      assert.ok(nearestOnLine(main, l.x, l.z).d <= EARLY.tread + 1e-6, `seed ${s}: on the tread (${nearestOnLine(main, l.x, l.z).d.toFixed(2)} m off)`);
    }
    for (let i = 1; i < 3; i++) assert.ok(by[i].s - by[i - 1].s >= EARLY.gap - 1e-6, 'spread out');
    assert.ok(by[2].last, 'the fresh crossing is the furthest up');
    for (const v of p.via) assert.ok(grid.isWalkable(v.x, v.z) || p.leads.some((l) => l.x === v.x && l.z === v.z), 'its walk is walkable');
  }
});

test('#479 the same seed repeats the trip; consecutive trips move the leads', () => {
  assert.equal(JSON.stringify(plan(42)), JSON.stringify(plan(42)));
  for (let i = 1; i < seeds.length; i++) {
    const a = plan(seeds[i - 1]).leads, b = plan(seeds[i]).leads;
    assert.ok(a.some((l, k) => Math.abs(l.s - b[k].s) > 2), `trip ${i}: leads moved`);
  }
});

test('#479 the trampled patch is about 1.5 m across', () => {
  const g = trampledPatch(() => 0.5); g.geometry.computeBoundingBox();
  const b = g.geometry.boundingBox, w = b.max.x - b.min.x, d = b.max.z - b.min.z;
  assert.ok(w >= 1.3 && w <= 1.9 && d >= 1.3 && d <= 1.9, `${w.toFixed(2)} x ${d.toFixed(2)}`);
});

test('#479 a hair lead stands at the tread edge with its patch centred on it', () => {
  const spawned = [];
  const trail = { spec: {}, spawn: (type, o) => { spawned.push({ type, ...o }); return o; } };
  layLead(trail, { kind: 'hair', x: 0, z: 0, dx: 1, dz: 0, edge: EARLY.hairEdge }, 0);
  const h = spawned[0];
  assert.ok(Math.abs(Math.hypot(h.position.x, h.position.z) - EARLY.hairEdge) < 1e-6);
  assert.deepEqual([h.data.toTrail.x, h.data.toTrail.z].map(Math.abs), [0, 0]);
});

test('#479 within 5 m and roughly facing a lead: "Something disturbed the ground here"; not behind you, not once read', () => {
  const cam = new THREE.PerspectiveCamera(); cam.position.set(0, 1.6, 0); cam.lookAt(0, 1.2, -10);
  const lead = { x: 0, y: 0, z: -4.5, data: { lead: true }, object: { visible: true } };
  const cf = new ClueFinder(cam, { clues: [lead] }, {}, {});
  cf.update(); assert.equal(cf.disturbed, lead); assert.equal(LEAD_NOTICE.text, 'Something disturbed the ground here');
  lead.z = -5.5; cf.update(); assert.equal(cf.disturbed, null, 'too far');
  lead.z = 4; cf.update(); assert.equal(cf.disturbed, null, 'behind you');
  lead.z = -3; lead.x = -1; cf.update(); assert.equal(cf.disturbed, lead, 'a little to the side');
  lead.read = true; cf.update(); assert.equal(cf.disturbed, null);
});

test('#479 leads keep off the rock staircases (a sign just over one is hidden from below it)', () => {
  assert.deepEqual(stepRuns([{ trail: 0, s: 38 }, { trail: 0, s: 41 }, { trail: 1, s: 90 }, { trail: 0, s: 236 }]), [[36, 51], [234, 246]]);
  assert.equal(clearOfRuns(40, 25, 45, [[36, 51]]), 36);
  assert.equal(clearOfRuns(30, 25, 45, [[36, 51]]), 30);
  assert.ok(LS.early.avoid.length > 3, 'Oro has staircases on its main trail');
});
