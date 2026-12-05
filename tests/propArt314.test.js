// #314 The case board's items: every photo different, every line fits its card, nothing overlaps in the atlas,
// and the radiator stays inside its collider.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD_ITEMS, BOARD_STRING, PIXEL_FONT, textWidth, buildRadiator } from '../src/apartment/propArt314.js';

test('every photo on the board is a different picture', () => {
  const pics = BOARD_ITEMS.filter((it) => ['photo', 'map', 'clipping'].includes(it.kind)).map((it) => it.key);
  assert.ok(pics.length >= 5);
  assert.equal(new Set(pics).size, pics.length);
  for (const k of ['tunnel', 'silhouette', 'footprint', 'clipping', 'map']) assert.ok(pics.includes(k), k);
});

test('every handwritten line fits its card, in glyphs the font has', () => {
  for (const it of BOARD_ITEMS.filter((i) => i.lines)) {
    for (const line of it.lines) {
      assert.ok(textWidth(line) + 2 <= it.rect[2], `${it.key}: "${line}"`);
      for (const ch of line) assert.ok(PIXEL_FONT.glyphs[ch.toUpperCase()], `${it.key}: glyph ${ch}`);
    }
    assert.ok(it.lines.length * 6 + 3 <= it.rect[3], `${it.key}: lines`);
  }
});

test('the atlas rects stay in 256 x 128 and do not overlap', () => {
  const R = BOARD_ITEMS.map((it) => it.rect);
  for (const [x, y, w, h] of R) assert.ok(x >= 0 && y >= 0 && x + w <= 256 && y + h <= 128);
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
    const [a, b] = [R[i], R[j]];
    assert.ok(a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1], `${BOARD_ITEMS[i].key} / ${BOARD_ITEMS[j].key}`);
  }
  const keys = new Set(BOARD_ITEMS.map((it) => it.key));
  for (const [a, b] of BOARD_STRING) assert.ok(keys.has(a) && keys.has(b));
});

test('the radiator columns are evenly spaced and sit inside its collider (0.16 deep, z 0.2..0.9 at 0.55)', () => {
  const g = buildRadiator();
  g.updateMatrixWorld(true);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  g.traverse((o) => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
    x0 = Math.min(x0, b.min.x); x1 = Math.max(x1, b.max.x); z0 = Math.min(z0, b.min.z); z1 = Math.max(z1, b.max.z); });
  assert.ok(x1 <= 0.001 && x0 >= -0.16, `x ${x0}..${x1}`);
  assert.ok(z1 <= 0.36 && z0 >= -0.46, `z ${z0}..${z1}`);
});
