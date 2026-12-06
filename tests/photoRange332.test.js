// #332 Distance and fear shake in the creature-photo grade (Level 1's rangeRule).
import test from 'node:test';
import assert from 'node:assert/strict';
import { creatureQuality, rangeFactor, fearSteadiness, farFrom, PHOTO_RANGE } from '../src/evidence/photoEvidence.js';
import { gradeOf, reasonsFor } from '../src/evidence/quality.js';

const shot = (d, o = {}) => ({ distance: d, visible: 20, samples: 20, screenSize: Math.min(1, 1.25 / (2 * d * Math.tan(20 * Math.PI / 180))), headVisible: true, ...o });
const grade = (d, { light = 1, fear = 0, ...o } = {}) => { const q = creatureQuality({ shot: shot(d, o), light, steadiness: 1, rangeRule: true, fear }); return { g: gradeOf(q.Q).grade, q }; };

test('best within about 1.5 m and calm; a clear falloff beyond', () => {
  assert.equal(rangeFactor(1), 1); assert.equal(rangeFactor(PHOTO_RANGE.near), 1);
  for (let d = 2; d < 40; d += 1) assert.ok(rangeFactor(d + 1) <= rangeFactor(d), `falls off at ${d} m`);
  assert.equal(fearSteadiness(0), 1); assert.ok(fearSteadiness(100) <= 0.4);
  assert.ok(farFrom() > 8 && farFrom() < 10, `"too far" from ${farFrom()} m`);
});

test('close and calm: grade 3-4', () => {
  assert.equal(grade(1.5).g, 4); assert.ok(grade(3).g >= 3); assert.ok(grade(3, { light: 0.6 }).g >= 3);
});

test('a lured lamp showing (4-8 m, flashlight off, calm, lamp light) still reaches grade 2 with its head clear', () => {
  for (const d of [4, 5.5, 8]) for (const light of [0.45, 0.6]) { const { g, q } = grade(d, { light }); assert.ok(g >= 2 && q.diagnostic, `${d} m light ${light}: grade ${g}`); }
});

test('a far 10-25 m showing grades 1 and says too far with metres', () => {
  for (const d of [10, 14, 18, 25]) { const { g, q } = grade(d); assert.equal(g, 1, `${d} m`); assert.ok(q.problems.some((p) => p.startsWith(`Too far (~${Math.round(d)} m)`)), q.problems.join(' | ')); assert.equal(q.heldBack[0].factor, 'far'); }
  assert.match(reasonsFor(grade(18).q).join(), /too far away \(~18 m\)/);
});

test('close while terrified is marked down for shake, and says so', () => {
  const calm = grade(1.5), scared = grade(1.5, { fear: 90 });
  assert.ok(scared.g <= 2 && scared.q.Q < calm.q.Q - 40, `${calm.q.Q} -> ${scared.q.Q}`);
  assert.ok(scared.q.problems[0].startsWith('Too shaky'));
  assert.equal(scared.q.heldBack[0].factor, 'shaky');
});

test('without the range rule (other levels) the grade is unchanged', () => {
  const a = creatureQuality({ shot: shot(18), light: 1, steadiness: 1 }), b = creatureQuality({ shot: shot(18), light: 1, steadiness: 1, fear: 90 });
  assert.equal(a.Q, b.Q); assert.equal(a.range, undefined);
});
