// #454 Thicker woods: dense stands fill part of the deep woods, while the trail corridor, the meadow, the clearings and
// the lake shore keep their open planting, and every landmark is still reachable on foot through the new trunks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const any = new Proxy(function () {}, { get: (t, k) => (k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, set: () => true });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => any, style: {}, addEventListener() {} }) };
const { buildOroMedonteMap, ORO, clearingAt } = await import('../src/maps/oroMedonte.js');
const { distToPolyline } = await import('../src/maps/forest.js');
const { NavGrid } = await import('../src/nav/navGrid.js');
const { lakeSD } = await import('../src/maps/oroWater.js');
const map = buildOroMedonteMap(new THREE.Scene());
const trees = ORO.liveTrees();
const onTrail = (x, z, w) => map.trails.some((t) => distToPolyline(x, z, t) < w);
const P = Object.fromEntries(map.places.map((p) => [p.id, p]));

test('#454 dense stands: thousands of new trees with an understory and deadfall, packed tighter than the old woods', () => {
  const D = ORO.denseStands;
  assert.ok(D.trees > 2500, `stand trees ${D.trees}`);
  assert.ok(D.saplings > D.trees, `saplings ${D.saplings}`);
  assert.ok(D.shrubs > 200 && D.logs > 20, `shrubs ${D.shrubs}, logs ${D.logs}`);
  // inside the stands, about one trunk every 16-22 m2 (the old woods: one every ~49 m2)
  let inS = 0, area = 0;
  for (let x = -300; x < 300; x += 4) for (let z = -300; z < 300; z += 4) if (ORO.inStand(x, z)) area += 16;
  for (const t of trees) if (ORO.inStand(t.x, t.z)) inS++;
  const per = area / inS;
  assert.ok(per > 10 && per < 26, `one trunk per ${per.toFixed(1)} m2 in the stands`);
});

test('#454 the trail corridor, meadow, clearings and lake shore keep their open planting', () => {
  for (let x = -340; x < 340; x += 3) for (let z = -340; z < 340; z += 3) {
    if (!ORO.inStand(x, z)) continue;
    assert.ok(!onTrail(x, z, 13), `stand on the trail corridor at ${x},${z}`);
    assert.ok(lakeSD(x, z) > 15, `stand on the shore at ${x},${z}`);
    assert.ok(!(clearingAt(x, z, 12) > 0), `stand in a clearing at ${x},${z}`);
    assert.ok(Math.hypot(x - P.meadow.x, z - P.meadow.z) > 39, `stand in the meadow at ${x},${z}`);
  }
});

test('#454 every landmark is still reachable on foot from the car through the thicker woods', () => {
  const g = new NavGrid(map.colliders, { halfSize: ORO.half, cellSize: 1, agentRadius: 0.4, agentHeight: 1.1 });
  for (const id of ['lowerCamp', 'upperCamp', 'meadow', 'den', 'shore']) {
    const a = g.sample(P.car.x, P.car.z, 6), b = g.sample(P[id].x, P[id].z, 8);
    const path = a && b && g.findPath(a.x, a.z, b.x, b.z);
    assert.ok(path && path.length > 1, `car -> ${id} reachable`);
  }
  // and the stands themselves can be walked into: points deep in them, well off the trail
  let n = 0;
  for (let x = -300; x < 300 && n < 8; x += 37) for (let z = -300; z < 300 && n < 8; z += 41) {
    if (!ORO.inStand(x, z) || onTrail(x, z, 30)) continue;
    const a = g.sample(P.car.x, P.car.z, 6), b = g.sample(x, z, 3);
    if (!b) continue;
    assert.ok(g.findPath(a.x, a.z, b.x, b.z)?.length > 1, `into the stand at ${x},${z}`); n++;
  }
  assert.ok(n >= 6, `checked ${n} stand points`);
});
