import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Deprivation, DEPRIVATION } from '../src/l01/deprivation.js';
import { Nutrition } from '../src/survival/nutrition.js';

const need = (box, id = 'hunger') => ({ id, value: () => box.v, cause: id, label: id === 'hunger' ? 'Starving' : 'Parched', fix: () => 'Eat something (Z)' });

test('an empty reserve drains health and the warning names the cause and the fix', () => {
  const food = { v: 0 }, d = new Deprivation().add(need(food));
  const r = d.step(1);
  assert.ok(r.delta < 0); assert.deepEqual(r.causes, ['hunger']);
  assert.equal(d.warnings()[0].text, 'Starving: losing health. Eat something (Z)');
});

test('two empty needs drain twice as fast; eating stops the drain at once', () => {
  const food = { v: 0 }, water = { v: 0 }, d = new Deprivation().add(need(food)).add(need(water, 'thirst'));
  assert.equal(d.step(1).delta, -2 * DEPRIVATION.drain);
  food.v = 3; water.v = 3;
  assert.equal(d.step(1).delta, 0);                     // not starving, but not fed enough to heal yet
  food.v = 40; water.v = 40;
  assert.ok(d.step(1).delta > 0);                       // fed and watered: health comes back slowly
  assert.equal(d.step(1, { hurtElsewhere: true }).delta, 0);
});

test('survival=fast speeds the reserve and the health loop', () => {
  const food = { v: 0 }, d = new Deprivation({ fast: true }).add(need(food));
  assert.equal(d.reserveMul, DEPRIVATION.fast.reserve);
  assert.equal(d.step(1).delta, -DEPRIVATION.drain * DEPRIVATION.fast.health);
});

test('Level 1 nutrition can run all the way to empty (no tutorial floor), faster with a drain multiplier', () => {
  const player = { sprinting: false };
  const n = new Nutrition({ player, food: {}, start: 10, floor: 0, drainMul: 25 });
  for (let i = 0; i < 60; i++) n.update(1);
  assert.equal(n.energy, 0);
  const old = new Nutrition({ player, food: {}, start: 10 });
  for (let i = 0; i < 6000; i++) old.update(1);
  assert.ok(old.energy > 0, 'the default keeps the old tutorial floor elsewhere');
});
