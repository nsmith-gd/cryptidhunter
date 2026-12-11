// #392 Broadleaf crowns are clusters of leaf masses: alpha-cut leaf cards over small cores, branches into each mass,
// sky between the masses; the conifers are untouched; the triangle budget stays at or under what the blobs cost.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ data: new Uint8ClampedArray(4 * 128 * 128) })), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) };

const { OroTreeKit, BROADLEAF } = await import('../src/art/oroTreeKit.js');
const kit = new OroTreeKit(1);
const partOf = (key, prefix) => kit.protos.get(key).parts.find((p) => (Object.entries(kit.mats).find(([, m]) => m === p.mat)?.[0] ?? '').startsWith(prefix));
const tris = (key) => kit.protos.get(key).parts.reduce((n, p) => n + p.geo.attributes.position.count / 3, 0);

test('every broadleaf tree wears alpha-cut leaf cards over its cores, both sides drawn, nothing blended', () => {
  for (const sp of BROADLEAF) for (const key of [`${sp}:0`, `${sp}:1`, `${sp}:2`, `sapling:${sp}`]) {
    const cards = partOf(key, 'card_');
    assert.ok(cards, `${key} has leaf cards`);
    assert.ok(cards.geo.attributes.position.count / 6 >= (key.startsWith('sapling') ? 18 : 60), `${key}: ${cards.geo.attributes.position.count / 6} cards`);
    assert.ok(cards.mat.alphaTest >= 0.5 && !cards.mat.transparent && cards.mat.side === 2);
  }
});

test('the crown is several masses with gaps: seen from the side, the cards leave open sky inside the crown outline', () => {
  for (const sp of BROADLEAF) {
    const p = partOf(`${sp}:0`, 'card_').geo.attributes.position;
    // rasterise the card centres' spread on a coarse side-on grid (x, y): the crown's box is not filled solid
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; const pts = [];
    for (let i = 0; i < p.count; i += 6) { let x = 0, y = 0; for (let k = 0; k < 6; k++) { x += p.getX(i + k) / 6; y += p.getY(i + k) / 6; } pts.push([x, y]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const N = 10, cell = new Set(pts.map(([x, y]) => `${Math.min(N - 1, Math.floor((x - x0) / (x1 - x0 + 1e-6) * N))},${Math.min(N - 1, Math.floor((y - y0) / (y1 - y0 + 1e-6) * N))}`));
    assert.ok(cell.size < N * N * 0.75, `${sp}: card centres fill ${cell.size} of ${N * N} cells`);
  }
});

test('trees stay within budget (<= 1600 triangles a grown broadleaf) and the conifers keep their sprays', () => {
  for (const sp of BROADLEAF) for (let v = 0; v < 3; v++) assert.ok(tris(`${sp}:${v}`) <= 1600, `${sp}:${v}: ${tris(`${sp}:${v}`)} triangles`);
  for (const sp of ['whitePine', 'hemlock']) { assert.ok(partOf(`${sp}:0`, 'spray_')); assert.ok(!partOf(`${sp}:0`, 'card_')); }
});
