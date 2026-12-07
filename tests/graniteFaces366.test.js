// #366 The granite face kit dresses the cliff bands without moving them: the colliders, gaps, steps and unclimbable
// faces are exactly as before, and at walking height the rock you see is where the collider stops you.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cliffBlocks, ORO_CLIFFS } from '../src/maps/oroMedonte.js';
import { graniteFaceGeometry } from '../src/art/graniteFaceKit.js';

const B = cliffBlocks();

test('the cliff colliders are exactly where they were (same blocks, boxes, steps)', () => {
  let sum = 0, n = 0;
  for (const c of B) for (const b of c.boxes) { sum += b.min.x + 2 * b.min.y + 3 * b.min.z + 5 * b.max.x + 7 * b.max.y + 11 * b.max.z; n++; }
  assert.equal(B.length, 162);
  assert.equal(n, 324);
  assert.equal(B.filter((c) => c.step).length, 7);
  assert.ok(Math.abs(sum - -430129.704) < 0.01, `collider checksum ${sum.toFixed(3)}`);
  assert.deepEqual(ORO_CLIFFS.map((c) => c.gaps), [[[-53, -37], [24, 38]], [[-100, -86]], [], []]);
});

test('at walking height the visible face sits on the collider face (never out past it, at most 0.35 m inside)', () => {
  const { tiers } = graniteFaceGeometry(B);
  let checked = 0;
  for (const { c, y0, geo } of tiers) {
    if (y0 > 0) continue;   // the lowest tier: the one you walk up to
    const ux = Math.cos(c.ang), uz = Math.sin(c.ang), nx = -uz, nz = ux, p = geo.attributes.position;
    const ground = c.foot + 1.5, half = c.thick / 2;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k) - c.x, y = p.getY(k), z = p.getZ(k) - c.z, along = x * ux + z * uz, across = x * nx + z * nz;
      if (y < ground || y > ground + 2.2 || Math.abs(along) > c.len / 2 - 0.4 || Math.abs(across) < half - 0.6) continue;
      assert.ok(Math.abs(across) <= half + 0.07, `rock pokes ${(Math.abs(across) - half).toFixed(2)} m out past the collider at (${p.getX(k).toFixed(1)}, ${p.getZ(k).toFixed(1)})`);
      assert.ok(Math.abs(across) >= half - 0.35, `rock sits ${(half - Math.abs(across)).toFixed(2)} m behind the collider at (${p.getX(k).toFixed(1)}, ${p.getZ(k).toFixed(1)})`);
      checked++;
    }
  }
  assert.ok(checked > 150, `${checked} face vertices checked`);
});

test('the climbable steps keep a flat top level with their collider', () => {
  const { tiers } = graniteFaceGeometry(B);
  for (const { c, geo } of tiers.filter((t) => t.c.step)) {
    const p = geo.attributes.position, top = c.boxes[0].max.y;
    let maxY = -Infinity; for (let k = 0; k < p.count; k++) maxY = Math.max(maxY, p.getY(k));
    assert.ok(Math.abs(maxY - top) < 0.02, `step top ${maxY.toFixed(2)} vs collider ${top.toFixed(2)}`);
  }
});
