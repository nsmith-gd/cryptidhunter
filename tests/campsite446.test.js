// #446 Campsite: sit on the log (fatigue and fear ease, the clock races), light the fire (matches, a few minutes of
// daylight, then light and warmth that calm you within ~8 m), and no light added mid-level (the stall).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CampSite, CAMPSITE } from '../src/survival/campsite.js';
import { Exhaustion, EXHAUST } from '../src/survival/exhaustion.js';

function rig() {
  const scene = new THREE.Scene();
  const player = { position: new THREE.Vector3(0, 0, 3), velocity: new THREE.Vector3(), yaw: 0, pitch: 0, eyeOverride: null };
  const fatigue = { value: 70, resting: 0, asleep: false };
  const exhaustion = new Exhaustion({ fatigue, player });
  exhaustion.minutesPerSecond = 0.25;
  const keys = new Set(), input = { down: (...c) => c.some((k) => keys.has(k)) };
  const fear = { value: 60, refreshed: 0, refreshLamps() { this.refreshed++; } };
  const rings = [{ x: 0, z: 0, name: 'lower-camp', seats: [{ x: 0, z: 1.75, face: 0 }, { x: 1.75, z: 0, face: Math.PI / 2 }] }];
  const toasts = [];
  const cs = new CampSite({ scene, rings, player, input, exhaustion, fear, minutesPerSecond: () => 0.25, notify: (m) => toasts.push(m) });
  return { scene, player, fatigue, exhaustion, keys, fear, cs, toasts };
}

test('the fire light is in the scene from the start (off), so lighting the fire compiles no shader', () => {
  const { scene, cs, fear } = rig();
  const lights = []; scene.traverse((o) => { if (o.isLight) lights.push(o); });
  assert.equal(lights.length, 1);
  assert.equal(cs.light.intensity, 0);
  assert.equal(fear.refreshed, 1, 'fear learns of the lamp');
  let fires = 0; scene.traverse((o) => { if (o.name === 'camp-fire') { fires++; assert.equal(o.visible, false); } });
  assert.equal(fires, 1, 'the fire is built (hidden) at level start');
});

test('E beside the log sits you down: fatigue and fear ease, the clock races, E gets you up', () => {
  const { player, fatigue, exhaustion, fear, cs, keys } = rig();
  player.position.set(0.3, 0, 2.4);
  assert.equal(cs.offer()?.kind, 'seat');
  assert.match(cs.prompt(), /Sit on the log/);
  assert.ok(cs.use());
  assert.equal(player.position.z, 1.75); assert.equal(player.yaw, 0, 'facing the fire');
  const f0 = fatigue.value, fear0 = fear.value;
  for (let i = 0; i < 60; i++) { cs.update(1 / 60); exhaustion.update(1 / 60); }
  assert.ok(exhaustion.sitting);
  assert.equal(exhaustion.timeScale, EXHAUST.rest.speed, 'the world runs faster while you sit');
  assert.ok(fatigue.resting > 0);
  assert.ok(fear.value < fear0, 'fear eases');
  // fatigue at the floor: still sat (a log is not a held key), never below it
  fatigue.value = EXHAUST.rest.floor; exhaustion.update(1 / 60);
  assert.ok(exhaustion.sitting);
  assert.ok(fatigue.resting < 1e-3);
  assert.ok(f0 >= fatigue.value);
  // a move key gets you up
  keys.add('KeyW'); cs.update(1 / 60); exhaustion.update(1 / 60);
  assert.equal(cs.seat, null); assert.equal(exhaustion.sitting, false); assert.equal(player.eyeOverride, null);
});

test('E at the ring builds a fire: costs a few minutes of daylight, uses a match, then lights and warms', () => {
  const { player, cs, toasts } = rig();
  player.position.set(0, 0, 0.9);   // standing by the ring, away from the logs
  assert.equal(cs.offer()?.kind, 'fire');
  const m0 = cs.matches;
  assert.ok(cs.use());
  assert.ok(cs.building);
  const scale = cs.timeScale;
  assert.ok(scale > 1, 'the world runs on fast while you build');
  // the sim: each real step runs `scale` world steps
  let world = 0;
  for (let real = 0; real < CAMPSITE.buildSeconds + 0.1 && cs.building; real += 1 / 60) for (let i = 0; i < scale; i++) { cs.update(1 / 60); world += 1 / 60; }
  const mins = world * 0.25;
  assert.ok(Math.abs(mins - CAMPSITE.buildMinutes) < 1, `about ${CAMPSITE.buildMinutes} trip minutes went by (${mins.toFixed(1)})`);
  assert.equal(cs.matches, m0 - 1);
  assert.ok(cs.rings[0].lit);
  cs.update(1 / 60);
  assert.ok(cs.light.intensity > 0, 'firelight');
  assert.ok(cs.litFireNear(0, 7.5), 'calms within 8 m');
  assert.equal(cs.litFireNear(0, 9), null);
  assert.deepEqual(cs.heatSources().map((h) => h.name), ['campfire']);
  assert.ok(toasts.some((t) => /fire catches/.test(t)));
});

test('the fire burns down; no matches, no fire', () => {
  const { player, cs } = rig();
  player.position.set(0, 0, 0.9);
  cs.matches = 1; cs.use();
  while (cs.building) cs.update(1 / 60);
  assert.ok(cs.rings[0].lit);
  for (let t = 0; t < (CAMPSITE.burnMinutes + 1) / 0.25; t += 1) cs.update(1);
  assert.equal(cs.rings[0].lit, false);
  assert.equal(cs.light.intensity, 0);
  assert.match(cs.prompt(), /no matches/);
  cs.use(); assert.equal(cs.building, null);
});
