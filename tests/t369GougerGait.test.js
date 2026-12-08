// #369 The gouger's gait reads the ground across it: level and even on a hillside that matches its legs (short side
// uphill), the full lean and a hobble on flat ground, an even worse lean with its short legs downhill (clamped).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gaitFor, CROUCH_MAX } from '../src/cryptids/gougerModel.js';

const ROLL = -0.3;   // leans toward its short (left) side on flat ground

test('#369 flat ground: the full lean and a full hobble', () => {
  const g = gaitFor(ROLL, 0);
  assert.equal(g.lean, ROLL); assert.equal(g.hobble, 1); assert.equal(g.hill, 0);
});

test('#369 its own hillside (short legs uphill): stands level, no hobble', () => {
  const g = gaitFor(ROLL, ROLL);
  assert.equal(g.lean, 0); assert.equal(g.hobble, 0); assert.equal(g.hill, 1);
});

test('#369 half the slope: half the lean and half the hobble', () => {
  const g = gaitFor(ROLL, ROLL / 2);
  assert.ok(Math.abs(g.lean - ROLL / 2) < 1e-9 && Math.abs(g.hobble - 0.5) < 1e-9);
});

test('#369 short legs downhill: leans further, clamped at twice the flat lean', () => {
  const g = gaitFor(ROLL, -ROLL);
  assert.equal(g.lean, 2 * ROLL); assert.equal(g.hobble, 1.5); assert.equal(g.hill, 0);
});

test('#372 a slope steeper than its legs: it stays level and folds its short (uphill) legs', () => {
  const g = gaitFor(ROLL, 2 * ROLL);
  assert.ok(Math.abs(g.lean) < 1e-9); assert.ok(Math.abs(g.crouch - -ROLL) < 1e-9); assert.equal(g.hobble, 0); assert.equal(g.hill, 1);
});

test('#372 steeper than the crouch can take: the body tips with the ground, feet still flush', () => {
  const g = gaitFor(ROLL, 4 * ROLL);
  assert.equal(g.crouch, CROUCH_MAX); assert.ok(Math.abs(g.lean + g.crouch - (ROLL - 4 * ROLL)) < 1e-9);
});

test('#372 flat ground and its own hillside: no crouch', () => {
  assert.equal(gaitFor(ROLL, 0).crouch, 0); assert.equal(gaitFor(ROLL, ROLL).crouch, 0);
});
