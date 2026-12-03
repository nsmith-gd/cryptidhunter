// #202/#203: the L01 creature's swipe is capped (never below the health floor) and the planner.
import test from 'node:test';
import assert from 'node:assert/strict';
import { swipeHealth, planNext, CREATURE_BEHAVIOUR, SCARE_EVENTS } from '../src/l01/creatureBehaviourTuning.js';

test('a swipe never takes health below the floor, whatever the damage', () => {
  for (const dmg of [0, 5, 15, 50, 100, 1000]) for (const h of [100, 60, 30, 26, 25, 10, 0]) {
    const after = swipeHealth(h, dmg, 25);
    assert.ok(after >= Math.min(h, 25), `h ${h} dmg ${dmg} -> ${after}`);
    assert.ok(after <= h, 'a swipe never heals');
  }
  assert.equal(swipeHealth(100, 15, 25), 85);
  assert.equal(swipeHealth(30, 15, 25), 25);
  assert.equal(swipeHealth(20, 15, 25), 20);
});

test('repeated swipes settle on the floor and never kill', () => {
  let h = 100;
  for (let i = 0; i < 50; i++) h = swipeHealth(h, 40, CREATURE_BEHAVIOUR.healthFloor);
  assert.equal(h, CREATURE_BEHAVIOUR.healthFloor);
  assert.ok(h > 0);
});

test('the planner charges only at high fear with a swipe ready, and never repeats a scare event', () => {
  const T = CREATURE_BEHAVIOUR;
  assert.equal(planNext({ fear: T.chargeFear, cooldownLeft: 0, rand: () => 0.9 }).kind, 'charge');
  assert.notEqual(planNext({ fear: T.chargeFear, cooldownLeft: 5, rand: () => 0.9 }).kind, 'charge');
  assert.notEqual(planNext({ fear: 0, rand: () => 0.9 }).kind, 'charge');
  let seed = 1; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let last = null;
  for (let i = 0; i < 200; i++) { const n = planNext({ fear: 10, last, rand: r }); assert.ok(n.kind === 'stalk' || SCARE_EVENTS.includes(n.kind)); assert.notEqual(n.kind, last); last = n.kind; }
});
