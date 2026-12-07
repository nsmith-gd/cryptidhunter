// #364 The Oro-Medonte meadow: wildflower drifts, the grass mix, the trample height and the distance fade.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meadowPlant, FADE, TALL, TRAMPLE } from '../src/art/oroFlora.js';

const drifts = [{ key: 'goldenrod:0', x: 0, z: 0, r: 5, w: 1 }, { key: 'aster:0', x: 20, z: 0, r: 4, w: 1 }];
const count = (x, z) => { const n = {}; for (let i = 0; i < 400; i++) { const [k] = meadowPlant(x, z, drifts, (i + 0.5) / 400); n[k] = (n[k] ?? 0) + 1; } return n; };

test('a drift centre is mostly its flower; between drifts it is grass, mostly green', () => {
  assert.ok(count(0, 0)['goldenrod:0'] > 300);
  assert.ok(count(20, 0)['aster:0'] > 300);
  const mid = count(10, 10);
  assert.ok(!mid['goldenrod:0'] && !mid['aster:0']);
  assert.ok(mid['grass:0'] > mid['grass:1'] && mid['grass:1'] > mid['grass:2']);
});

test('the grass stands shorter than the flowers in a drift, so the drifts show', () => {
  const grass = [], flowers = [];
  for (let i = 0; i < 400; i++) { const u = (i + 0.5) / 400; const [k, s] = meadowPlant(0, 0, drifts, u); (k.startsWith('grass') ? grass : flowers).push(s); const [k2, s2] = meadowPlant(10, 10, drifts, u); if (k2.startsWith('grass')) grass.push(s2); }
  assert.ok(Math.max(...grass) < 0.91 && Math.min(...flowers) >= 0.85);
});

test('trampled cover sits under 15 cm, every tall plant fades out with distance, shrubs last longest', () => {
  assert.ok(TRAMPLE.height <= 0.15 && TRAMPLE.r >= 0.6);
  for (const k of TALL) assert.ok(FADE[k][0] < FADE[k][1], k);
  assert.ok(!TALL.has('dogwood') && !TALL.has('sumac'));
  assert.ok(FADE.sumac[1] > FADE.grass[1]);
});
