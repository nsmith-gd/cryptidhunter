import test from 'node:test';
import assert from 'node:assert/strict';
import { TEACH126, SurvivalTeacher, packLitres, fits, bearingDeg, compassWord, compassStrip, nearestPlace, BATTERY_WARNING } from '../src/l01/survivalTeach.js';

test('compass: north is -z, east is +x', () => {
  assert.equal(compassWord(bearingDeg(0, -1)), 'N');
  assert.equal(compassWord(bearingDeg(1, 0)), 'E');
  assert.equal(compassWord(bearingDeg(0, 1)), 'S');
  assert.equal(compassWord(bearingDeg(-1, -1)), 'NW');
  assert.equal(compassStrip(0), 'W · NW · [N] · NE · E');
});

test('pack: litres add up and a full pack refuses more until you eat', () => {
  const s = { food: { soupFlask: 4 }, bottles: 1, dryChanges: 1, spares: 1 };
  assert.ok(packLitres(s) >= 11 && packLitres(s) <= TEACH126.pack.capacity);
  assert.equal(fits(s, 1.2), false);
  s.food.soupFlask = 3;
  assert.equal(fits(s, 1.2), true);
});

test('teacher: each threshold hints once, in the moment it is crossed', () => {
  const t = new SurvivalTeacher();
  const base = { energy: 80, food: 1, core: 37, wetness: 0, battery: 1, spares: 1, packRatio: 0.4, newPlace: false, nearestFound: null };
  assert.equal(t.step(1, base), null);
  assert.equal(t.step(1, { ...base, energy: 55 }).id, 'hunger');
  assert.equal(t.step(1, { ...base, energy: 50 }), null);   // once only
  assert.equal(t.step(1, { ...base, core: 36.2 }).id, 'cold');
  assert.equal(t.step(1, { ...base, battery: 0.4 }).id, 'torchHalf');
  assert.equal(t.step(1, { ...base, battery: 0.1 }).id, 'torchLow');
  assert.equal(t.step(1, { ...base, packRatio: 0.9 }).id, 'pack');
});

test('teacher: lost only after a while away from every place you have found', () => {
  const t = new SurvivalTeacher();
  const base = { energy: 80, food: 1, core: 37, wetness: 0, battery: 1, spares: 1, packRatio: 0.4 };
  const far = nearestPlace([{ name: 'the junction', x: 0, z: -30 }], 0, 0);
  assert.equal(far.word, 'N');
  assert.equal(t.step(30, { ...base, newPlace: false, nearestFound: far }), null);
  const h = t.step(60, { ...base, newPlace: false, nearestFound: far });
  assert.equal(h.id, 'lost');
  assert.match(h.text, /the junction is 30 m N/);
});

test('#330 battery warning: after about 20 s of light, again at 50% and at 25%, each once', () => {
  const t = new SurvivalTeacher();
  const base = { energy: 80, food: 1, core: 37, wetness: 0, battery: 1, spares: 1, packRatio: 0.4, newPlace: true, nearestFound: null, torchOn: true };
  assert.equal(t.step(1, { ...base, torchOnFor: 10 }), null);
  const first = t.step(1, { ...base, torchOnFor: 20 });
  assert.equal(first.id, 'torchFirst'); assert.match(first.text, /switch it off \(F\) in lit areas/);
  assert.equal(t.step(1, { ...base, torchOnFor: 30 }), null);
  assert.match(t.step(1, { ...base, battery: 0.5 }).text, /50%.*switch it off \(F\)/);
  assert.equal(t.step(1, { ...base, battery: 0.4 }), null);
  assert.match(t.step(1, { ...base, battery: 0.25 }).text, /25%.*switch it off \(F\)/);
  assert.equal(t.step(1, { ...base, battery: 0.1 }).id, 'torchLow');
  assert.ok(!/torch/i.test(BATTERY_WARNING));
});
