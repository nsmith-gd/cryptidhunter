// #425 The open gaps: what counts as a gap (8 m or more of open sky), its rings, and the bare-ground check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canopyField, gapCells, ringOf, coverGrid, GAP } from '../src/maps/oroGaps.js';

// a 100 m square of crowns (R 3.5) on a 6 m grid, with a 20 m hole in the middle and a 4 m sliver down one side
function woods({ hole = 10, sliver = true } = {}) {
  const trees = [];
  for (let x = -48; x <= 48; x += 6) for (let z = -48; z <= 48; z += 6) {
    if (Math.hypot(x, z) < hole) continue;
    if (sliver && x === 30) continue;   // one missing column: open ground 2-5 m wide between crowns, never 8 m
    trees.push({ x, z, R: 3.5 });
  }
  return trees;
}

test('a 20 m hole in the canopy is a gap; the slivers between crowns are not', () => {
  const f = canopyField(woods(), 50);
  assert.equal(f.at(0, 0) > GAP.minR, true, `the hole's middle is ${f.at(0, 0).toFixed(1)} m from a crown`);
  assert.equal(f.at(24, 24), 0, 'under a crown');
  const g = gapCells(f);
  assert.ok(g.some((c) => Math.hypot(c.x, c.z) < 2), 'the hole is in');
  assert.ok(!g.some((c) => Math.abs(c.x - 30) < 2 && Math.abs(c.z) > 15), 'the sliver along x = 30 is not');
  assert.ok(g.every((c) => Math.hypot(c.x, c.z) < 14), 'nothing outside the hole');
});

test('rings: shrubs at the edge, saplings inside them, meadow in the sunny middle', () => {
  assert.equal(ringOf(1), 'edge');
  assert.equal(ringOf(GAP.rings[0] + 0.5), 'sapling');
  assert.equal(ringOf(GAP.rings[1] + 0.5), 'centre');
  const g = gapCells(canopyField(woods({ hole: 14 }), 50));
  const rings = new Set(g.map((c) => ringOf(c.d)));
  assert.deepEqual([...rings].sort(), ['centre', 'edge', 'sapling']);
  // the rings nest: the edge cells lie outside the centre ones
  const r = (k) => Math.max(...g.filter((c) => ringOf(c.d) === k).map((c) => Math.hypot(c.x, c.z)));
  assert.ok(r('centre') < r('edge'));
});

test('kept-out ground stays out of the gaps (the trail, water ...)', () => {
  const g = gapCells(canopyField(woods(), 50), (x) => Math.abs(x) > 1.5);
  assert.ok(g.length > 0 && g.every((c) => Math.abs(c.x) > 1.5));
});

test('bare ground: a gap cell with nothing within 1.4 m of its centre', () => {
  const cov = coverGrid([{ x: 0, z: 0 }], 10);
  assert.equal(cov.covered(0.5, 0.5), true);
  assert.equal(cov.covered(3, 3), false);
});
