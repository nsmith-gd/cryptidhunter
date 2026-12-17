// #494 Simcoe gets Level 2's camp rules: fire rings and log seats (campsite.js), the Point bench as a seat with no fire,
// and cairns that E knocks over for good.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { CampSite } from '../src/survival/campsite.js';
import { Exhaustion } from '../src/survival/exhaustion.js';
import { Cairns, CAIRN } from '../src/maps/cairns.js';

function rig() {
  const scene = new THREE.Scene();
  const player = { position: new THREE.Vector3(0, 0, 3), velocity: new THREE.Vector3(), yaw: 0, pitch: 0, eyeOverride: null };
  const fatigue = { value: 70, resting: 0, asleep: false };
  const exhaustion = new Exhaustion({ fatigue, player }); exhaustion.minutesPerSecond = 0.25;
  const fear = { value: 60, refreshLamps() {} }, toasts = [];
  const rings = [{ x: 0, z: 0, name: 'Cedar Cove', seats: [{ x: 0.2, z: 1.6, face: 0.12 }] },
    { x: 20, z: 0, name: 'the Point bench', bench: true, seats: [{ x: 20, z: 0, face: 0.15 }] }];
  const cs = new CampSite({ scene, rings, player, input: { down: () => false }, exhaustion, fear, notify: (m) => toasts.push(m) });
  return { scene, player, exhaustion, fear, cs, toasts };
}

test('#494 the Point bench is a seat like the log: E sits you looking out, E gets you up; it has no fire', () => {
  const { player, cs, scene, exhaustion } = rig();
  let fires = 0; scene.traverse((o) => { if (o.name === 'camp-fire') fires++; });
  assert.equal(fires, 1, 'only the camp ring has a fire');
  player.position.set(20.5, 0, 0.6);
  assert.equal(cs.offer()?.kind, 'seat');
  assert.match(cs.prompt(), /Sit on the bench/);
  assert.ok(cs.use());
  assert.equal(player.yaw, 0.15); assert.ok(exhaustion.onSeat);
  assert.match(cs.prompt(), /Sitting on the bench/);
  assert.ok(cs.use()); assert.ok(!cs.seat && !exhaustion.onSeat, 'E again: up');
  player.position.set(20, 0, 0);
  assert.notEqual(cs.offer()?.kind, 'fire', 'no fire to build at the bench');
});

test('#494 at Cedar Cove: E builds the fire, which burns on; sat by it fear drops faster, and the hint shows once', () => {
  const { player, cs, fear, toasts } = rig();
  player.position.set(0, 0, -1);
  assert.equal(cs.offer()?.kind, 'fire');
  cs.use(); for (let i = 0; i < 200 && cs.building; i++) cs.update(cs.timeScale * 0.05);
  assert.ok(cs.rings[0].lit);
  // sat on the log away from a fire vs by the lit one
  const cold = rig(); cold.player.position.set(0.3, 0, 2.2); cold.cs.use();
  player.position.set(0.3, 0, 2.2); cs.use();
  for (let i = 0; i < 20; i++) { cs.update(0.1); cold.cs.update(0.1); }
  assert.ok(60 - fear.value > 2 * (60 - cold.fear.value), `fire ${fear.value.toFixed(1)} vs cold ${cold.fear.value.toFixed(1)}`);
  assert.equal(toasts.filter((t) => /Fire keeps it back/.test(t)).length, 1);
  cs.use(); cs.use();   // up and down again: no second hint
  assert.equal(toasts.filter((t) => /Fire keeps it back/.test(t)).length, 1);
  for (let i = 0; i < 100; i++) cs.update(60);
  assert.ok(cs.rings[0].lit, 'it burns for the rest of the trip');
});

test('#494 E knocks a cairn over: the stones end on the ground round it, and it stays down', () => {
  const stones = [0, 1, 2, 3].map((k) => { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36 - k * 0.07, 0)); m.position.set(5, 0.15 + k * 0.32, 5); return m; });
  const player = { position: new THREE.Vector3(5, 0, 6.2) }, said = [];
  const c = new Cairns({ cairns: [{ id: 'point', x: 5, z: 5, y: 0, stones }], player, heightAt: () => 0, notify: (m) => said.push(m), rand: () => 0.5 });
  assert.match(c.prompt(), /Knock the cairn over/);
  assert.ok(c.use());
  for (let i = 0; i < 20; i++) c.update(0.05);
  for (const s of stones) { assert.ok(s.position.y < 0.2, `stone at ${s.position.y.toFixed(2)}`); assert.ok(Math.hypot(s.position.x - 5, s.position.z - 5) > 0.3); }
  const top = stones.map((s) => s.position.clone());
  assert.equal(c.prompt(), ''); assert.equal(c.use(), false, 'nothing more to knock');
  c.update(5); stones.forEach((s, i) => assert.ok(s.position.equals(top[i]), 'stays down'));
  player.position.set(5, 0, 5 + CAIRN.reach + 1); assert.equal(c.offer(), null);
});

test('#494 Simcoe hands its camp rings, the Point bench and the cairns to the game', () => {
  const src = readFileSync(new URL('../src/maps/simcoe.js', import.meta.url), 'utf8');
  assert.match(src, /campRings, cairns,/);
  assert.match(src, /bench: true/);
});
