import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickLamps, LAMPS } from '../src/l01/lampRhythm.js';

// A straight 40 m corridor along x: wall segments every 4 m on both sides.
const walls = [];
for (let x = 0; x < 40; x += 4) { walls.push({ a: [x + 4, 0], b: [x, 0], n: [0, 0, 1], floor: 0 }); walls.push({ a: [x, 4], b: [x + 4, 4], n: [0, 0, -1], floor: 0 }); }

test('lamps run along a corridor every 6-10 m, clear of the beat lights, some dead', () => {
  const lamps = pickLamps(walls, { avoid: [{ x: 38, z: 2 }] });
  assert.ok(lamps.length >= 4, `${lamps.length} lamps`);
  for (let i = 0; i < lamps.length; i++) for (let j = i + 1; j < lamps.length; j++) assert.ok(Math.hypot(lamps[i].x - lamps[j].x, lamps[i].z - lamps[j].z) >= LAMPS.spacing - 1e-6);
  assert.ok(lamps.every((l) => Math.hypot(l.x - 38, l.z - 2) >= LAMPS.clearOf - 0.3));
  assert.ok(lamps.some((l) => !l.on) || lamps.length < LAMPS.dead);
  assert.ok(lamps.every((l) => l.z > 0.1 && l.z < 3.9), 'each lamp stands off its wall, inside the tunnel');
});
