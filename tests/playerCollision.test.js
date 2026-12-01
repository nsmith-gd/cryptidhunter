// Pushing against walls, corners, low ledges and posts keeps the camera stable (#117).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Player } from '../src/player.js';

const DT = 1 / 60;
const box = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
function rig(colliders, { x = 0, z = 0, yaw = 0 } = {}) {
  const keys = new Set();
  const input = { keys, down: (...c) => c.some((k) => keys.has(k)), consumeMouse: () => [0, 0] };
  const camera = new THREE.PerspectiveCamera();
  const p = new Player(camera, input, colliders);
  p.position.set(x, 0, z); p.yaw = yaw;
  return { p, camera, keys };
}
// Run n steps; return the biggest single-step camera move and the camera path.
function run({ p, camera }, n) {
  p.update(0);   // place the camera at the eye first
  let maxJump = 0, prev = camera.position.clone();
  const path = [];
  for (let i = 0; i < n; i++) {
    p.update(DT);
    maxJump = Math.max(maxJump, camera.position.distanceTo(prev));
    path.push(camera.position.clone()); prev = camera.position.clone();
  }
  return { maxJump, path };
}
const walkStep = 6.0 * DT * 1.05;   // the most a camera should move in one step (a sprint stride)

test('walking straight into a wall: the camera stops and stays perfectly still (no shudder)', () => {
  const r = rig([box(-5, 0, -2.5, 5, 3, -2)]);   // wall 2 m ahead (-z is forward)
  r.keys.add('KeyW');
  const { maxJump, path } = run(r, 240);
  assert.ok(maxJump <= walkStep, `largest step ${maxJump}`);
  const tail = path.slice(-120);
  const spread = Math.max(...tail.map((v) => v.distanceTo(tail[0])));
  assert.ok(spread < 1e-6, `still against the wall (spread ${spread})`);
});

test('sprinting diagonally into a corner, and sliding along a wall: no snaps', () => {
  const r = rig([box(-5, 0, -2.5, 5, 3, -2), box(1.5, 0, -5, 2, 3, 5)]);
  r.keys.add('KeyW'); r.keys.add('KeyD'); r.keys.add('ShiftLeft');
  const { maxJump, path } = run(r, 240);
  assert.ok(maxJump <= walkStep, `largest step ${maxJump}`);
  const tail = path.slice(-60);
  assert.ok(Math.max(...tail.map((v) => v.distanceTo(tail[0]))) < 1e-6, 'wedged in the corner, still');
});

test('walking into a low ledge (step-up): the eye rises smoothly, never a sudden snap', () => {
  const r = rig([box(-5, 0, -40, 5, 0.34, -2)]);   // a 34 cm kerb (a long one: you stay on it)
  r.keys.add('KeyW'); r.p.update(0);
  let maxRise = 0, prevY = r.camera.position.y;
  for (let i = 0; i < 180; i++) { r.p.update(DT); maxRise = Math.max(maxRise, Math.abs(r.camera.position.y - prevY)); prevY = r.camera.position.y; }
  assert.ok(r.p.position.y > 0.33, 'stepped up onto it');
  assert.ok(maxRise < 0.1, `eye moved at most ${maxRise} m in one step`);
});

test('already overlapping a post (spawned or crouched into it): moving never shoves you across it', () => {
  const r = rig([box(-0.2, 0, -0.2, 0.2, 3, 0.2)], { x: 0.4 });   // body overlaps the post by 10 cm
  r.keys.add('KeyA');                                               // walk left, into it
  const { maxJump } = run(r, 120);
  assert.ok(maxJump <= walkStep, `largest step ${maxJump}`);
  assert.ok(r.p.position.y < 0.01, 'never lifted onto the post');
  const inside = new THREE.Box3(new THREE.Vector3(-0.2, 0, -0.2), new THREE.Vector3(0.2, 3, 0.2)).intersectsBox(r.p.bodyBox().expandByScalar(-1e-3));
  assert.ok(!inside, `eased clear of it (x ${r.p.position.x.toFixed(2)})`);
});

test('pushing against a tree trunk at an angle: no jitter, you slide round it', () => {
  const r = rig([box(-0.3, 0, -2.3, 0.3, 6, -1.7)], { x: 0.1, yaw: 0.05 });
  r.keys.add('KeyW');
  const { maxJump } = run(r, 300);
  assert.ok(maxJump <= walkStep, `largest step ${maxJump}`);
});
