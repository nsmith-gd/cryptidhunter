// #472 No conifer crown is a stack of green triangles: the white pine and hemlock (Oro-Medonte) and the forest kit's
// pines are built from small needle tufts and faceted clumps. A wedge spray card ran the length of a branch (up to 5 m)
// and the cone core the height of the crown (10 m and more), so no foliage triangle may now be longer than a tuft.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ data: new Uint8ClampedArray(4 * 128 * 128) })), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) };

const { OroTreeKit } = await import('../src/art/oroTreeKit.js');
const { ForestKit } = await import('../src/art/forestKit.js');

function longestEdge(kit, key, matTest) {
  let worst = 0;
  for (const part of kit.protos.get(key).parts) {
    const name = Object.entries(kit.mats).find(([, m]) => m === part.mat)?.[0] ?? '';
    if (!matTest.test(name)) continue;
    const p = part.geo.attributes.position, idx = part.geo.index, n = idx ? idx.count : p.count, at = (i) => (idx ? idx.getX(i) : i);
    for (let t = 0; t < n; t += 3) for (let e = 0; e < 3; e++) {
      const a = at(t + e), b = at(t + ((e + 1) % 3));
      worst = Math.max(worst, Math.hypot(p.getX(a) - p.getX(b), p.getY(a) - p.getY(b), p.getZ(a) - p.getZ(b)));
    }
  }
  return worst;
}

test('#472 Oro-Medonte conifers: foliage is tufts and clumps, no long wedge or cone faces', () => {
  const kit = new OroTreeKit(1);
  for (const sp of ['whitePine', 'hemlock']) for (const key of [`${sp}:0`, `${sp}:1`, `${sp}:2`, `sapling:${sp}`]) {
    const e = longestEdge(kit, key, /^(spray_|leaf_)/);
    assert.ok(e > 0 && e < 3.4, `${key}: longest foliage edge ${e.toFixed(2)} m`);
  }
});

test('#472 forest-kit pines (unit height): no long wedge or cone faces either', () => {
  const kit = new ForestKit(1);
  for (let v = 0; v < 12; v++) {
    const e = longestEdge(kit, `pine:${v}`, /^(branch|needles)/);
    assert.ok(e > 0 && e < 0.2, `pine:${v}: longest foliage edge ${e.toFixed(3)} (unit height)`);
  }
});
