import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PUDDLES, buildPuddles, puddleSpotsFrom, wetStreaks } from '../src/l01/puddles.js';

const scene = () => new THREE.Scene();

test('puddles: one instance per spot, the wet ring drawn past the waterline', () => {
  const s = scene();
  const p = buildPuddles(s, [{ x: 0, z: 0, rx: 1, rz: 0.5, rot: 0 }, { x: 10, z: 0, rx: 0.4, rz: 0.4 }], { rand: () => 0.5 });
  assert.equal(p.mesh.count, 2);
  assert.equal(s.getObjectByName('l01:puddles'), p.mesh);
  const m = new THREE.Matrix4(), pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  p.mesh.getMatrixAt(0, m); m.decompose(pos, q, sc);
  assert.ok(Math.abs(sc.x - PUDDLES.ring) < 1e-6 && Math.abs(sc.z - 0.5 * PUDDLES.ring) < 1e-6);
});

test('puddles: inside() is the water, not the wet ring', () => {
  const p = buildPuddles(scene(), [{ x: 2, z: 3, rx: 1, rz: 0.5, rot: 0 }], { rand: () => 0.5 });
  assert.equal(p.inside(2, 3), 0);
  assert.equal(p.inside(2.9, 3), 0);
  assert.equal(p.inside(2, 3.7), -1);   // past rz: wet floor, dry feet
  assert.equal(p.inside(3.3, 3), -1);
});

test('puddles: splashes fill the ripple slots in turn; drips come on their own', () => {
  const p = buildPuddles(scene(), [{ x: 0, z: 0, rx: 1, rz: 1 }], { rand: () => 0 });
  const R = p.mesh.material.uniforms.uRipples.value;
  p.splash(0.1, 0.2, 1);
  assert.deepEqual([R[0].x, R[0].y, R[0].w], [0.1, 0.2, 1]);
  p.update(PUDDLES.dripGap[0] + 0.01, {});
  assert.ok(R[1].w > 0, 'a drip landed');
});

test('puddles: tuning sets the shader', () => {
  const p = buildPuddles(scene(), [{ x: 0, z: 0, rx: 1, rz: 1 }]);
  p.set({ wetness: 0.3, reflect: 1.7, ripple: 0 });
  const U = p.mesh.material.uniforms;
  assert.deepEqual([U.uWet.value, U.uReflect.value, U.uRipple.value], [0.3, 1.7, 0]);
});

test('puddles: the nearest lights to the camera are mirrored, at most maxLights', () => {
  const p = buildPuddles(scene(), [{ x: 0, z: 0, rx: 1, rz: 1 }]);
  const cam = new THREE.PerspectiveCamera(); cam.position.set(0, 1.6, 0); cam.updateMatrixWorld();
  const lights = Array.from({ length: 12 }, (_, i) => ({ position: new THREE.Vector3(i * 5, 2, 0), color: 0xffffff }));
  p.update(0.016, { camera: cam, lights });
  const U = p.mesh.material.uniforms;
  assert.equal(U.uLightN.value, PUDDLES.maxLights);
  assert.equal(U.uLights.value[0].x, 0);
});

test('puddle spots come from the dressing, the old discs hidden', () => {
  const s = scene();
  const old = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 10), new THREE.MeshBasicMaterial(), 1); old.name = 'sewer:puddle';
  old.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(4, 0.006, 5), new THREE.Quaternion(), new THREE.Vector3(1.2, 1, 0.7)));
  s.add(old);
  const src = new THREE.Mesh(new THREE.CircleGeometry(0.35, 12)); src.name = 'water:standpipe-puddle'; src.position.set(1, 0.012, 1); s.add(src);
  const spots = puddleSpotsFrom(s, { extraMeshes: [src] });
  assert.equal(spots.length, 2);
  assert.ok(Math.abs(spots[0].x - 4) < 1e-6 && Math.abs(spots[0].rx - 1.2) < 1e-6 && Math.abs(spots[0].rz - 0.7) < 1e-6);
  assert.equal(spots[1].source, 'water:standpipe-puddle');
  assert.equal(old.visible, false); assert.equal(src.visible, false);
});

test('wet streaks: a wall plane (no canvas in node)', () => {
  const m = wetStreaks(1.6);
  assert.equal(m.name, 'water:wet-streaks');
  assert.ok(Math.abs(m.geometry.parameters.height - 1.6) < 0.05);
});
