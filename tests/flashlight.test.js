// The torch: clear on/off feedback and you can always get the light back (#113).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
globalThis.addEventListener ??= () => {};
const { Flashlight, FLASHLIGHT, clicks } = await import('../src/flashlight.js');

const make = () => new Flashlight(new THREE.PerspectiveCamera(), { locked: true });

test('F toggles with a click each way, and the status says which', () => {
  const f = make(); clicks.length = 0;
  assert.equal(f.status, 'on');
  f.toggle(); assert.equal(f.on, false); assert.equal(f.status, 'off');
  f.toggle(); assert.equal(f.on, true); assert.equal(f.status, 'on');
  assert.deepEqual(clicks, ['off', 'on']);
});

test('battery runs flat: it clicks dead and says so; F then puts in a spare and the light comes back', () => {
  const f = make(); clicks.length = 0; f.batteryLife = 1;
  const seen = []; f.onChange = (st, why) => seen.push([st, why]);
  for (let i = 0; i < 70; i++) f.update(1 / 60);
  assert.equal(f.on, false); assert.equal(f.status, 'dead-spare');
  assert.deepEqual(seen.at(-1), ['dead-spare', 'ran-out']);
  f.toggle();
  assert.equal(f.on, true); assert.equal(f.battery, 1); assert.equal(f.spares, FLASHLIGHT.startSpares - 1);
  assert.deepEqual(clicks, ['dead', 'swap']);
});

test('flat with no spare: F gives a dull clack and the status says there is no spare', () => {
  const f = make(); f.spares = 0; f.battery = 0; f.on = false; clicks.length = 0;
  f.toggle();
  assert.equal(f.on, false); assert.equal(f.status, 'dead'); assert.deepEqual(clicks, ['dead']);
});

test('the tutorial torch never runs out (infinite battery): always on/off, never dead', () => {
  const f = make(); f.batteryLife = Infinity;
  for (let i = 0; i < 600; i++) f.update(1);
  assert.equal(f.status, 'on'); f.toggle(); assert.equal(f.status, 'off'); f.toggle(); assert.equal(f.status, 'on');
});
