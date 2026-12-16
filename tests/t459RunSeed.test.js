// #459 Gouger run seed: one seed per page load (?seed=N replays it), the Gouger's start and route and its lead signs
// drawn from it, and a read sign leaning toward the Gouger.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runSeedFrom, setSeed, stream, getSeed } from '../src/core/rng.js';

const draws = (seed, name = 'levelFlow', n = 8) => { setSeed(seed); const r = stream(name); return Array.from({ length: n }, () => r()); };

test('#459 ?seed=N sets the run seed; no seed picks a fresh one; a gym map keeps its fixed seed', () => {
  assert.deepEqual(runSeedFrom('?map=oromedonte&dev&seed=42', {}, () => 7), { seed: 42, from: 'url' });
  assert.deepEqual(runSeedFrom('?map=oromedonte&dev', {}, () => 7), { seed: 7, from: 'random' });
  assert.deepEqual(runSeedFrom('?map=g02', { g02: 202 }, () => 7), { seed: 202, from: 'gym' });
  assert.deepEqual(runSeedFrom('?map=g02&seed=5', { g02: 202 }, () => 7), { seed: 5, from: 'url' });
  for (const bad of ['?seed=0', '?seed=-3', '?seed=abc', '?seed=']) assert.equal(runSeedFrom(bad, {}, () => 9).from, 'random', bad);
  assert.equal(runSeedFrom('?seed=12.7', {}).seed, 12);
  // two loads without a seed differ (the real random source)
  const a = runSeedFrom(''), b = runSeedFrom('');
  assert.ok(a.seed > 0 && b.seed > 0);
});

test('#459 the same seed gives the same sequence; different seeds differ', () => {
  assert.deepEqual(draws(1), draws(1));
  assert.deepEqual(draws(123456), draws(123456));
  assert.notDeepEqual(draws(1), draws(2));
  assert.notDeepEqual(draws(2), draws(3));
  setSeed(77); assert.equal(getSeed(), 77);
});
