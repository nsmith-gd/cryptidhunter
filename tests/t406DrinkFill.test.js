// #406 Drinking and filling are separate: Q always drinks what you carry, E at the water fills the canteen, and only
// crouch + hold Q drinks from the stream with your hands.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Hydration, HYDRATION, OUT_OF_WATER } from '../src/survival/hydration.js';
import { Health } from '../src/survival/health.js';

const make = (o = {}) => {
  let bottles = o.bottles ?? 0, near = o.near ?? null;
  const player = { sprinting: false, staminaDraining: null, crouching: !!o.crouching };
  const h = new Hydration({ player, health: new Health(), bottles: { get: () => bottles, set: (n) => { bottles = n; } }, canteen: o.canteen ?? true,
    getWater: () => (o.water ?? 'dry'), getNearWater: () => near, rand: () => 0.99 });
  return { h, player, bottles: () => bottles, setNear: (n) => { near = n; } };
};

test('#406 Q in the water drinks a bottle, never the stream, even with an empty canteen', () => {
  const { h, bottles } = make({ bottles: 2, water: 'shallow', near: 'stream' });
  h.canteen.litres = 0;
  const r = h.act();
  assert.equal(r.src, 'bottle'); assert.equal(bottles(), 1.75);
  assert.equal(h.canteen.litres, 0, 'the canteen is not filled by Q');
  assert.equal(h.cupping, null);
});

test('#406 bottle first, then the canteen; with nothing left Q says how to get water', () => {
  const { h } = make({ bottles: 0, water: 'shallow', near: 'stream', crouching: true });
  h.canteen.litres = 0.25;
  assert.equal(h.act().src, 'canteen');
  const r = h.act();
  assert.equal(r.ok, false); assert.equal(r.text, OUT_OF_WATER);
  assert.equal(OUT_OF_WATER, 'Out of water: crouch at the stream and hold Q, or fill canteen (E)');
  assert.equal(h.cupping, null, 'a tap never cups your hands');
});

test('#406 E fills the canteen with untreated creek (or lake) water; the state reads empty / untreated / treated', () => {
  const { h, setNear } = make({ near: 'stream' });
  h.canteen.litres = 0;
  assert.equal(h.canteenState, 'empty');
  const r = h.fill();
  assert.equal(r.ok, true); assert.match(r.text, /Filled the canteen: untreated creek water/);
  assert.equal(h.canteenState, 'untreated');
  assert.match(h.fill().text, /already full/);
  h.canteen.litres = 0.5; setNear('lake'); assert.match(h.fill().text, /untreated lake water/);
  setNear(null); h.canteen.litres = 0; assert.equal(h.fill().ok, false, 'no water in view, nothing to fill');
  h.canteen.litres = 1; h.canteen.safe = true; assert.equal(h.canteenState, 'treated');
  const n = make({ canteen: false, near: 'stream' }).h; assert.equal(n.canteenState, 'none'); assert.equal(n.fill().ok, false);
});

test('#406 a tablet in the canteen: treating, then treated', () => {
  const { h } = make({ near: 'stream' }); h.tablets = 1; h.canteen.litres = 0;
  h.fill(); assert.equal(h.canteenState, 'treating');
  for (let t = 0; t < HYDRATION.purifyTime + 1; t += 0.1) h.update(0.1);
  assert.equal(h.canteenState, 'treated');
});

test('#406 cupping hands needs the crouch and the water: standing, a hold does nothing', () => {
  const { h, player } = make({ bottles: 1, water: 'shallow', near: 'stream' });
  assert.equal(h.hold(), null, 'standing in the stream');
  player.crouching = true;
  const r = h.hold(); assert.equal(r.src, 'hands'); assert.equal(r.unsafe, true); assert.match(r.text, /untreated/i);
});

test('#406 wiring: the look-at prompt, E fills, Q waits for the release when crouched at the water, canteen state in the HUD', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /\[E\] Fill canteen: untreated \$\{name\} water/);
  assert.match(main, /\[Hold Q \+ crouch\] Cup hands and drink: untreated/);
  assert.match(main, /survival\.hydration\.fill\(/);   // #449 fill(src): the lake faced from the shore
  const surv = readFileSync(new URL('../src/survival/survival.js', import.meta.url), 'utf8');
  assert.match(surv, /qDeferred/); assert.match(readFileSync(new URL('../src/ui/survivalHud.js', import.meta.url), 'utf8'), /hy\.waterSummary\(\)/);   // #417 the canteen state now comes with every container
});
