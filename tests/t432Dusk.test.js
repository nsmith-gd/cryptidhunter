// #432 The Oro trip starts at dusk and ends in real night; fear from the dark grows with distance from the car.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elapsedAt } from '../src/hunt/huntLoop.js';
import { Fear } from '../src/hunt/fear.js';
import { HUSH } from '../src/hunt/dread.js';
import { nightAt } from '../src/maps/daylight.js';
import { ORO } from '../src/maps/oroMedonte.js';

const fearAt = ({ far = null, daylit = () => false } = {}) => new Fear({ scene: { traverse() {} }, player: { position: { x: 0, z: 0 } }, flashlight: { on: false }, camera: {}, getThreats: () => [], daylit, far });
const run = (f, s) => { for (let i = 0; i < s * 10; i++) f.update(0.1); return f.value; };

test('daylight with the torch off: no fear, however far from the car', () => {
  assert.equal(run(fearAt({ daylit: () => true, far: () => 1 }), 30), 0);
});

test('in the dark, fear climbs faster deep in the woods than beside the car', () => {
  const near = run(fearAt({ far: () => 0 }), 10), deep = run(fearAt({ far: () => 1 }), 10);
  assert.ok(near > 0 && deep > near * 2, `${near} vs ${deep}`);
});

test('the trip starts at 5:30 PM and is properly dark about 10.5 real minutes in (#441 dusk lingers first; #457 dark by the photo)', () => {
  const C = ORO.dusk;
  assert.equal(C.startMin, 17 * 60 + 30);
  const realMin = elapsedAt(C.darkMin, C) / 60;
  assert.ok(realMin > 10 && realMin < 11, `dark at ${realMin.toFixed(1)} real min`);
  assert.equal(nightAt(C.startMin, C), 0);
  assert.equal(nightAt(C.darkMin, C), 1);
});

test('the woods hush from 40 m, silent by 20 m; quick to go quiet, slow to come back (#443)', () => {
  assert.equal(HUSH.near, 40); assert.equal(HUSH.full, 20);
  assert.ok(HUSH.back > HUSH.cut);
});
