// #331 The light-hold threat: a held beam makes it rear and charge; a charge adds +50 fear and knocks you out above 60;
// the terror countdown is 8 s with the heart speeding up over all of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BLUFF, BLUFF_FAST } from '../src/l01/tunnelMonster.js';
import { FAINT } from '../src/l01/faint.js';
import { heartFor } from '../src/l01/fearSounds.js';

test('about 2.5 s of beam at any range up to about 15 m sets it off, then about 2 s of rear-up', () => {
  assert.ok(BLUFF.holdTime >= 2 && BLUFF.holdTime <= 3, `${BLUFF.holdTime}`);
  assert.ok(BLUFF.holdDist >= 14 && BLUFF.holdDist <= 16, `${BLUFF.holdDist}`);
  assert.ok(BLUFF.warn >= 1.5 && BLUFF.warn <= 2.5);
  assert.equal(BLUFF_FAST.holdTime, BLUFF.holdTime, '?threat=fast keeps the same hold');
});

test('a charge that connects adds 50 fear; above 60 it knocks you out', () => {
  assert.equal(BLUFF.chargeFear, 50);
  assert.equal(BLUFF.faintAbove, 60);
  // the rule as main.js applies it
  const hit = (f) => (f > BLUFF.faintAbove ? 'fainted' : Math.min(100, f + BLUFF.chargeFear));
  assert.equal(hit(20), 70);
  assert.equal(hit(70), 'fainted');
  assert.equal(hit(60), 100, 'exactly 60 is not above it');
});

test('the terror countdown is 8 s and the heart keeps speeding up across it', () => {
  assert.equal(FAINT.terror.secs, 8);
  const bpm = [0, 0.25, 0.5, 0.75, 1].map((p) => heartFor(100, 0, undefined, 0, p).bpm);
  for (let i = 1; i < bpm.length; i++) assert.ok(bpm[i] > bpm[i - 1], bpm.join(' < '));
  assert.ok(bpm[4] - bpm[0] >= 40, `${bpm[0]} -> ${bpm[4]}`);
});
