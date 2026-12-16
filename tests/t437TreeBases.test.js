// #437 Tree bases: every grown tree (but the cedar, which keeps its fluted foot, and the birch stool's stems) has a root
// flare of its species' buttress roots that leave the trunk above the ground and run down into it; the moss cushions
// for the bases are low enough to sit among them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ data: new Uint8ClampedArray(4 * 128 * 128) })), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) };
const { OroTreeKit, ROOT_FLARE, rootFlare } = await import('../src/art/oroTreeKit.js');
const kit = new OroTreeKit(1);

test('#437 each species flare: roots leave the trunk above ground, spread out past the trunk and dive under the ground', () => {
  for (const [sp, F] of Object.entries(ROOT_FLARE)) {
    const R = 0.3, roots = rootFlare(sp, R, 1);
    assert.equal(roots.length, F.n * 2, `${sp}: two pieces a root`);
    const box = new THREE.Box3();
    for (const g of roots) { g.computeBoundingBox(); box.union(g.boundingBox); }
    assert.ok(box.max.y > 0.2, `${sp}: the roots climb the trunk (${box.max.y.toFixed(2)} m)`);
    assert.ok(box.min.y < -0.15, `${sp}: the tips go into the ground (${box.min.y.toFixed(2)} m)`);
    assert.ok(Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z) > R * 2, `${sp}: they spread past the trunk`);
  }
});

test('#437 the grown trees wear their flare (not the cedar, the birch stool or the saplings); the moss cushions are low', () => {
  const count = (key) => kit.protos.get(key).parts.reduce((n, p) => n + p.geo.attributes.position.count, 0);
  // the trunk radius each species is built on (the old flare cone reaches 1.5 of it): bark further out than 1.9 radii,
  // at the ground or below it, is a root running in
  const TRUNK_R = { maple: 0.32, oak: 0.38, beech: 0.3, aspen: 0.17, birch: 0.17, whitePine: 0.36, hemlock: 0.33 };
  const barkBelow = (key, y) => {
    const R = TRUNK_R[key.split(':')[0]] ?? TRUNK_R[key.split(':')[1]] ?? 0.3;
    let n = 0;
    for (const p of kit.protos.get(key).parts) {
      const a = p.geo.attributes.position;
      for (let i = 0; i < a.count; i++) if (a.getY(i) < y && Math.hypot(a.getX(i), a.getZ(i)) > R * 1.9) n++;
    }
    return n;
  };
  for (const sp of Object.keys(ROOT_FLARE)) for (const v of [0, 1, 2]) {
    if (sp === 'birch' && v === 2) continue;
    assert.ok(barkBelow(`${sp}:${v}`, 0.02) > 0, `${sp}:${v} has roots running into the ground`);
  }
  assert.ok(count('cedar:0') > 0 && barkBelow('sapling:maple', 0.02) === 0, 'saplings have no flare');
  for (const v of [0, 1, 2]) {
    const b = new THREE.Box3();
    for (const p of kit.protos.get(`mossCushion:${v}`).parts) { p.geo.computeBoundingBox(); b.union(p.geo.boundingBox); }
    assert.ok(b.max.y < 0.2 && b.min.y > -0.1, `mossCushion:${v} is a low cushion (${b.max.y.toFixed(2)} m)`);
  }
});
