// #423 The fire lookout: legs on concrete footings sunk into a levelled bench, the far stand-in faded in over a band (no
// single-step swap), and a stair up to a landing closed by a chained, padlocked gate with a sign.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ORO_TOWER, FAR, TOWER_BASE, tickTower } from '../src/maps/oroLandmarks.js';
import { oroHeight } from '../src/maps/oroMedonte.js';

const ctx = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
globalThis.document ??= { createElement: () => ({ getContext: () => ctx }) };

test('#423 every leg stands on a footing that is sunk into the bench and stands proud of it, on every side', async () => {
  const { buildRadioTower } = await import('../src/maps/oroLandmarks.js');
  const t = buildRadioTower();
  const worldY = oroHeight(ORO_TOWER.x, ORO_TOWER.z) - 0.3;   // as the map seats it
  assert.equal(t.footings.length, 4);
  for (const f of t.footings) {
    const half = TOWER_BASE.footing / 2;
    for (const [dx, dz] of [[-half, -half], [half, -half], [half, half], [-half, half], [0, 0]]) {
      const g = oroHeight(ORO_TOWER.x + f.x + dx, ORO_TOWER.z + f.z + dz);
      const top = worldY + f.top, bottom = worldY - TOWER_BASE.sunk;   // the pier runs from -sunk up to its top
      assert.ok(top - g > 0.3 && top - g < 0.6, `footing at (${f.x.toFixed(1)}, ${f.z.toFixed(1)}) stands ${(top - g).toFixed(2)} m proud`);
      assert.ok(g - bottom > 1, 'and is sunk well into the ground');
    }
  }
  // the bench: level under the legs, the stair and the gate
  const c = oroHeight(ORO_TOWER.x, ORO_TOWER.z);
  for (let a = 0; a < 16; a++) for (const r of [2, 4, 5.5]) assert.ok(Math.abs(oroHeight(ORO_TOWER.x + Math.cos(a) * r, ORO_TOWER.z + Math.sin(a) * r) - c) < 0.02, 'level bench');
  assert.ok(Math.abs(oroHeight(ORO_TOWER.x + t.gate.x, ORO_TOWER.z + t.gate.z) - c) < 0.02, 'the gate on the bench');
});

test('#423 the stand-in fades in over a band, a little more each metre (never a swap in one step)', async () => {
  const { buildRadioTower } = await import('../src/maps/oroLandmarks.js');
  const t = buildRadioTower(); t.world = { x: 0, y: 0, z: 0 };
  let prev = null, steps = 0;
  for (let d = 30; d <= 200; d += 1) {
    tickTower(t, { position: { x: d, y: 1.65, z: 0 } }, 0, 0);
    const f = t.fade.value;
    if (prev != null) { assert.ok(Math.abs(f - prev) <= 1 / 50, `at ${d} m the fade jumps ${(f - prev).toFixed(3)}`); if (f !== prev) steps++; }
    prev = f;
  }
  assert.ok(steps >= 50, 'spread over 50+ metres');
  tickTower(t, { position: { x: 30, y: 1.65, z: 0 } }, 0, 0); assert.equal(t.core.visible, false, 'close up: only the full model');
  tickTower(t, { position: { x: 199, y: 1.65, z: 0 } }, 0, 0); assert.ok(t.core.visible && t.fade.value === 1, 'far: the stand-in solid');
  assert.ok(FAR.fade[1] - FAR.fade[0] >= 50);
});

test('#423 a stair to a landing, closed at its foot by a gate with a sign', async () => {
  const { buildRadioTower } = await import('../src/maps/oroLandmarks.js');
  const t = buildRadioTower();
  assert.ok(t.gate.h >= 1.5 && t.gate.w >= 1, 'a gate you can\'t step over');
  assert.ok(t.group.getObjectByName('lookout-sign'), 'the sign');
  assert.ok(TOWER_BASE.landingY > 2.5, 'the first landing is up off the ground');
});
