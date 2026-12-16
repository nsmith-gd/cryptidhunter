// #436 The road behind the car: the gravel sideroad's cross-section cut into the ground (crowned gravel, ditches both
// sides, back into the ground), and the farm gate that stops you walking back out down it, ditches and verges included.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ data: new Uint8ClampedArray(4 * 128 * 128), width: 10 })), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) };

const { ORO_ROAD, ROAD_LEN, roadAt, roadPoint, onRoad, roadGate } = await import('../src/maps/oroRoad.js');
const { oroHeight, ORO } = await import('../src/maps/oroMedonte.js');
const { buildOroRoad } = await import('../src/art/oroRoadArt.js');

const across = (s, d) => { const p = roadPoint(s); return { x: p.x - p.dz * d, z: p.z + p.dx * d }; };

test('#436 the road is cut in: crowned gravel, a ditch each side half a metre down, then back up into the ground', () => {
  for (let s = 14; s < ROAD_LEN - 8; s += 7) {
    const c = across(s, 0), y0 = oroHeight(c.x, c.z);
    for (const sd of [-1, 1]) {
      const e = across(s, sd * ORO_ROAD.half), dch = across(s, sd * ORO_ROAD.ditch);
      const ye = oroHeight(e.x, e.z), yd = oroHeight(dch.x, dch.z);
      assert.ok(y0 > ye && y0 - ye < 0.1, `s ${s}: the crown stands ${(y0 - ye).toFixed(2)} m over the edge`);
      assert.ok(ye - yd > 0.4, `s ${s}: the ditch is ${(ye - yd).toFixed(2)} m under the road's edge`);
    }
    // a gentle grade: never steeper than 1 in 8 along the road
    const n = across(s + 2, 0);
    assert.ok(Math.abs(oroHeight(n.x, n.z) - y0) / 2 < 0.125, `s ${s}: the grade`);
  }
  // the pull-off under the car stays level (no ditch cut into it) and it all stays on the map
  const P = ORO_ROAD.pullOff;
  assert.ok(Math.abs(oroHeight(P.x + 3, P.z) - oroHeight(P.x - 3, P.z)) < 0.05, 'the pull-off is level');
  assert.ok(ORO_ROAD.pts.every((p) => Math.abs(p.x) < ORO.half && Math.abs(p.z) < ORO.half), 'the road stays inside the map');
  assert.ok(onRoad(across(20, 4).x, across(20, 4).z) && !onRoad(across(20, 12).x, across(20, 12).z), 'onRoad covers the ditches, not the woods');
  assert.equal(roadAt(0, 0), null);
});

test('#436 walking back down the road from the car: the gate stops you, on the gravel, in the ditches and along the fence', () => {
  const scene = new THREE.Group(), r = buildOroRoad(scene, { heightAt: oroHeight, meshHeight: oroHeight, trailStart: { x: -20, z: 300, dx: -0.18, dz: -0.98 } });
  const G = roadGate(), body = new THREE.Box3(), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const blockedAt = (d) => {   // walk out along the road at d off the centre line: where the body first meets a collider
    for (let s = 2; s < ROAD_LEN; s += 0.1) {
      const p = across(s, d), y = oroHeight(p.x, p.z);
      body.set(V(p.x - 0.3, y + 0.1, p.z - 0.3), V(p.x + 0.3, y + 1.7, p.z + 0.3));
      if (r.colliders.some((c) => c.intersectsBox(body))) return s;
    }
    return Infinity;
  };
  for (let d = -14; d <= 14; d += 1) {
    const s = blockedAt(d);
    assert.ok(s < ORO_ROAD.gate + 1.5, `${d} m off the centre line you get past the gate (stopped at ${s})`);
    if (Math.abs(d) <= ORO_ROAD.ditch) assert.ok(s > ORO_ROAD.gate - 3, `${d} m off: stopped short of the gate at ${s.toFixed(1)} (something else in the way)`);
  }
  const st = r.stops[0];
  assert.ok(Math.hypot(st.x - G.x, st.z - G.z) < 1.5 && st.msg === 'Nothing back that way but the drive home.', 'the line is said at the gate');
  // the gate is far enough back to read as the road going somewhere, near enough to find: 20-35 m behind the car
  const car = { x: -25, z: 304.2 };
  const dc = Math.hypot(G.x - car.x, G.z - car.z);
  assert.ok(dc > 20 && dc < 35, `the gate is ${dc.toFixed(1)} m from the car`);
});
