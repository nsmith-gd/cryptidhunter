import { test } from 'node:test';
import assert from 'node:assert/strict';
import { poolRadius, poolAt, POOLS } from '../src/l01/lightPools.js';

test('a dim work lamp still makes a small pool; a bright low lamp a larger one; too dim makes none', () => {
  const work = poolRadius({ intensity: 3.2, decay: 1.4, distance: 9, height: 2.7 });
  const pump = poolRadius({ intensity: 48, decay: 1.5, distance: 10, height: 2.2 });
  assert.ok(work > 2 && work < 4.5, `work lamp ${work}`);
  assert.ok(pump > work && pump < 9, `pump lamp ${pump}`);
  assert.equal(poolRadius({ intensity: 0.5, decay: 2, distance: 9, height: 3 }), 0);
});

test('a spotlight pool is limited by its cone, and a light never reaches past its distance', () => {
  const grate = poolRadius({ intensity: 140, decay: 1.2, distance: 30, height: 11.2, cone: { angle: 0.42, penumbra: 0.6 } });
  assert.ok(grate > 2 && grate <= 11.2 * Math.tan(0.42 * 0.7) + 1e-9, `grate ${grate}`);
  assert.ok(poolRadius({ intensity: 1000, decay: 1, distance: 5, height: 1 }) < 5);
  assert.ok(poolRadius({ intensity: 1e6, decay: 1, distance: 0, height: 1 }) <= POOLS.maxRadius);
});

test('poolAt: inside the nearest-centre pool with its depth, outside none', () => {
  const pools = [{ name: 'a', x: 0, z: 0, r: 3 }, { name: 'b', x: 4, z: 0, r: 3 }];
  assert.equal(poolAt(pools, 0.5, 0).pool.name, 'a');
  assert.equal(poolAt(pools, 3.5, 0).pool.name, 'b');
  assert.equal(poolAt(pools, 0, 5), null);
  assert.ok(Math.abs(poolAt(pools, 1.5, 0).depth - 0.5) < 1e-9);
});
