// #395 Drinking straight from the stream or lake with cupped hands, the delayed illness from untreated water, and an
// Oro-Medonte trip where thirst bites inside the 2:30-7:40 day.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Hydration, HYDRATION } from '../src/survival/hydration.js';
import { Health } from '../src/survival/health.js';

const make = (o = {}) => {
  let bottles = o.bottles ?? 0, water = o.water ?? 'dry', near = o.near ?? null, rolls = [...(o.rolls ?? [])];
  const player = { sprinting: false, staminaDraining: null, crouching: o.crouching ?? true };   // #406 cupping needs a crouch
  const health = new Health();
  const h = new Hydration({ player, health, bottles: { get: () => bottles, set: (n) => { bottles = n; } }, canteen: o.canteen ?? true,
    getWater: () => water, getNearWater: () => near, rand: () => (rolls.length ? rolls.shift() : (o.roll ?? 0)), ...o.opts });
  const events = []; h.onIllness = (w) => events.push([w, +h.time.toFixed(1)]);
  const run = (s) => { for (let t = 0; t < s; t += 0.1) { h.update(0.1); health.update(0.1); } };
  return { h, player, health, run, events, set: (w, n) => { water = w; near = n; }, bottles: () => bottles };
};

test('#395 at the stream with nothing left, Q cups your hands: 3-4 quick swallows that restore thirst fast', () => {
  const { h, run } = make({ water: 'shallow', near: 'stream', roll: 0.99 });
  h.canteen.litres = 1;   // a full canteen is never refilled, and it's not "nothing left"…
  h.canteen.litres = 0; h.hasCanteen = false;   // …so: no canteen, no bottles
  h.value = 30;
  const r = h.hold();   // #406 crouch + hold Q
  assert.equal(r.src, 'hands'); assert.ok(r.swallows >= 3 && r.swallows <= 4); assert.equal(r.unsafe, true);
  run(4);
  assert.ok(h.value > 30 + 20, `quick: ${h.value.toFixed(1)} after 4 s`);
  assert.equal(h.cupping, null);
});

test('#395/#406 at the water Q drinks the bottle, E fills the canteen, crouch + hold Q cups your hands whatever you carry', () => {
  const { h } = make({ water: 'shallow', near: 'stream', bottles: 1 });
  h.canteen.litres = 0.25;
  assert.equal(h.act().src, 'bottle', 'with water to drink, a tap drinks it');
  assert.match(h.fill().text, /Filled the canteen/);
  assert.equal(h.hold().src, 'hands');
});

test('#395 at the lake edge (facing the water, feet dry) counts; away from water a hold does nothing', () => {
  const a = make({ water: 'dry', near: 'lake' }); a.h.hasCanteen = false; a.h.canteen.litres = 0;
  assert.equal(a.h.hold().src, 'hands');
  const b = make({ water: 'dry', near: null }); b.h.hasCanteen = false; b.h.canteen.litres = 0;
  assert.equal(b.h.hold(), null);
  assert.equal(b.h.act().ok, false);
});

test('#395/#407 untreated water: an upset stomach 2-4 game min later, ~20 game min of faster thirst, cramps and a slow health loss', () => {
  const { h, run, events, health, player } = make({ water: 'shallow', near: 'stream', rolls: [0.5, 0, 0.5] });   // swallows, ill roll, delay
  h.hasCanteen = false; h.canteen.litres = 0;
  h.hold();
  const I = HYDRATION.illness, inc = h.illness.incubate;
  assert.ok(inc >= I.delayMin * 60 && inc <= (I.delayMin + I.delaySpreadMin) * 60, `starts after ${inc} s`);
  run(inc - 1); assert.ok(!h.ill && events.length === 0, 'nothing yet');
  run(2); assert.ok(h.ill); assert.deepEqual(events.map((e) => e[0]), ['start']);
  assert.ok(health.conditions.some((c) => c.kind === 'exposure' && c.cause === 'Unsafe water'));
  const v0 = h.value; h.absorbing = []; run(10); const illDrop = v0 - h.value;
  assert.ok(illDrop > HYDRATION.baseDrain * 10 * 1.5, `ill drain ${illDrop.toFixed(2)}`);
  h.drainMul = 0;
  run(I.lastsMin * 60);
  assert.ok(!h.ill); assert.ok(events.map((e) => e[0]).includes('end'));
  assert.ok(events.some((e) => e[0] === 'cramp'), 'cramps');
  assert.ok(health.value > 50 && health.value < 95, `slow but real: health ${health.value.toFixed(1)}`);
  assert.ok(I.staminaCap === 0.6 && I.thirstMul === 2 && I.chance === 0.35);
  assert.match(readFileSync(new URL('../src/survival/survival.js', import.meta.url), 'utf8'), /Your stomach cramps…/);
  void player;
});

test('#395 the illness chance is a dial: 0 never, 1 always', () => {
  const c = HYDRATION.illness.chance;
  try {
    HYDRATION.illness.chance = 0; const a = make({ water: 'shallow', near: 'stream', roll: 0.01 }); a.h.hasCanteen = false; a.h.canteen.litres = 0; a.h.hold(); assert.equal(a.h.illness, null);
    HYDRATION.illness.chance = 1; const b = make({ water: 'shallow', near: 'stream', roll: 0.99 }); b.h.hasCanteen = false; b.h.canteen.litres = 0; b.h.hold(); assert.ok(b.h.illness);
  } finally { HYDRATION.illness.chance = c; }
});

test('#395 a purification tablet still makes canteen water safe after its wait', () => {
  const { h, run, set } = make({ water: 'shallow', near: 'stream', opts: { tablets: 1 } });
  h.canteen.litres = 0; h.fill(); set('dry', null); run(HYDRATION.purifyTime + 0.5);
  assert.equal(h.canteen.safe, true); assert.equal(h.drink().unsafe, false);
});

test('#395 Oro-Medonte: thirst bites inside the day (20 real min) unless you find water', () => {
  const src = readFileSync(new URL('../src/maps/oroMedonte.js', import.meta.url), 'utf8');
  const m = src.match(/hydration: \{ start: (\d+), drainMul: ([\d.]+), sprintMul: ([\d.]+), climbMul: ([\d.]+) \}/);
  assert.ok(m, 'the map sets its hydration'); assert.match(src, /packWater: 1,/);
  const [start, drainMul, sprintMul, climbMul] = m.slice(1).map(Number);
  // a trip: 20 min, a third of it climbing, a tenth sprinting; drink the 1 L packed as you go
  const { h, player } = make({ opts: { start, drainMul, sprintMul, climbMul }, bottles: 1 });
  h.hasCanteen = false; h.canteen.litres = 0;
  let thirstyAt = null;
  for (let t = 0; t < 20 * 60; t += 0.1) {
    const k = (t % 60) / 60; player.sprinting = k > 0.9; player.staminaDraining = player.sprinting ? 'sprint' : k < 0.33 ? 'uphill' : null;
    if (h.value < 55 && h.drinkable >= 0.25) h.drink();
    h.update(0.1);
    if (thirstyAt == null && h.value <= 50) thirstyAt = t;
  }
  assert.ok(thirstyAt != null && thirstyAt < 15 * 60, `thirsty at ${thirstyAt && (thirstyAt / 60).toFixed(1)} min`);
  assert.ok(h.value < 25, `dehydrated by the end without the creek: ${h.value.toFixed(0)}`);
});
