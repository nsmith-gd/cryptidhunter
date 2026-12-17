import test from 'node:test';
import assert from 'node:assert/strict';
import { TRAILS, CAMPS, OBSERVATION, SIMCOE, heightAt, shoreZ } from '../src/maps/simcoeLayout.js';

// #490 Lake Simcoe slows (and soaks) you only where your feet are under the water.
const any = new Proxy(function () {}, { get: (t, k) => (k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, set: () => true });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => any, style: {}, addEventListener() {} }) };
const { buildSimcoeMap } = await import('../src/maps/simcoe.js');
const map = buildSimcoeMap(new (await import('three')).Scene());

test('the whole shore loop and woods trails (path ±1 m) are dry ground at full speed', () => {
  let n = 0;
  for (const [name, pts] of Object.entries(TRAILS)) for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
    for (let s = 0; s <= L; s += 0.25) for (const off of [-1, 0, 1]) {
      const t = s / L, x = a.x + (b.x - a.x) * t - (b.z - a.z) / L * off, z = a.z + (b.z - a.z) * t + (b.x - a.x) / L * off; n++;
      assert.equal(map.surfaceAt(x, z), 'dry', `${name} at ${x.toFixed(1)}, ${z.toFixed(1)} (ground ${heightAt(x, z).toFixed(3)})`);
      assert.equal(map.speedAt(x, z), 1);
    }
  }
  assert.ok(n > 5000);
  for (const p of [...CAMPS, ...OBSERVATION]) assert.equal(map.speedAt(p.x, p.z), 1, p.id);
});

test('ground just above the waterline is dry; feet under the surface slow you, the wade limit is unchanged', () => {
  const x = -12;   // Open Beach
  for (let d = 0.2; d < 6; d += 0.1) { const z = shoreZ(x) + d; if (heightAt(x, z) >= SIMCOE.waterY - SIMCOE.wetDepth) assert.equal(map.surfaceAt(x, z), 'dry'); }
  const wet = shoreZ(x) - 1;   // 1 m out: 22 cm deep
  assert.equal(map.surfaceAt(x, wet), 'shallow');
  assert.equal(map.speedAt(x, wet), SIMCOE.shallowSpeed);
  assert.equal(map.speedAt(x, shoreZ(x) + 4), 1);   // step back out: full speed at once
  assert.equal(SIMCOE.wadeLimit, 1.1);
  assert.equal(map.surfaceAt(x, shoreZ(x) - 4.2), 'deep');   // past 0.9 m deep
});
