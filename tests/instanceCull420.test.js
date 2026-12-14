// #420 The instanced kits draw only what can be seen: a render-only twin holds the instances within range and in view;
// the source keeps them all (raycasts and the gym read it), and hidden (zero-scaled) instances stay hidden.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { InstanceCull, CULL } from '../src/render/instanceCull.js';

test('twin holds only near instances and those ahead; the source is untouched', () => {
  const scene = new THREE.Scene(), g = new THREE.Group(); g.name = 'forest-kit'; scene.add(g);
  const pts = [[0, -10], [0, -100], [0, 100], [0, -300], [100, 0], [0, 30], [5, -60]];
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), pts.length + 1);
  const m = new THREE.Matrix4();
  pts.forEach(([x, z], i) => im.setMatrixAt(i, m.makeTranslation(x, 0, z)));
  im.setMatrixAt(pts.length, new THREE.Matrix4().makeScale(0, 0, 0).setPosition(0, 0, -5));   // hidden by the gym
  g.add(im);
  const cam = new THREE.PerspectiveCamera(); cam.position.set(0, 1.6, 0); cam.lookAt(0, 1.6, -1); scene.add(cam); scene.updateMatrixWorld(true);
  const cull = new InstanceCull(cam), twin = cull.add(im, 200);
  cull.update(true);
  const kept = []; for (let i = 0; i < twin.count; i++) { twin.getMatrixAt(i, m); kept.push([Math.round(m.elements[12]), Math.round(m.elements[14])]); }
  assert.deepEqual(kept, [[0, -10], [0, -100], [0, 30], [5, -60]]);   // behind within CULL.near stays (shadows); far and behind go
  assert.equal(im.count, pts.length + 1); assert.equal(im.visible, false); assert.equal(twin.visible, true);
  cull.setEnabled(false); assert.equal(im.visible, true); assert.equal(twin.visible, false); cull.setEnabled(true);
  assert.ok(CULL.near >= 30);
});
