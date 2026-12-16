// #435 Climbing squirrels sit flush on the trunks: the bark surface the climbers use (trunkSurface.js) lies on the
// real bark of every grown tree species and variant, turned, unevenly scaled and tilted as the map plants them, all the
// way round and from the foot to the top of their climb, and its normal points out into the air.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ data: new Uint8ClampedArray(4 * 128 * 128) })), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) };

const { OroTreeKit, SPECIES, GROWN, TREE_H } = await import('../src/art/oroTreeKit.js');
const { trunkSurface, barkArrays, sliceAt, surfaceAlong } = await import('../src/art/trunkSurface.js');
const kit = new OroTreeKit(1);

const inv = new THREE.Matrix4(), lp = new THREE.Vector3(), la = new THREE.Vector3();
/**
 * How far the point floats off the bark (m; < 0: tucked in): in the tree's own frame, its distance from the stem's
 * centre against the true outer bark along that ray (sliced from the triangles afresh).
 */
function floatGap(surf, key, m, h, p) {
  inv.copy(m).invert();
  lp.copy(p).applyMatrix4(inv); la.copy(surf.axis(h)).applyMatrix4(inv);
  const dx = lp.x - la.x, dz = lp.z - la.z, d = Math.hypot(dx, dz);
  const rt = surfaceAlong(sliceAt(barkArrays(kit, key), lp.y), la.x, la.z, dx / d, dz / d);
  return rt == null ? Infinity : (d - rt) * Math.hypot(m.elements[0], m.elements[1], m.elements[2]);
}

test('#435 every species: the climbing surface is on the bark, all round, foot to perch, and faces out', () => {
  let r = 7;
  const rand = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (const sp of SPECIES) for (let v = 0; v < 3; v++) {
    const key = `${sp}:${v}`, h = GROWN[sp][0] + rand() * (GROWN[sp][1] - GROWN[sp][0]), s = h / TREE_H[key];
    const m = new THREE.Matrix4().compose(new THREE.Vector3(3, 1.5, -2), new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 0.06 - 0.03, rand() * 6.28, rand() * 0.06 - 0.03, 'YXZ')),
      new THREE.Vector3(s * (0.88 + rand() * 0.24), s, s * (0.88 + rand() * 0.24)));
    const surf = trunkSurface(kit, key, m, TREE_H[key]);
    const top = Math.min(h * 0.6, 7, surf.climbTop);
    assert.ok(surf.climbTop > 1.8 && surf.climbFoot < 1.2, `${key}: a clean bole of only ${surf.climbTop.toFixed(1)} m`);   // #437 the foot sits above the root flare (beech's is highest)
    let worst = -Infinity, n = 0, out = 0;
    for (let y = Math.max(0.15, surf.climbFoot); y <= top; y += 0.3) for (let k = 0; k < 16; k++) {
      const res = surf.at(y, (k / 16) * Math.PI * 2), g = floatGap(surf, key, m, y, res.p);
      worst = Math.max(worst, g);
      const ax = surf.axis(y);
      if (res.n.x * (res.p.x - ax.x) + res.n.z * (res.p.z - ax.z) > 0) out++;
      assert.ok(Math.abs(res.n.length() - 1) < 1e-3 && Math.abs(res.up.dot(res.n)) < 0.35, `${key}: normal / up`);
      n++;
    }
    assert.ok(worst < 0.012, `${key}: a climbing point floats ${(worst * 100).toFixed(1)} cm off the bark`);
    assert.equal(out, n, `${key}: every normal faces out of the trunk`);
  }
});

test('#435 a squirrel up a tree lies on its bark, and the gym pin holds it there', async () => {
  const { buildWildlife, WILD: W } = await import('../src/art/oroWildlife.js');
  const key = 'whitePine:1', m = new THREE.Matrix4().compose(new THREE.Vector3(0, 0, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.02, 0.7, -0.02, 'YXZ')), new THREE.Vector3(0.9, 0.85, 0.95));
  const surf = trunkSurface(kit, key, m, TREE_H[key]), trunk = { x: surf.base.x, z: surf.base.z, y: 0, r: surf.radius(1), h: 18, surf };
  const scene = new THREE.Group(), w = buildWildlife(scene, [{ kind: 'squirrel', x: 1.5, z: 0, trunk }], { heightAt: () => 0, waterY: -5 }, () => 0.5);
  const sq = w.critters[0], player = { position: new THREE.Vector3(3, 0, 0), sprinting: false };
  for (let i = 0; i < 40; i++) w.update(0.05, player);   // bolts, reaches the trunk, climbs
  assert.equal(sq.state, 'climb');
  const belly = new THREE.Vector3(0, 0.035, 0).applyQuaternion(sq.o.quaternion).add(sq.o.position);   // the pale belly's underside
  const g = floatGap(surf, key, m, sq.h, belly);
  assert.ok(g < 0.012 && g > -0.02, `belly ${(g * 100).toFixed(1)} cm off the bark`);
  const up = new THREE.Vector3(0, 0, 1).applyQuaternion(sq.o.quaternion);
  assert.ok(up.y > 0.9, 'head up the trunk');
  W.pin = true;
  const h0 = sq.h, p0 = sq.o.position.clone();
  for (let i = 0; i < 20; i++) w.update(0.05, player);
  assert.equal(sq.h, h0); assert.ok(sq.o.position.distanceTo(p0) < 1e-9, 'pinned');
  W.pin = false;
});
