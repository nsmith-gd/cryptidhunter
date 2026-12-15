// #366 The granite face kit dresses the cliff bands without moving them: the colliders, gaps, steps and unclimbable
// faces are exactly as before, and at walking height the rock you see is where the collider stops you.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cliffBlocks, ORO_CLIFFS, oroHeight } from '../src/maps/oroMedonte.js';
import { graniteFaceGeometry } from '../src/art/graniteFaceKit.js';

const B = cliffBlocks();

// #359 the bands are now ledges in the ground (ledgeHeight); the blocks keep their places along the band lines, their
// boxes now run from under the foot to the ledge's top, 2.4 m either side of the line.
test('the cliff colliders are exactly where they were (same blocks, boxes, steps)', () => {
  let sum = 0, n = 0;
  for (const c of B) for (const b of c.boxes) { sum += b.min.x + 2 * b.min.y + 3 * b.min.z + 5 * b.max.x + 7 * b.max.y + 11 * b.max.z; n++; }
  assert.equal(B.length, 162);
  assert.equal(n, 535);   // #429 four thin walls per stretch, only where the face needs hands (was two per stretch, 324)
  assert.equal(B.filter((c) => c.step).length, 7);
  assert.ok(Math.abs(sum - -708027.642) < 0.01, `collider checksum ${sum.toFixed(3)}`);
  assert.deepEqual(ORO_CLIFFS.map((c) => c.gaps), [[[-53, -37], [24, 38]], [[-100, -86]], [], []]);
});

test('at walking height the visible face sits on the collider face (never out past it, at most 0.35 m inside where you touch it)', () => {
  const { runs } = graniteFaceGeometry(B, { heightAt: oroHeight });
  let checked = 0;
  for (const run of runs) {
    const p = run.geo.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), y = p.getY(k), z = p.getZ(k), g = oroHeight(x, z);
      if (y < g - 0.05 || y > g + 2.2) continue;   // only what you walk up to
      // the blocks whose footprint (along the band) holds this point
      const hits = run.map(({ c }) => {
        const ux = Math.cos(c.ang), uz = Math.sin(c.ang), dx = x - c.x, dz = z - c.z;
        return { c, along: dx * ux + dz * uz, across: Math.abs(-dx * uz + dz * ux) };
      }).filter((h) => Math.abs(h.along) <= h.c.len / 2 + 0.01);
      if (!hits.length) continue;
      assert.ok(hits.some((h) => h.across <= h.c.thick / 2 + 0.07), `rock pokes out past the collider at (${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)})`);
      const solo = hits.length === 1 && Math.abs(hits[0].along) < hits[0].c.len / 2 - 0.6 ? hits[0] : null;
      if (solo && solo.across > 0.5 && y < g + 1.5) assert.ok(solo.across >= solo.c.thick / 2 - 0.35, `rock sits ${(solo.c.thick / 2 - solo.across).toFixed(2)} m behind the collider at (${x.toFixed(1)}, ${z.toFixed(1)})`);
      checked++;
    }
  }
  assert.ok(checked > 150, `${checked} face vertices checked`);
});

test('the climbable steps keep a flat top level with their collider', () => {
  const { byMat } = graniteFaceGeometry(B, { heightAt: oroHeight });
  const steps = B.filter((c) => c.step);
  assert.equal(byMat.step.length, steps.length);
  byMat.step.forEach((geo, i) => {
    const p = geo.attributes.position, top = steps[i].boxes[0].max.y;
    let maxY = -Infinity; for (let k = 0; k < p.count; k++) maxY = Math.max(maxY, p.getY(k));
    assert.ok(Math.abs(maxY - top) < 0.02, `step top ${maxY.toFixed(2)} vs collider ${top.toFixed(2)}`);
  });
});
