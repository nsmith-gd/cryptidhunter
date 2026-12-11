// #350 Oro-Medonte's rocky trail: rock steps you can walk up, openings every 40-80 m, the collider grid. #391 sparse,
// bedded rocks (no walls or fields of piled boulders).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { layOroRocks, ORO_ROCKS, GroundMask } from '../src/maps/oroRocks.js';
import { ColliderGrid } from '../src/core/colliderGrid.js';
import { oroHeight, ORO_TRAILS, ORO_OVERLOOK } from '../src/maps/oroMedonte.js';
import { polylineLength, pointAtArc } from '../src/clues/leadSigns.js';
import { distToPolyline } from '../src/maps/forest.js';
import { ROCK_HEIGHT } from '../src/art/oroRockKit.js';

// A stand-in kit: records placements; colliders are a box round each piece (size by kind), steps a flat-topped box.
function fakeKit() {
  const placed = [];
  return {
    placed,
    add: (key, x, y, z, rot, s) => placed.push({ key, x, y, z, s }),
    collidersFor: (key, x, y, z, rot, s) => {
      if (key === 'stepStone:0') { const [w, t, d] = s, r = Math.max(w, d) / 2; return [new THREE.Box3(new THREE.Vector3(x - r, y, z - r), new THREE.Vector3(x + r, y + t, z + r))]; }
      const r = key.startsWith('rockBank') ? 2 : key === 'boulder:2' ? 1.6 : key.startsWith('edge') ? 0.25 : 0.9;
      return [new THREE.Box3(new THREE.Vector3(x - r, y - 0.3, z - r), new THREE.Vector3(x + r, y + r, z + r))];
    },
  };
}
let seed = 1; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const kit = fakeKit();
const keepOut = (x, z) => Math.abs(x) > 354 || Math.abs(z) > 354 || Math.hypot(x + 20, z - 300) < 22;
const R = layOroRocks({ kit, heightAt: oroHeight, trails: ORO_TRAILS, keepOut, addTree: () => {}, overlook: ORO_OVERLOOK, rand, half: 360 });

test('the trail climbs in rock steps you walk up: each rises at most 0.34 m from the one before', () => {
  assert.ok(R.steps.length > 40, `${R.steps.length} steps`);
  let worst = 0;
  for (let i = 1; i < R.steps.length; i++) {
    const a = R.steps[i - 1], b = R.steps[i];
    if (a.trail !== b.trail || b.s - a.s > a.d / 2 + b.d / 2 + 0.01) continue;   // a new run of steps
    worst = Math.max(worst, Math.abs(b.top - a.top));
  }
  assert.ok(worst <= ORO_ROCKS.stepMaxRise + 1e-6 && worst < 0.36, `worst rise ${worst.toFixed(3)} m (player step 0.36)`);
  assert.ok(R.colliders.filter((b) => b.step).length >= R.steps.length, 'every step is solid (and walkable for the nav grid)');
});

test('each side of the trail has an opening every 40-80 m past the car stretch', () => {
  for (const [ti, trail] of ORO_TRAILS.entries()) for (const side of [-1, 1]) {
    const s = R.openings.filter((o) => o.trail === ti && o.side === side).map((o) => o.s).sort((a, b) => a - b);
    for (let i = 1; i < s.length; i++) assert.ok(s[i] - s[i - 1] <= 80 + 1e-6 && s[i] - s[i - 1] >= 40 - 1e-6, `trail ${ti} side ${side}: gap ${(s[i] - s[i - 1]).toFixed(1)}`);
    if (polylineLength(trail) > 200) assert.ok(s.length >= 3, `trail ${ti} side ${side}: ${s.length} openings`);
  }
  assert.deepEqual([...new Set(R.openings.map((o) => o.type))].sort(), ['gully', 'hop', 'path']);
});

test('#391 no walls or fields of piled boulders: lone rocks and pairs, the first 100 m stay open woods', () => {
  const big = kit.placed.filter((p) => /^(rockBank|boulder|rootedBoulder|outcropShelf)/.test(p.key));
  const first = []; for (let s0 = 0; s0 <= 85; s0 += 5) first.push(pointAtArc(ORO_TRAILS[0], s0));   // the leads sit 12-92 m along
  const nearCar = big.filter((p) => distToPolyline(p.x, p.z, first) < 34);   // its route wanders up to 34 m off the trail there
  assert.ok(big.length > 30 && big.length < 400, `${big.length} boulders (was over 4000 in walls and fields)`);
  assert.equal(nearCar.length, 0, 'no rocks on the walk in from the car');
  const crowd = big.filter((p) => big.filter((q) => q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 8).length > 1);
  assert.equal(crowd.length, 0, `${crowd.length} boulders with two or more others within 8 m (a pile): ${JSON.stringify(crowd.map((p) => [p.key, +p.x.toFixed(1), +p.z.toFixed(1)]))}`);
  assert.ok(R.stats.wall > 5 && R.stats.field > 20 && R.overlook, JSON.stringify(R.stats));
});

test('#391 every rounded rock is sunk 20-40% of its height (more on a slope), so none sits on top of a hillside', () => {
  const rounded = kit.placed.filter((p) => ROCK_HEIGHT[p.key] && !Array.isArray(p.s));
  assert.ok(rounded.length > 100, `${rounded.length} rounded rocks`);
  for (const p of rounded) {
    const H = ROCK_HEIGHT[p.key] * p.s, sunk = oroHeight(p.x, p.z) - p.y;
    assert.ok(sunk >= 0.2 * H - 1e-6, `${p.key} at (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) sunk ${sunk.toFixed(2)} of ${H.toFixed(2)} m`);
  }
});

test('the ground mask marks rock and trail stone', () => {
  const m = new GroundMask(10);
  m.box(new THREE.Box3(new THREE.Vector3(1, 0, 1), new THREE.Vector3(3, 1, 3)), 1);
  m.disc(-5, -5, 1, 2);
  assert.equal(m.at(2, 2), 1); assert.equal(m.at(-5, -5), 2); assert.equal(m.at(0, -8), 0);
});

test('the collider grid returns exactly the boxes near a point, and picks up boxes added later', () => {
  const list = [];
  for (let i = 0; i < 2000; i++) { const x = rand() * 400 - 200, z = rand() * 400 - 200; list.push(new THREE.Box3(new THREE.Vector3(x, 0, z), new THREE.Vector3(x + 1 + rand() * 4, 2, z + 1 + rand() * 4))); }
  const g = new ColliderGrid(list);
  list.push(new THREE.Box3(new THREE.Vector3(10, 0, 10), new THREE.Vector3(11, 2, 11)));
  g.sync();
  for (let k = 0; k < 50; k++) {
    const x = rand() * 400 - 200, z = rand() * 400 - 200, r = 5;
    const want = list.filter((b) => b.max.x >= x - r && b.min.x <= x + r && b.max.z >= z - r && b.min.z <= z + r);
    const got = g.near(x, z, r);
    assert.equal(got.length, want.length);
    assert.ok(want.every((b) => got.includes(b)));
  }
  assert.ok(g.near(10.5, 10.5, 1).includes(list[list.length - 1]), 'a box added after the grid was built');
});
