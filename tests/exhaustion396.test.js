// #396 Fatigue at 100%: spent costs you (no sprint, slow walk, blinks, blackouts, rock can turn an ankle at a walk), and
// two remedies each cost something (rest: the clock races; coffee: water, a limited supply and a smaller crash).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Fatigue, FATIGUE } from '../src/survival/fatigue.js';
import { Exhaustion, EXHAUST } from '../src/survival/exhaustion.js';
import { CAMP } from '../src/hunt/camp.js';
import { SHOP } from '../src/hunt/shop.js';
import { ACTIONS } from '../src/settings/settings.js';

const rig = (value, o = {}) => {
  const player = { velocity: { x: 0, z: 0 }, position: { x: 0, z: 0 }, loadFactor: 1 };
  const fatigue = new Fatigue({ player, start: value });
  const hydration = { value: 80 };
  const toasts = [], sprains = [];
  const ex = new Exhaustion({ fatigue, player, hydration, notify: (t) => toasts.push(t), sprain: (w) => { sprains.push(w); return { ok: true }; },
    rand: () => 0, ...o });
  const step = (secs, dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) { fatigue.update(dt); ex.update(dt); } };
  return { player, fatigue, hydration, ex, toasts, sprains, step };
};

test('spent at 100: sprint locked, a slower walk and the view drifts; the toast says rock can turn an ankle', () => {
  const r = rig(100);
  r.step(0.1);
  assert.equal(r.ex.spent, true);
  assert.equal(r.player.spent, true);
  assert.ok(r.player.spentWalk < 1);
  assert.equal(r.player.drift, 1);
  assert.ok(r.toasts.some((t) => /Spent/.test(t) && /walking on rock/.test(t)), r.toasts.join(' | '));
  assert.equal(r.fatigue.band, 'spent');
});

test('#405 tiredness is a steady vignette from fatigue 60 to 100: no blinks, no blackouts', () => {
  const at = (f) => { const r = rig(f, { rand: Math.random }); const ks = []; for (let i = 0; i < 300; i++) { r.step(0.1); ks.push(r.ex.vignette); } return ks; };
  const v50 = at(50), v80 = at(80), v100 = at(100);
  assert.ok(v50.every((k) => k === 0), 'nothing below 60');
  const steady = (ks) => ks.every((k, i) => i === 0 || k >= ks[i - 1] - 1e-9);   // only ever closes in, never flashes open/shut
  assert.ok(steady(v80) && steady(v100));
  assert.ok(Math.abs(v80.at(-1) - 0.5) < 0.05 && v100.at(-1) > 0.95, `80: ${v80.at(-1).toFixed(2)}, 100: ${v100.at(-1).toFixed(2)}`);
  assert.equal(rig(80).ex.blink, undefined, 'the blink is gone');
});

test('spent and walking on rock can turn an ankle; on soil, or not spent, it cannot', () => {
  const onRock = rig(100, { onRock: () => true });
  onRock.player.velocity.x = 1.5;
  onRock.step(5);
  assert.ok(onRock.sprains.length >= 1 && /rock/.test(onRock.sprains[0]));
  const soil = rig(100, { onRock: () => false }); soil.player.velocity.x = 1.5; soil.step(5);
  assert.equal(soil.sprains.length, 0);
  const fine = rig(60, { onRock: () => true }); fine.player.velocity.x = 1.5; fine.step(5);
  assert.equal(fine.sprains.length, 0);
});

test('rest: hold N standing still and out of the water, fatigue falls fast while the clock runs fast, down to a floor', () => {
  const r = rig(95);
  r.ex.restHeld = true;
  r.step(0.5);
  assert.equal(r.ex.sitting, true);
  assert.equal(r.ex.timeScale, EXHAUST.rest.speed);
  assert.equal(r.player.sitting, true);
  r.step(20);   // 20 world seconds: about 11 fatigue off
  assert.ok(r.fatigue.value < 95 - 8, `${r.fatigue.value}`);
  r.step(300);
  const rest = r.ex.log.find((l) => l.what === 'rest');
  assert.ok(Math.abs(rest.to - EXHAUST.rest.floor) < 1, `${rest.to}`);
  assert.equal(r.ex.sitting, false);   // stood up at the floor, and #407 stays up until N is let go
  // moving, or in the water: no sitting
  const w = rig(95, { inWater: () => true }); w.ex.restHeld = true; w.step(1); assert.equal(w.ex.sitting, false);
  const m = rig(95); m.player.velocity.x = 2; m.ex.restHeld = true; m.step(1); assert.equal(m.ex.sitting, false);
  // letting go stands you up and the clock is back to normal
  const g = rig(95); g.ex.restHeld = true; g.step(1); g.ex.restHeld = false; g.step(0.1);
  assert.equal(g.ex.sitting, false); assert.equal(g.ex.timeScale, 1);
});

test('coffee: two by default, fatigue drops at once and holds, costs water, then a smaller crash; the shop sells more', () => {
  assert.equal(CAMP.starter.coffee, 2);
  assert.ok(SHOP.gear.coffee && SHOP.gear.coffee.price > 0 && !SHOP.gear.coffee.durable);
  const r = rig(100, { coffee: 2 });
  r.step(0.1);
  const res = r.ex.drinkCoffee();
  assert.ok(res.ok);
  assert.equal(r.ex.coffee, 1);
  assert.ok(r.fatigue.value <= 100 - EXHAUST.coffee.drop + 0.1);
  assert.equal(r.ex.spent, false);
  assert.ok(r.hydration.value < 80);
  const held = r.fatigue.value;
  r.step(EXHAUST.coffee.lasts - 1);
  assert.ok(Math.abs(r.fatigue.value - held) < 0.01, 'holds while it lasts');
  r.step(EXHAUST.coffee.crashTime + 5);
  const crash = r.fatigue.value - held;
  assert.ok(crash > EXHAUST.coffee.crash * 0.9 && crash < EXHAUST.coffee.drop, `crash ${crash}`);
  assert.ok(r.ex.drinkCoffee().ok); assert.equal(r.ex.coffee, 0);
  r.step(EXHAUST.coffee.lasts + 1);
  assert.equal(r.ex.drinkCoffee().ok, false);
});

test('keys: N rests and 3 drinks coffee, both remappable; the noise-ring debug moved to Shift+N', async () => {
  assert.equal(ACTIONS.find((a) => a.id === 'rest').code, 'KeyN');
  assert.equal(ACTIONS.find((a) => a.id === 'coffee').code, 'Digit3');
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../src/noiseRing.js', import.meta.url), 'utf8'), /e\.shiftKey/);
  const gym = readFileSync(new URL('../src/gyms/oroMedonteGym.js', import.meta.url), 'utf8');
  assert.match(gym, /Fatigue \(set\)/); assert.match(gym, /coffee/); assert.match(gym, /'Time'/);
  assert.ok(FATIGUE.impaired === 70);
});

test('exhausted: each time you run the stamina bar flat it costs extra fatigue (a couple of uphill sprints from 95 = spent)', () => {
  const r = rig(95);
  for (let k = 0; k < 3; k++) { r.player.exhausted = true; r.step(0.1); r.player.exhausted = false; r.step(0.1); }
  // #482 it seeps in under the cap rather than landing at once: no jump, but it all arrives
  assert.ok(r.fatigue.value < 95.5 && r.fatigue.owed > 5, `${r.fatigue.value} owed ${r.fatigue.owed}`);
  r.step(60);
  assert.equal(r.ex.spent, true, `${r.fatigue.value}`);
  const calm = rig(50); calm.player.exhausted = true; calm.step(0.1);
  assert.ok(calm.fatigue.value < 51);
});
