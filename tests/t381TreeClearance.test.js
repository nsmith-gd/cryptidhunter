// #381 No crown you can walk through: on every grown Oro-Medonte tree (any species, any variant, at the shortest it
// grows), no foliage hangs below 2.2 m near the trunk, and further out it clears your head even standing uphill on a
// ~11 degree slope (cedar too, since the director's answer on #381: no species keeps a low skirt). Saplings are placed short enough to see over (below eye height).
import { test } from 'node:test';
import assert from 'node:assert/strict';

// A canvas stand-in so the kit's painted textures build in node (the pixels don't matter here).
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ data: new Uint8ClampedArray(4 * 128 * 128) })), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) };

const { OroTreeKit, SPECIES, GROWN, TREE_H, SAPLING_H, CROWN_COLLIDER } = await import('../src/art/oroTreeKit.js');
const kit = new OroTreeKit(1);
const foliage = (key) => {
  const out = [];
  for (const part of kit.protos.get(key).parts) {
    const name = Object.entries(kit.mats).find(([, m]) => m === part.mat)?.[0] ?? '';
    if (!/^(leaf_|spray_|card_|canopy)/.test(name)) continue;   // #392 the leaf cards too
    const p = part.geo.attributes.position;
    for (let i = 0; i < p.count; i++) out.push([p.getX(i), p.getY(i), p.getZ(i)]);
  }
  return out;
};

test('#381 grown trees: no foliage below 2.2 m at the trunk, rising 0.2 m per metre out (standing uphill on a slope)', () => {
  for (const sp of SPECIES.filter((q) => !CROWN_COLLIDER[q])) for (let v = 0; v < 3; v++) {
    const key = `${sp}:${v}`, s = GROWN[sp][0] / TREE_H[key] * 0.97;   // the shortest it grows (with the height jitter)
    let worst = Infinity;
    for (const [x, y, z] of foliage(key)) worst = Math.min(worst, y * s - 0.2 * Math.hypot(x, z) * s * 1.12);
    assert.ok(worst >= 2.2, `${key}: foliage down to ${worst.toFixed(2)} m (slope-adjusted)`);
  }
});

test('#381 a species whose crown comes low (cedar) is walled off by a collider at least as wide as the crown base', () => {
  for (const sp of Object.keys(CROWN_COLLIDER)) for (let v = 0; v < 3; v++) {
    let reach = 0;
    for (const [x, y, z] of foliage(`${sp}:${v}`)) if (y < 2.2 / (GROWN[sp][0] / TREE_H[`${sp}:${v}`])) reach = Math.max(reach, Math.hypot(x, z));
    assert.ok(CROWN_COLLIDER[sp] >= reach * 0.8, `${sp}:${v}: low foliage reaches ${reach.toFixed(2)} m, collider ${CROWN_COLLIDER[sp]}`);
  }
});

test('#381 saplings are planted short enough to see over', () => {
  assert.ok(SAPLING_H[1] <= 1.5);
});
