// #417 Survival messages and exhaustion: water counts every container, exhaustion never stops you within 20 m of the
// car, tired hands sway the raised camera from fatigue 85 (a spent photo is blurred, tilted and grades lower), and
// eating while very tired says food isn't the fix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hydration, HYDRATION, OUT_OF_WATER } from '../src/survival/hydration.js';
import { Health } from '../src/survival/health.js';
import { Fatigue } from '../src/survival/fatigue.js';
import { Exhaustion, EXHAUST } from '../src/survival/exhaustion.js';
import { TIRED_PHOTO } from '../src/hunt/photoCamera.js';

const water = (bottle, canteen, o = {}) => {
  let b = bottle;
  const h = new Hydration({ player: {}, health: new Health(), bottles: { get: () => b, set: (n) => { b = n; } }, canteen: true, rand: () => 0.99 });
  h.canteen.litres = canteen; h.canteen.safe = o.safe ?? true;
  return { h, bottle: () => b };
};

test('an empty canteen with water in the bottle says so: "Canteen empty, 1.0 L left in bottle"', () => {
  const { h } = water(1, 0);
  assert.equal(h.waterSummary(), 'Canteen empty, 1.0 L left in bottle');
  const r = h.act();
  assert.ok(r.ok && r.src === 'bottle');
  assert.match(r.text, /Canteen empty, 0\.75 L left in bottle/);
  assert.equal(water(0, 0.75, { safe: true }).h.waterSummary(), 'Bottle empty, canteen 0.75 L (treated)');
  assert.equal(water(0.5, 1).h.waterSummary(), '0.5 L in bottle, canteen 1.0 L (treated)');
  assert.equal(water(0, 0).h.waterSummary(), 'Out of water');
});

test('Q drinks from whatever holds water, even the last drops under a full swallow', () => {
  const a = water(0.1, 0.5);
  const r = a.h.act();
  assert.ok(r.ok);
  assert.equal(a.bottle(), 0);
  assert.ok(Math.abs(a.h.canteen.litres - 0.35) < 1e-9, `canteen ${a.h.canteen.litres}`);
  const b = water(0.1, 0);
  assert.ok(b.h.act().ok, 'a 0.1 L dribble is still a drink');
  assert.equal(b.h.act().text, OUT_OF_WATER);
  assert.equal(water(1, 0).h.drinkable, 1, 'the HUD total is every container');
});

const rig = (value, pos = { x: 0, z: 0 }) => {
  const player = { velocity: { x: 3, z: 0 }, position: { ...pos }, loadFactor: 1 };
  const fatigue = new Fatigue({ player, start: value });
  const toasts = [], sprains = [];
  const ex = new Exhaustion({ fatigue, player, hydration: { value: 80 }, notify: (t) => toasts.push(t), sprain: (w) => { sprains.push(w); return {}; },
    rand: () => 0, onRock: () => true, slopeAt: () => 1, carAt: () => ({ x: 0, z: 0 }) });
  const step = (secs, dt = 1 / 30) => { for (let t = 0; t < secs; t += dt) { fatigue.value = value; ex.update(dt); } };
  return { player, fatigue, ex, toasts, sprains, step };
};

test('spent within 20 m of the car: no stumbles, no turned ankles, no drift; you can make it to the car', () => {
  const near = rig(100, { x: 12, z: 5 });
  near.step(120);
  assert.equal(near.ex.spent, true);
  assert.equal(near.ex.nearCar, true);
  assert.equal(near.ex.stumbles ?? 0, 0);
  assert.equal(near.sprains.length, 0);
  assert.equal(near.player.drift, 0);
  assert.ok(near.ex.vignette <= EXHAUST.carVignette + 1e-6, 'you can still see the car');
  assert.ok(near.toasts.some((t) => /car is right here/.test(t) && /H/.test(t)));
  const far = rig(100, { x: 40, z: 0 });
  far.step(120);
  assert.ok((far.ex.stumbles ?? 0) > 0 || far.sprains.length > 0, 'away from the car spent still bites');
});

test('the raised camera sways from fatigue 85, more toward 100; lowered it does not', () => {
  const speed = (f, raise = 1) => { const r = rig(f); const cam = { rotation: { x: 0, y: 0, z: 0 } }; let peak = 0;
    for (let i = 0; i < 600; i++) { cam.rotation.x = cam.rotation.y = cam.rotation.z = 0; r.ex.applySway(1 / 60, cam, raise, 1); peak = Math.max(peak, Math.abs(cam.rotation.y)); }
    return { peak, shake: r.ex.photoShake }; };
  assert.equal(speed(80).peak, 0);
  const s90 = speed(90), s100 = speed(100);
  assert.ok(s90.peak > 0 && s100.peak > s90.peak * 2, `90: ${s90.peak}, 100: ${s100.peak}`);
  assert.equal(speed(100, 0).peak, 0, 'only the raised camera sways');
  const hidden = rig(100).ex.applySway(0.5, null, 1, 0.5);
  assert.ok(Math.abs(hidden.yaw) > 0, 'the comfort share the screen hides goes back into the photo');
});

test('a photo taken spent grades lower; eating very tired says food won\'t fix it', () => {
  assert.ok(TIRED_PHOTO.scoreMul < 1 && /Blurred and tilted/.test(TIRED_PHOTO.problem));
  const spent = rig(100); spent.step(0.1);
  assert.ok(spent.ex.photoShake >= EXHAUST.spentShake, 'spent hands add blur to the shot');
  assert.match(rig(90).ex.eatAdvice(), /Food won't fix this\. Rest .* coffee .* will\./);
  assert.equal(rig(60).ex.eatAdvice(), null);
});
