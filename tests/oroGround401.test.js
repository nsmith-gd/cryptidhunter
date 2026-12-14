// #401 Calm Shield ground: warm granite colours, and rock that comes in across a soft slope band, not a hard switch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rockShare, setSplatMix, SPLAT } from '../src/art/oroTerrainMaterial.js';
import { SHIELD, SHIELD_LICHEN } from '../src/art/oroTerrainTex.js';
import { readFileSync } from 'node:fs';

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
test('Shield granite is warm: red >= blue on every step, nothing saturated, lichen low-contrast', () => {
  for (const h of [...SHIELD, ...SHIELD_LICHEN]) {
    const [r, g, b] = rgb(h);
    assert.ok(r >= b, `${h} is not blue`);
    assert.ok(Math.max(r, g, b) - Math.min(r, g, b) < 40, `${h} is not saturated`);
  }
});

test('rock comes in across a soft band: none on gentle ground, partial on moderate slopes, full only on faces', () => {
  assert.equal(rockShare(0.2), 0); assert.equal(rockShare(0.35), 0);
  const m = rockShare(0.5); assert.ok(m > 0.1 && m < 0.5, `0.5 -> ${m}`);
  assert.ok(Math.abs(rockShare(0.6) - 0.5) < 1e-9); assert.equal(rockShare(0.95), 1);
  for (let s = 0.3; s < 1; s += 0.01) assert.ok(rockShare(s + 0.01) >= rockShare(s), 'monotonic');
  const a = new Float32Array(3), b = new Float32Array(3);
  setSplatMix(a, b, 0, SPLAT.litter, SPLAT.granite, 0.3);
  assert.deepEqual([...a].map((v) => +v.toFixed(2)), [0.7, 0, 0.3]);
});

test('the ground no longer picks colours per vertex index or switches hard at the rock slope', () => {
  const src = readFileSync(new URL('../src/maps/oroMedonte.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /i \* 7919/);
  assert.match(src, /rockShare\(slope\)/);
});
