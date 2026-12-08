// #338 Hills cost effort by direction: walking uphill drains stamina, flat and downhill refill, sprinting uphill drains 2x.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Player, SLOPE, gradeAlong, slopeSpeed, PLAYER } from '../src/player.js';

const DT = 1 / 60;
// Ground rising 0.3 m per metre toward -z (forward at yaw 0): walking forward is uphill, turning round (yaw pi) is downhill.
const ramp = (x, z) => Math.max(0, -z) * 0.3;
function rig({ yaw = 0, hill = ramp, speedAt = null, load = 1 } = {}) {
  const keys = new Set(), input = { keys, down: (...c) => c.some((k) => keys.has(k)), consumeMouse: () => [0, 0] };
  const p = new Player(new THREE.PerspectiveCamera(), input, []);
  p.position.set(0, 0, -2); p.yaw = yaw; p.slopeHeightAt = hill; p.speedAt = speedAt; p.loadFactor = load;
  p.update(0);
  return { p, keys };
}
const run = (p, s) => { for (let i = 0; i < s / DT; i++) p.update(DT); };

test('the grade is signed by direction', () => {
  assert.ok(Math.abs(gradeAlong(ramp, 0, -5, 0, -1) - 0.3) < 1e-9);
  assert.ok(Math.abs(gradeAlong(ramp, 0, -5, 0, 1) + 0.3) < 1e-9);
  assert.equal(slopeSpeed(0), 1);
  assert.ok(slopeSpeed(0.3) < slopeSpeed(-0.3));
  assert.equal(slopeSpeed(2), SLOPE.minSpeed);
});

test('walking uphill drains stamina slowly; stopping on top refills it', () => {
  const { p, keys } = rig(); keys.add('KeyW');
  run(p, 4);
  assert.ok(p.grade > SLOPE.minGrade, `grade ${p.grade}`);
  const expect = 1 - SLOPE.uphillDrain * 0.3 * 4;
  assert.ok(Math.abs(p.stamina - expect) < 0.02, `stamina ${p.stamina} vs ${expect}`);
  assert.ok(p.stamina > 0.75, 'slowly: a few seconds of climbing is a small dent');
  keys.clear(); const low = p.stamina; run(p, 1);
  assert.ok(p.stamina > low + 0.1, `rest refills (${low} -> ${p.stamina})`);
});

test('a heavier load drains faster uphill', () => {
  const a = rig(), b = rig({ load: 1.5 }); a.keys.add('KeyW'); b.keys.add('KeyW');
  run(a.p, 3); run(b.p, 3);
  assert.ok(1 - b.p.stamina > (1 - a.p.stamina) * 1.4);
});

test('walking downhill or on the flat does not drain', () => {
  for (const r of [rig({ yaw: Math.PI }), rig({ hill: () => 0 })]) {
    r.p.stamina = 0.5; r.keys.add('KeyW'); run(r.p, 3);
    assert.ok(r.p.stamina > 0.5, `refills (${r.p.stamina})`);
  }
});

test('sprinting uphill drains about twice the flat sprint rate', () => {
  const up = rig(), flat = rig({ hill: () => 0 });
  for (const r of [up, flat]) { r.keys.add('KeyW'); r.keys.add('ShiftLeft'); run(r.p, 1.5); }
  assert.ok(up.p.sprinting || up.p.stamina < 1, 'you can sprint up a slope');
  const ratio = (1 - up.p.stamina) / (1 - flat.p.stamina);
  assert.ok(Math.abs(ratio - SLOPE.sprintUphillMul) < 0.1, `ratio ${ratio}`);
  assert.ok(Math.abs((1 - flat.p.stamina) - PLAYER.staminaDrain * PLAYER.sprintDrainMul * 1.5) < 0.02);
});

test('uphill is slower than flat; shallow water keeps its 0.65 and its extra cost', () => {
  const up = rig(), flat = rig({ hill: () => 0 }), wet = rig({ hill: () => 0, speedAt: () => 0.65 });
  for (const r of [up, flat, wet]) { r.keys.add('KeyW'); run(r.p, 2); }
  const v = (r) => Math.hypot(r.p.velocity.x, r.p.velocity.z);
  assert.ok(Math.abs(v(up) - PLAYER.walkSpeed * slopeSpeed(0.3)) < 0.05, `uphill ${v(up)}`);
  assert.ok(Math.abs(v(wet) - PLAYER.walkSpeed * 0.65) < 0.05, `wading ${v(wet)}`);
  assert.ok(wet.p.terrainFactor > 1);
  wet.keys.add('ShiftLeft'); run(wet.p, 0.2); assert.equal(wet.p.sprinting, false, 'no sprinting in the water');
});

test('maps without slopes are untouched', () => {
  const { p, keys } = rig({ hill: null }); keys.add('KeyW'); run(p, 2);
  assert.equal(p.grade, 0); assert.equal(p.slopeFactor, 1);
});

test('pushing into a tree on a slope is not climbing', () => {
  const keys = new Set(), input = { keys, down: (...c) => c.some((k) => keys.has(k)), consumeMouse: () => [0, 0] };
  const tree = new THREE.Box3(new THREE.Vector3(-1, 0, -3.2), new THREE.Vector3(1, 5, -2.6));
  const p = new Player(new THREE.PerspectiveCamera(), input, [tree]);
  p.position.set(0, 0, -2); p.slopeHeightAt = ramp; p.update(0); keys.add('KeyW');
  run(p, 4);
  assert.ok(p.stamina > 0.95, `stamina ${p.stamina}`);
});
