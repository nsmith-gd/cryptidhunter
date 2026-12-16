// #461 Self-care calms fear: crouched and still, eating or drinking brings fear down by a clear chunk over 3 s.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SteadySelf, STEADY } from '../src/survival/steady.js';

const rig = ({ crouching = true, speed = 0, threat = null } = {}) => {
  const fear = { value: 80 }, dread = { value: 60 }, notes = [];
  const player = { crouching, velocity: { x: speed, z: 0 } };
  let t = threat;
  const s = new SteadySelf({ fear, dread, player, threat: () => t, notify: (m) => notes.push(m) });
  const run = (secs) => { for (let i = 0; i < secs * 30; i++) s.update(1 / 30); };
  return { s, fear, dread, player, notes, run, setThreat: (v) => { t = v; } };
};

test('crouched and still, a bite or a drink: fear about 18 lower over 3 s, the heartbeat (dread) eases, "You steady yourself"', () => {
  const r = rig();
  assert.ok(r.s.start('eat'));
  assert.equal(r.notes[0], 'You steady yourself');
  r.run(1.5); assert.ok(r.fear.value < 80 && r.fear.value > 62, 'over the action, not at once');
  r.run(2);
  assert.ok(Math.abs(r.fear.value - (80 - STEADY.fear)) < 0.5, `${r.fear.value}`);
  assert.ok(STEADY.fear >= 15 && STEADY.fear <= 20);
  assert.ok(Math.abs(r.dread.value - (60 - STEADY.dread)) < 0.5);
});

test('standing or walking while you eat or drink: only a small calm', () => {
  const r = rig({ crouching: false, speed: 1.4 });
  r.s.start('drink'); r.run(4);
  const drop = 80 - r.fear.value;
  assert.ok(drop > 2 && drop < 6, `${drop}`);
  assert.match(r.notes[0], /edge off/);
});

test('not with the Gouger in view or charging; and it stops if it comes into view mid-way', () => {
  const r = rig({ threat: 'Sidehill Gouger is right there' });
  assert.equal(r.s.start('eat'), false); r.run(3);
  assert.equal(r.fear.value, 80); assert.match(r.notes[0], /can't settle/);
  const q = rig(); q.s.start('eat'); q.run(1); q.setThreat('Sidehill Gouger is coming at you'); q.run(2);
  assert.ok(q.fear.value > 80 - STEADY.fear / 2, `${q.fear.value}`);
});

test('just after an attack (fear high) it still works: nothing but a creature in view stops it', () => {
  const r = rig(); r.fear.value = 100; r.s.start('drink'); r.run(3.5);
  assert.ok(r.fear.value <= 100 - STEADY.fear + 0.5);
});
