// #407 Survival pressure: an upset stomach from untreated water, and at 100% fatigue stumbles and remedies that cost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Fatigue } from '../src/survival/fatigue.js';
import { Exhaustion, EXHAUST } from '../src/survival/exhaustion.js';
import { Hydration, HYDRATION } from '../src/survival/hydration.js';
import { readFileSync } from 'node:fs';

const MPS = 310 / 1200;   // Oro-Medonte's trip clock: 2:30 PM to 7:40 PM over 20 minutes of play
const rig = (value, o = {}) => {
  const player = { velocity: { x: 0, z: 0 }, position: { x: 0, z: 0 }, loadFactor: 1, stumble(s) { this.stumbleFor = s; } };
  const fatigue = new Fatigue({ player, start: value });
  const hydration = { value: 80 };
  const toasts = [], sprains = [];
  const ex = new Exhaustion({ fatigue, player, hydration, notify: (t) => toasts.push(t), sprain: (w) => { sprains.push(w); return {}; }, rand: () => 0.5, ...o });
  ex.minutesPerSecond = MPS;
  const step = (secs, dt = 1 / 30) => { for (let t = 0; t < secs; t += dt) { fatigue.update(dt); ex.update(dt); } };
  return { player, fatigue, hydration, ex, toasts, sprains, step };
};

test('spent: no sprint, and a stumble every 30-60 s on the move (slowed 1.5 s); on a steep slope it can turn an ankle', () => {
  const r = rig(100); r.player.velocity.x = 1.4;
  r.step(29);
  assert.equal(r.ex.stumbles ?? 0, 0);
  r.step(32);
  assert.ok(r.ex.stumbles >= 1 && r.player.stumbleFor > 0, `stumbles ${r.ex.stumbles}`);
  assert.equal(r.player.spent, true);   // the player reads it: sprint locked (#396)
  const s = rig(100, { slopeAt: () => 0.6, rand: () => 0.1 }); s.player.velocity.x = 1.4; s.step(65);
  assert.ok(s.sprains.length >= 1 && /slope/.test(s.sprains[0]));
});

test('rest burns 20 game minutes of daylight for a full sit; coffee: -35 fatigue, +15 thirst, a crash 15 game minutes on', () => {
  const r = rig(100);
  r.ex.restHeld = true; r.step(0.5);
  assert.ok(r.ex.sitting);
  r.step(200);
  const mins = r.ex.log.find((l) => l.what === 'rest').world * MPS;
  assert.ok(Math.abs(mins - EXHAUST.rest.gameMinutes) < 1, `${mins.toFixed(1)} game min`);
  const c = rig(100);
  assert.equal(c.ex.coffee, 2);
  assert.ok(c.ex.drinkCoffee().ok);
  assert.ok(Math.abs(c.fatigue.value - 65) < 0.1 && c.hydration.value === 65);
  c.step(14.5 / MPS); assert.equal(c.ex.crashLeft, 0, 'no crash yet at 14.5 min');
  c.step(1 / MPS); assert.ok(c.ex.crashLeft > 0 || c.fatigue.value > 66, 'the crash at 15 min');
});

test('upset stomach: ~35% a drink, 2-4 game min later, ~20 game min, thirst ×2, stamina 60%, cramp stops, waves; thirst faster when exhausted', () => {
  const I = HYDRATION.illness;
  assert.equal(I.chance, 0.35); assert.equal(I.thirstMul, 2); assert.equal(I.staminaCap, 0.6); assert.equal(I.crampTime, 3);
  const player = { sprinting: false };
  const events = [];
  const h = new Hydration({ player, bottles: { get: () => 0, set() {} }, rand: () => 0.5 });
  h.minutesPerSecond = MPS; h.onIllness = (w) => events.push(w);
  h.catchIllness();
  const inc = h.illness.incubate * MPS;
  assert.ok(inc >= 2 && inc <= 4, `${inc} game min`);
  assert.ok(Math.abs(h.illness.left * MPS - 20) < 0.01);
  for (let t = 0; t < (inc + 20) / MPS + 2; t += 0.1) { h.update(0.1); if (h.ill) h.value = 80; }
  assert.ok(events.includes('start') && events.includes('end') && events.filter((e) => e === 'cramp').length >= 2, events.join(','));
  // tired: thirst faster
  const a = new Hydration({ player, bottles: { get: () => 0, set() {} } }), b = new Hydration({ player, bottles: { get: () => 0, set() {} } });
  b.getTired = () => true; a.update(10); b.update(10);
  assert.ok((80 - b.value) / (80 - a.value) > 1.4);
  // the player is held crouched in a cramp, and the sway and tint are wired
  const src = readFileSync(new URL('../src/player.js', import.meta.url), 'utf8');
  assert.match(src, /crampFor > 0/); assert.match(src, /sickSway/);
  assert.match(readFileSync(new URL('../src/survival/survival.js', import.meta.url), 'utf8'), /sick-tint/);
  const gym = readFileSync(new URL('../src/gyms/oroMedonteGym.js', import.meta.url), 'utf8');
  for (const k of ['Illness chance', 'Upset stomach lasts', 'Coffee count']) assert.match(gym, new RegExp(k));
});
