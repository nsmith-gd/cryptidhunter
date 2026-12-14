// #413 Campsites laid out the way people set one up, and trail signs with one destination per board.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORO_CAMPS, inCamp, oroHeight } from '../src/maps/oroMedonte.js';
import { layoutSigns } from '../src/maps/trailSigns.js';

const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
test('each camp: fire off the trail, tent 6-10 m from the fire on flat ground, room to walk', () => {
  for (const [k, C] of Object.entries(ORO_CAMPS)) {
    assert.ok(d(C.fire, C.at) >= 3.5, `${k}: the fire is off the tread`);
    const ft = d(C.fire, C.tent); assert.ok(ft >= 6 && ft <= 10, `${k}: tent ${ft.toFixed(1)} m from the fire`);
    const T = C.tent, slope = Math.hypot(oroHeight(T.x + 1, T.z) - oroHeight(T.x - 1, T.z), oroHeight(T.x, T.z + 1) - oroHeight(T.x, T.z - 1)) / 2;
    assert.ok(slope < 0.08, `${k}: the tent pad is flat (${slope.toFixed(2)})`);
    assert.ok(inCamp(C.fire.x + 3, C.fire.z) && inCamp(T.x, T.z) && !inCamp(C.fire.x + 30, C.fire.z + 30), `${k}: the camp stays clear`);
  }
});

test('a sign can stand where a trail ends at a place (opt-in), and boards still point the right way', () => {
  const trails = [[{ x: 0, z: 0 }, { x: 0, z: 100 }]], places = [{ id: 'car', name: 'Car', x: 0, z: 0 }, { id: 'camp', name: 'Camp', x: 0, z: 100 }];
  assert.equal(layoutSigns(trails, places, 'car').length, 0);
  const s = layoutSigns(trails, places, 'car', { ends: true });
  assert.ok(s.length >= 1);
  const atCamp = s.find((q) => q.z === 100);
  assert.ok(atCamp && Math.abs(Math.cos(atCamp.boards[0].dir) + 1) < 1e-6, 'the camp sign points back down the trail');
});
