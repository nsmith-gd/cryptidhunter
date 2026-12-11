// #390 The trailhead car: a modelled SUV within the old van's footprint, inside the look's vehicle budget, its lamps
// coming on at dusk; the hunt keeps the van's two collider boxes and the extraction ring exactly where they were.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

globalThis.document ??= {
  createElement: () => {
    const ctx = { fillStyle: '#000', fillRect() {} };
    return { width: 0, height: 0, getContext: () => ctx };
  },
};
const { buildTrailheadCar } = await import('../src/art/trailheadCar.js');

test('the car fits the old van footprint (x +-1.05, z -3.15..2.45) and stays in the vehicle budget', () => {
  const { group } = buildTrailheadCar();
  group.updateMatrixWorld(true);
  let tris = 0; const box = new THREE.Box3();
  group.traverse((o) => {
    if (!o.isMesh || o.parent?.name === 'car-night') return;
    const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    box.expandByObject(o);
  });
  assert.ok(tris >= 1500 && tris <= 4000, `triangles ${tris}`);
  assert.ok(box.min.x >= -1.25 && box.max.x <= 1.25, `width ${box.min.x}..${box.max.x}`);   // mirrors stand out a little
  assert.ok(box.min.z >= -3.15 && box.max.z <= 2.45, `length ${box.min.z}..${box.max.z}`);
  assert.ok(box.max.y < 2.15, `height ${box.max.y}`);
});

test('lamps and the dusk cones come on with setNight and go off by day', () => {
  const { group, setNight, beacon } = buildTrailheadCar();
  const night = group.getObjectByName('car-night'), head = group.getObjectByName('car-headlamp');
  setNight(0);
  assert.equal(night.visible, false);
  setNight(1);
  assert.equal(night.visible, true);
  assert.equal(head.material.color.getHexString(), new THREE.Color('#fff2c0').getHexString());
  assert.equal(beacon.children.length, 4);
});
