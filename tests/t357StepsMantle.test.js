// #357 Smooth walking on stone steps (step up AND down without stopping, airtime or a landing dip; the eye glides) and
// mantling onto knee-to-chest-high rocks (hold Space walking into one; higher faces still refuse).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Player, PLAYER } from '../src/player.js';
import { Mantle, findLedge, MANTLE } from '../src/mantle.js';

const box = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
function rig(colliders, opts = {}) {
  const keys = new Set(), input = { keys, down: (...c) => c.some((k) => keys.has(k)), consumeMouse: () => [0, 0] };
  const p = new Player(new THREE.PerspectiveCamera(), input, colliders);
  p.position.set(0, 0, 0); p.yaw = 0;   // facing -z
  const m = new Mantle({ player: p, input, colliders: () => colliders, ...opts });
  p.motionOverride = (dt) => m.override(dt);
  p.canJump = () => !m.active && !m.ready();
  return { p, m, keys };
}

// A stair north (-z): 8 steps of 0.3 m rise, 1.1 m deep, then a landing.
const stairs = () => [...Array.from({ length: 8 }, (_, i) => box(-1.5, -1, -2 - i * 1.1 - 1.1, 1.5, 0.3 * (i + 1), -2 - i * 1.1)), box(-1.5, -1, -16, 1.5, 2.4, -10.8)];

test('#357 stone steps: up and down without stopping, never airborne, the eye glides', () => {
  const { p, keys } = rig(stairs());
  keys.add('KeyW');
  const dt = 1 / 60;
  let minSpeed = Infinity, airborneFrames = 0, maxEyeJump = 0, lastEye = null;
  for (let i = 0; i < 60 * 5 && p.position.z > -12; i++) {
    p.update(dt);
    if (i > 30) minSpeed = Math.min(minSpeed, Math.hypot(p.velocity.x, p.velocity.z));
    if (!p.grounded) airborneFrames++;
    const eye = p.camera.position.y; if (lastEye != null) maxEyeJump = Math.max(maxEyeJump, Math.abs(eye - lastEye)); lastEye = eye;
  }
  assert.ok(p.position.y > 2.3, `climbed the stairs: y ${p.position.y.toFixed(2)}`);
  assert.ok(minSpeed > 1.5, `never snagged: min speed ${minSpeed.toFixed(2)}`);
  assert.ok(maxEyeJump < 0.12, `camera rises smoothly: biggest frame jump ${maxEyeJump.toFixed(3)} m`);
  // ... and back down
  p.yaw = Math.PI; airborneFrames = 0; minSpeed = Infinity; maxEyeJump = 0; let dips = 0;
  for (let i = 0; i < 60 * 5 && p.position.z < -1; i++) {
    p.update(dt);
    if (i > 30) minSpeed = Math.min(minSpeed, Math.hypot(p.velocity.x, p.velocity.z));
    if (!p.grounded) airborneFrames++;
    if (p.landDip < -0.01) dips++;
    const eye = p.camera.position.y; maxEyeJump = Math.max(maxEyeJump, Math.abs(eye - lastEye)); lastEye = eye;
  }
  assert.ok(p.position.y < 0.05, `back at the bottom: y ${p.position.y.toFixed(2)}`);
  assert.equal(airborneFrames, 0, 'stepped down every stair, no falls');
  assert.equal(dips, 0, 'no landing dip on the way down');
  assert.ok(minSpeed > 1.5, `kept walking down: min speed ${minSpeed.toFixed(2)}`);
  assert.ok(maxEyeJump < 0.12, `camera glides down: biggest frame jump ${maxEyeJump.toFixed(3)} m`);
});

test('#357 a 0.4 m rock lip is a step; a 0.6 m one is not (that one you mantle)', () => {
  for (const [h, up] of [[0.4, true], [0.6, false]]) {
    const { p, keys } = rig([box(-2, -1, -9, 2, h, -1.5)]);
    keys.add('KeyW');
    for (let i = 0; i < 90; i++) p.update(1 / 60);
    assert.equal(p.position.y > h - 0.01, up, `${h} m: y ${p.position.y.toFixed(2)}`);
  }
});

test('#357 mantle: hold Space walking into a waist-high boulder and you pull up onto it', () => {
  const rock = box(-1.5, -1, -4, 1.5, 1.0, -1.2);   // a 1 m high rock, 2.8 m deep
  const { p, m, keys } = rig([rock]);
  p.stamina = 1;
  keys.add('KeyW');
  for (let i = 0; i < 30; i++) p.update(1 / 60);     // walk up to it: blocked at the face
  assert.ok(p.position.z > -1.0 && p.position.y === 0, 'stopped at the face');
  keys.add('Space');
  let t = 0;
  while (t < 2 && (m.active || m.count === 0)) { p.update(1 / 60); t += 1 / 60; }
  assert.equal(m.count, 1);
  assert.ok(t < 1.2, `quick pull: ${t.toFixed(2)} s`);
  assert.ok(Math.abs(p.position.y - 1.0) < 0.05 && p.position.z < -1.3, `on top: y ${p.position.y.toFixed(2)} z ${p.position.z.toFixed(2)}`);
  assert.ok(p.stamina < 1, 'it cost a little stamina');
  keys.delete('Space');
  for (let i = 0; i < 20; i++) p.update(1 / 60);
  assert.ok(Math.abs(p.position.y - 1.0) < 0.05 && p.grounded, 'stands on it');
});

test('#357 no mantle: chest-high is the limit, a thin wall has no footing, hands full refuses', () => {
  const pos = new THREE.Vector3(0, 0, 0);
  assert.ok(findLedge(pos, 0, [box(-1, -1, -3, 1, 1.4, -0.9)])?.target, '1.4 m: yes');
  assert.equal(findLedge(pos, 0, [box(-1, -1, -3, 1, 1.9, -0.9)])?.why, 'too high');
  assert.equal(findLedge(pos, 0, [box(-1, -1, -3, 1, 0.3, -0.9)]), null, 'a step: walk up');
  assert.equal(findLedge(pos, 0, [box(-1, -1, -1.1, 1, 1.0, -0.9)])?.why, 'no footing');
  assert.equal(findLedge(pos, 0, [box(-1, -1, -3, 1, 1.0, -0.9), box(-1, 1.3, -3, 1, 3, -0.9)])?.why, 'no room');
  const rock = box(-1.5, -1, -4, 1.5, 1.0, -0.9);
  const said = [];
  const { p, m, keys } = rig([rock], { handsFree: () => false, notify: (s) => said.push(s) });
  keys.add('KeyW'); keys.add('Space');
  for (let i = 0; i < 40; i++) p.update(1 / 60);
  assert.equal(m.count, 0); assert.ok(p.position.y < 1);
  assert.match(said[0], /hands/i);
  assert.ok(MANTLE.maxHeight > PLAYER.stepHeight + 0.8);
});
