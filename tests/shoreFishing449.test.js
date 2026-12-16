import test from 'node:test';
import assert from 'node:assert/strict';
import { ShoreFishing, FISH, NOTHING_BITING, CAUGHT } from '../src/survival/shoreFishing.js';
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

test('#449 holding ~8 s lands a fish or Nothing biting, and the fish goes in the pack', () => {
  const food = {}, f = new ShoreFishing({ food, seed: 7 });
  const texts = new Set();
  for (let i = 0; i < 12; i++) { f.press(); const r = hold(f, FISH.hold + 0.5); assert.ok(r?.done); texts.add(r.text); f.release(); }
  assert.ok(texts.has(CAUGHT) && texts.has(NOTHING_BITING), 'both outcomes over a dozen casts');
  assert.equal(food.fish, f.caught);
  assert.ok(NUTRITION.foods.fish, 'fish is a food');
  const n = new Nutrition({ player: {}, food: { fish: 1 } });
  assert.equal(n.eat('fish').name, 'Fish');
});

test('#449 the cast takes about 8 s and is seeded', () => {
  const f = new ShoreFishing({ food: {}, seed: 3 });
  f.press(); assert.equal(hold(f, FISH.hold - 0.3), null);
  const a = new ShoreFishing({ food: {}, seed: 11 }), b = new ShoreFishing({ food: {}, seed: 11 });
  const run = (x) => Array.from({ length: 6 }, () => { x.press(); const r = hold(x, 9); x.release(); return r.fish; });
  assert.deepEqual(run(a), run(b));
});

test('#449 letting go or turning away loses the cast', () => {
  const f = new ShoreFishing({ food: {} });
  f.press(); hold(f, 2); assert.equal(f.release(), 'lost');
  f.press(); hold(f, 2); const r = f.update(1 / 60, false, { x: 0, z: 0 }); assert.ok(r.lost);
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
