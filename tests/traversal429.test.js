// #429 Traversal: only faces that need hands stop you (steeper than ~50 deg, or a steep run over ~1.2 m); a hillside is
// walked; stones up to ~0.45 m are a step, measured from the ground where you meet them on a slope.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faceProfile, needsHands, HANDS, cliffBlocks, oroHeight, LEDGE } from '../src/maps/oroMedonte.js';
import { Player, PLAYER } from '../src/player.js';

const ramp = (deg, height) => (x) => Math.max(0, Math.min(height, x * Math.tan(deg * Math.PI / 180)));   // a slope up along +x
const prof = (f) => faceProfile((x) => f(x + 3), 0, 0, 1, 0, 2.4);

test('needs hands: a steep face over a step, or a tall steep run; never a hillside or a low lip', () => {
  assert.equal(needsHands(prof(ramp(30, 3))), false, 'a 30 deg hillside, 3 m up, is walked');
  assert.equal(needsHands(prof(ramp(25, 2.5))), false);
  assert.equal(needsHands(prof(ramp(65, 2))), true, 'a 65 deg face, 2 m');
  assert.equal(needsHands(prof(ramp(44, 1.8))), true, 'a 44 deg run of 1.8 m');
  assert.equal(needsHands(prof(ramp(75, 0.4))), false, 'a 0.4 m lip is a step');
  assert.ok(HANDS.slope > 1.15 && HANDS.slope < 1.25);
});

test('Oro-Medonte: every cliff wall stands on a face that needs hands (the marked rock steps aside)', () => {
  let walls = 0;
  for (const c of cliffBlocks()) {
    if (c.step) continue;
    for (const b of c.boxes) {
      const x = (b.min.x + b.max.x) / 2, z = (b.min.z + b.max.z) / 2;
      assert.ok(needsHands(faceProfile(oroHeight, x, z, c.sides.nx, c.sides.nz, LEDGE.collide)), `a wall on walkable ground at ${x.toFixed(0)},${z.toFixed(0)}`);
      walls++;
    }
  }
  assert.ok(walls > 400, `${walls} walls`);
});

test('a 0.45 m stone is a step, also walking up a slope into it; a 0.7 m rock is not', () => {
  assert.equal(PLAYER.stepHeight, 0.45);
  const me = { position: { x: 0, y: 0, z: 0 }, slopeHeightAt: (x) => 0.5 * x };   // 0.5 rise per metre, uphill to +x
  const stone = (h, x0 = 0.3) => ({ min: { x: x0, z: -0.5 }, max: { x: x0 + 0.6, z: 0.5, y: 0.5 * x0 + h } });
  const reach = (c) => Player.prototype.stepReach.call(me, c);
  assert.ok(stone(0.45).max.y <= reach(stone(0.45)), 'its edge is 0.15 m up the slope: still a step');
  assert.ok(stone(0.7).max.y > reach(stone(0.7)));
  const flat = { position: { x: 0, y: 0, z: 0 }, slopeHeightAt: () => 0 };
  assert.equal(Player.prototype.stepReach.call(flat, stone(0.45)), PLAYER.stepHeight);
});
