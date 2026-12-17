import test from 'node:test';
import assert from 'node:assert/strict';
import { ShoreFishing, FISH, NOTHING_BITING, CAUGHT, BITE } from '../src/survival/shoreFishing.js';
import { NUTRITION, Nutrition } from '../src/survival/nutrition.js';
import { heardAt } from '../src/cryptids/igopogo.js';
import { CAMPS, heightAt, SIMCOE } from '../src/maps/simcoeLayout.js';

const hold = (f, secs, facing = true) => { let r = null; for (let t = 0; t < secs && !r?.done && !r?.lost; t += 1 / 60) r = f.update(1 / 60, facing, { x: 0, z: 0 }); return r; };

test('#449 a tap is a tap (fill), not a cast', () => {
  const f = new ShoreFishing({ food: {} });
  f.press(); hold(f, 0.2);
  assert.equal(f.active, false);
  assert.equal(f.release(), 'tap');
});

test('#449/#492 hold E: a cast, a wait, then a bite you strike in time; the fish goes in the pack', () => {
  const food = {}, f = new ShoreFishing({ food, seed: 7, spots: [{ x: 0, z: 0, r: 3 }] });
  f.press(); hold(f, 0.5); assert.equal(f.state, 'cast'); assert.equal(f.release(), null);
  let r = null; for (let t = 0; t < 45 && !r?.bite; t += 1 / 60) r = f.update(1 / 60, true, { x: 0, z: 0 });
  assert.ok(r?.bite); assert.equal(f.prompt, BITE);
  assert.equal(f.press().text, CAUGHT); assert.equal(food.fish, 1);
  assert.ok(NUTRITION.foods.fish, 'fish is a food');
  const n = new Nutrition({ player: {}, food: { fish: 1 } });
  assert.equal(n.eat('fish').name, 'Fish');
});

test('#449/#492 seeded; letting go of E keeps the line out; turning away loses it', () => {
  const run = (seed) => { const f = new ShoreFishing({ food: {}, seed, spots: [{ x: 0, z: 0, r: 3 }] }); f.press(); hold(f, 0.5); f.release(); let t = 0; while (f.state !== 'bite' && t < 60) { f.update(1 / 60, true, { x: 0, z: 0 }, { x: 0, z: -8 }); t += 1 / 60; } return +t.toFixed(2); };
  assert.equal(run(11), run(11));
  const f = new ShoreFishing({ food: {} });
  f.press(); hold(f, 2); assert.equal(f.release(), null); assert.equal(f.active, true, 'still out after letting go');
  const r = f.update(1 / 60, false, { x: 0, z: 0 }); assert.ok(r.lost); assert.equal(f.active, false);
});

test('#449 the cast makes a little shore noise (0.2, radius 4) the Igopogo can hear', () => {
  const f = new ShoreFishing({ food: {} });
  assert.equal(f.noise(), null);
  f.press(); hold(f, 1);
  const n = f.noise();
  assert.deepEqual([n.level, n.radius], [0.2, 4]);
  assert.ok(heardAt({ x: 0, z: -5, r: 2 }, n) > 0);
  assert.equal(heardAt({ x: 0, z: -60, r: 2 }, n), 0);
});

test('#449 Open Beach stands on dry shore with lake water a few metres north', () => {
  const ob = CAMPS.find((c) => c.id === 'openBeach');
  assert.ok(heightAt(ob.x, ob.z) > SIMCOE.waterY);
  let wet = false; for (let d = 1; d < 12; d++) if (heightAt(ob.x, ob.z - d) < SIMCOE.waterY - 0.03) wet = true;
  assert.ok(wet);
});
