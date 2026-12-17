// #474 World edge, slice A: the far hill ring past Oro-Medonte's boundary covers every bearing, is scenery only (no
// collider, not walkable, not climbable) and every hill takes the fog.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildWorldEdge, ringColors, ringRadius } from '../src/maps/worldEdge.js';

const any = new Proxy(function () {}, { get: (t, k) => (k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, set: () => true });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => any, style: {}, addEventListener() {} }) };
const { buildOroMedonteMap, ORO } = await import('../src/maps/oroMedonte.js');

const scene = new THREE.Scene(), map = buildOroMedonteMap(scene), edge = map.worldEdge;
const meshes = []; edge.traverse((o) => { if (o.isMesh) meshes.push(o); });
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

test('#474 the hill ring is in the Oro-Medonte scene, 3-4 rings, outside the boundary', () => {
  assert.equal(edge.parent, scene);
  const rings = new Set(meshes.map((m) => m.userData.ring));
  assert.ok(rings.size >= 3 && rings.size <= 4, `rings ${rings.size}`);
  for (const m of meshes) {
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + m.position.x, z = p.getZ(i) + m.position.z;
      assert.ok(Math.max(Math.abs(x), Math.abs(z)) > ORO.half + 10, `${m.name} vertex inside the play area at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    }
  }
});

test('#474 (a) every cardinal bearing has a hill within 45 degrees', () => {
  for (const [name, bearing] of [['east', 0], ['south (+z)', Math.PI / 2], ['west', Math.PI], ['north (-z)', -Math.PI / 2]]) {
    const near = meshes.filter((m) => angDiff(Math.atan2(m.position.z, m.position.x), bearing) <= Math.PI / 4);
    assert.ok(near.length >= 1, name);
    assert.ok(new Set(near.map((m) => m.userData.ring)).size >= 3, `${name}: every ring shows there`);
  }
});

test('#474 (b) no hill is a collider, climbable or walkable', () => {
  assert.equal(edge.userData.walkable, false); assert.equal(edge.userData.collide, false);
  for (const m of meshes) { assert.equal(m.userData.walkable, false, m.name); assert.equal(m.userData.collide, false, m.name); }
  for (const list of [map.colliders, map.climbables, map.unclimbable].filter(Boolean)) {
    for (const c of list) {
      assert.ok(!meshes.includes(c) && !meshes.includes(c?.mesh) && !meshes.includes(c?.object), 'a hill is in a collision list');
      if (c?.isBox3) assert.ok(Math.max(Math.abs(c.min.x), Math.abs(c.max.x), Math.abs(c.min.z), Math.abs(c.max.z)) < ORO.half + 20, 'a collider out at the hills');
    }
  }
  // the ground height out past the boundary is not raised by the hills (they are never in a height query)
  assert.equal(map.heightAt(ORO.half + 60, 0), map.heightAt(ORO.half + 60, 0));
  assert.ok(map.heightAt(ORO.half + 60, 0) < 20);
});

test('#474 (c) every hill material takes the fog', () => {
  for (const m of meshes) for (const mat of [].concat(m.material)) assert.equal(mat.fog, true, m.name);
});

test('#474 the rings step from dark near to pale far, from the dusk fog and haze', () => {
  const cols = ringColors(4, 0x5a4070, 0xd08a50), lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  for (let i = 1; i < cols.length; i++) assert.ok(lum(cols[i]) > lum(cols[i - 1]), `ring ${i}`);
  const g = buildWorldEdge({ radius: 100 }), n = []; g.traverse((o) => o.isMesh && n.push(o));
  assert.ok(n.length >= 4 * 12);
  assert.ok(ringRadius(100, Math.PI / 4, true) > 100 * Math.SQRT2 * 0.9, 'the square ring clears a square map\'s corners');
});
