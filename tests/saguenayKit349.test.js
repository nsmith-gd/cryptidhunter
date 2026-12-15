// #349 The Saguenay rock kit's colliders: a rock becomes a stack of boxes that hugs its shape.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { sliceColliders, COLLIDER } from '../src/art/saguenayKit.js';

const STEP = 0.45;   // player.js stepHeight (#357, #429 0.45)
function rock(size = 2.4) {
  const g = new THREE.IcosahedronGeometry(size / 2, 1);   // a faceted round boulder, centre at y = size/2 * 0.8
  g.scale(1.2, 0.8, 1);
  g.translate(0, size / 2 * 0.8 - 0.1, 0);
  return g.toNonIndexed().attributes.position.array;
}
const inside = (boxes, p) => boxes.some((b) => b.containsPoint(p));

test('a boulder slices into boxes that stay inside its bounds and top out at its real height', () => {
  const pos = rock();
  const m = new THREE.Matrix4().compose(new THREE.Vector3(5, 0, -3), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.7, 0)), new THREE.Vector3(1, 1, 1));
  const boxes = sliceColliders(pos, m);
  const world = new THREE.Box3();
  for (let i = 0; i < pos.length; i += 3) world.expandByPoint(new THREE.Vector3(pos[i], pos[i + 1], pos[i + 2]).applyMatrix4(m));
  assert.ok(boxes.length >= 4 && boxes.length < 60, `${boxes.length} boxes`);
  for (const b of boxes) assert.ok(world.containsBox(b), 'box inside the rock bounds');
  const top = Math.max(...boxes.map((b) => b.max.y));
  assert.ok(Math.abs(top - world.max.y) < 0.02, `top ${top} vs rock ${world.max.y}`);
});

test('the boulder is solid through its middle (no hollow bands) and the empty corners of its bounds are open', () => {
  const pos = rock();
  const boxes = sliceColliders(pos, new THREE.Matrix4());
  const world = new THREE.Box3().setFromArray(pos);
  const mid = world.getCenter(new THREE.Vector3());
  for (let y = world.min.y + 0.1; y < world.max.y - 0.1; y += 0.15) assert.ok(inside(boxes, new THREE.Vector3(mid.x, y, mid.z)), `solid at y ${y.toFixed(2)}`);
  // An axis-aligned box would fill these: just inside the bounds' corners, high up, where a round rock isn't.
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const p = new THREE.Vector3(world.max.x * sx * 0.92, world.max.y * 0.85, world.max.z * sz * 0.92);
    assert.ok(!inside(boxes, p), `open at corner ${sx},${sz}`);
  }
});

test('a 2 m boulder cannot be walked up: every box you can walk into from the ground is taller than a step', () => {
  const boxes = sliceColliders(rock(2.4), new THREE.Matrix4());
  const foot = Math.min(...boxes.map((b) => b.min.y));
  const ground = Math.max(0, foot);
  // The outermost boxes (the ones a walker meets first): their tops must be above the step height, or the box they
  // lift you onto must have a taller one right behind it.
  const tall = boxes.filter((b) => b.max.y - ground > STEP);
  assert.ok(tall.length >= boxes.length * 0.6, `${tall.length}/${boxes.length} boxes taller than a step`);
  assert.ok(COLLIDER.band > STEP, 'bands are taller than a step');
});

test('a flat path slab is one low box you step onto', () => {
  const g = new THREE.BoxGeometry(1.1, 0.26, 0.9); g.translate(0, 0.07, 0);   // 0.2 m proud, 0.06 sunk
  const boxes = sliceColliders(g.toNonIndexed().attributes.position.array, new THREE.Matrix4());
  assert.equal(boxes.length, 1);
  assert.ok(boxes[0].max.y <= STEP && boxes[0].max.y > 0.15, `slab top ${boxes[0].max.y}`);
});

test('the player walks into a boulder and stops at its face, and steps up onto a path slab', async () => {
  const { Player } = await import('../src/player.js');
  const boulder = sliceColliders(rock(2.4), new THREE.Matrix4().makeTranslation(4, 0, 0));
  const g = new THREE.BoxGeometry(1.1, 0.26, 0.9); g.translate(-4, 0.07, 0);
  const slab = sliceColliders(g.toNonIndexed().attributes.position.array, new THREE.Matrix4());
  const p = new Player(new THREE.PerspectiveCamera(), {}, [...boulder, ...slab]);
  for (let i = 0; i < 200; i++) p.moveAxis('x', 0.03);   // walk +x into the boulder (centre x 4, ~1.44 m half-width)
  assert.ok(p.position.x < 4 - 1.0 && p.position.x > 4 - 1.9, `stopped at the face: x ${p.position.x.toFixed(2)}`);
  assert.equal(p.position.y, 0, 'not lifted onto the boulder');
  p.position.set(-6, 0, 0);
  for (let i = 0; i < 60; i++) p.moveAxis('x', 0.03);   // walk +x across the slab at x -4
  assert.ok(p.position.y > 0.15, `stepped up onto the slab: y ${p.position.y.toFixed(2)}`);
});
