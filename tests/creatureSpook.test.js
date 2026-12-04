import test from 'node:test';
import assert from 'node:assert/strict';
import { SPOOK, spookStep, watchRate } from '../src/l01/creatureSpook.js';
import { bumpsAt } from '../src/l01/debrisBump.js';

const base = { dist: 8, speed: 0, sprinting: false, crouching: false, inWater: 'dry', beam: 0, torchOn: false, torchLow: false, rushing: false, loud: false, bumps: 0 };
const run = (inp, secs, opts) => { const s = { level: 0 }; for (let t = 0; t < secs; t += 0.1) spookStep(s, inp, 0.1, opts); return s; };

test('sprinting near it spooks it within a few seconds', () => {
  const s = run({ ...base, speed: 5, sprinting: true }, 2.5);
  assert.equal(s.level, 1); assert.equal(s.why, 'you sprinted');
});

test('crouch-walking with the torch off never spooks it, and calms it', () => {
  const s = { level: 0.6 };
  for (let t = 0; t < 5; t += 0.1) spookStep(s, { ...base, speed: 1, crouching: true }, 0.1);
  assert.ok(s.level < 0.6 - 0.5 * 5 * (SPOOK.crouchFall + SPOOK.darkFall) + 1e-6, `calmed to ${s.level}`);
  assert.equal(run({ ...base, speed: 1, crouching: true }, 30).level, 0);
});

test('the beam on it tops it out in about a second, before the first photo too (#293: no free pass)', () => {
  assert.equal(run({ ...base, beam: 1, torchOn: true }, 1.2).level, 1);
  assert.equal(run({ ...base, beam: 1, torchOn: true }, 1.2, { forgiving: true }).level, 1);
});

test('splashing, a clatter and distance', () => {
  assert.ok(run({ ...base, speed: 1.5, inWater: 'shallow' }, 1).level > run({ ...base, speed: 1.5, inWater: 'shallow', crouching: true }, 1).level);
  const s = spookStep({ level: 0 }, { ...base, speed: 1.5, bumps: 1 }, 0.016);
  assert.equal(s.why, 'you knocked into some junk');
  assert.equal(run({ ...base, dist: 40, speed: 5, sprinting: true }, 5).level, 0);   // out of earshot
});

test('the watch clock runs slow when it is calm', () => {
  assert.equal(watchRate(0), SPOOK.calmRate);
  assert.equal(watchRate(1), 1);
});

test('knocking junk: upright at walking speed clatters once, crouched never', () => {
  const items = [{ x: 0, z: 0, r: 0.4 }];
  assert.equal(bumpsAt(items, { x: 0.3, z: 0 }, { speed: 1.4, crouching: true }, 0).length, 0);
  assert.equal(bumpsAt(items, { x: 0.3, z: 0 }, { speed: 1.4, crouching: false }, 0).length, 1);
  assert.equal(bumpsAt(items, { x: 0.3, z: 0 }, { speed: 1.4, crouching: false }, 1).length, 0);   // not again so soon
  assert.equal(bumpsAt(items, { x: 2, z: 0 }, { speed: 1.4, crouching: false }, 9).length, 0);
});
