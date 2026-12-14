// #412 Songbirds fold their wings on the ground (hopping, pecking) and perched, and spread them only to fly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWildlife, WILD } from '../src/art/oroWildlife.js';

const setup = () => {
  const scene = { add() {} };
  const w = buildWildlife(scene, [{ kind: 'chickadee', x: 0, z: 0, perch: { x: 2, y: 5, z: 0 } }], { heightAt: () => 0 }, () => 0.5);
  const bird = w.critters[0], L = bird.o.getObjectByName('wingL'), R = bird.o.getObjectByName('wingR');
  return { w, bird, L, R };
};

test('#412 a bird on the ground keeps its wings folded through idle, hops and pecks', () => {
  const { w, bird, L, R } = setup();
  const far = { position: { x: 40, z: 0 }, sprinting: false };
  const seen = new Set();
  for (let i = 0; i < 600; i++) { w.update(1 / 30, far); seen.add(bird.state); assert.ok(L.userData.folded && R.userData.folded, `folded while ${bird.state}`); }
  assert.ok(seen.has('hop') || seen.has('peck'), [...seen].join());
  // folded: stood on edge and swung back along the flank
  assert.ok(Math.abs(L.rotation.y) > 1.4 && Math.abs(L.rotation.x) > 1.4);
});

test('#412 flushed, it spreads and flaps its wings; perched again, it folds them; the flush distance is unchanged', () => {
  const { w, bird, L } = setup();
  assert.equal(WILD.scare.bird, 6);
  const near = { position: { x: bird.pos.x + 3, z: bird.pos.z }, sprinting: false };
  w.update(1 / 30, near);
  assert.equal(bird.state, 'fly');
  const angles = new Set();
  for (let i = 0; i < 10 && bird.state === 'fly'; i++) { w.update(1 / 30, near); assert.equal(L.userData.folded, false); angles.add(L.rotation.z.toFixed(2)); }
  assert.ok(angles.size > 3, 'flapping');
  for (let i = 0; i < 200 && bird.state === 'fly'; i++) w.update(1 / 30, near);
  assert.equal(bird.state, 'perch'); w.update(1 / 30, near);
  assert.equal(L.userData.folded, true);
});
