// #410 The deer: they hear you by how you move, bound away, and leave even paired prints (never lopsided).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Deer, WOODS, hearRange, DEER_READ } from '../src/wildlife/woodsLife.js';
import { readTrack } from '../src/clues/trackReading.js';

const fakeClues = () => { const list = []; return { list, spawn: (type, o) => { const c = { type, ...o, x: o.position.x, z: o.position.z }; list.push(c); return c; }, remove: (c) => list.splice(list.indexOf(c), 1) }; };
let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const ctx = (clues) => ({ heightAt: () => 0, walkable: () => true, clues, rand });
const player = (x, z, v = 0, extra = {}) => ({ position: { x, z }, velocity: { x: v, z: 0 }, ...extra });

test('a deer hears running far, walking nearer, crouching only close', () => {
  assert.equal(hearRange(player(0, 0, 4, { sprinting: true })), WOODS.hear.run);
  assert.equal(hearRange(player(0, 0, 1.4)), WOODS.hear.walk);
  assert.equal(hearRange(player(0, 0, 1, { crouching: true })), WOODS.hear.crouch);
  assert.ok(WOODS.hear.crouch < WOODS.hear.walk && WOODS.hear.walk < WOODS.hear.run);
});

test('its walk before you came left even paired deer prints, through its via point', () => {
  const clues = fakeClues(), d = new Deer({ x: 0, z: 0, via: { x: 20, z: 0 } }, ctx(clues));
  d.prewalk(40);
  assert.ok(clues.list.length > 10);
  assert.ok(clues.list.every((c) => c.type === 'deerTrack' && c.cryptidId === 'deer' && c.data.pair && c.data.even && !c.data.uneven));
  assert.ok(clues.list.some((c) => Math.hypot(c.x - 20, c.z) < 3), 'passes its via point');
});

test('walking up to it, it bounds away from you and keeps a capped trail', () => {
  const clues = fakeClues(), d = new Deer({ x: 0, z: 0 }, ctx(clues));
  const p = player(-15, 0, 1.4);
  for (let i = 0; i < 60; i++) d.update(0.05, p);
  assert.equal(d.state, 'bound');
  assert.ok(d.x > 3, 'away from you');
  for (let i = 0; i < 4000; i++) d.update(0.05, player(-500, 0, 0));
  assert.ok(d.prints.length <= WOODS.keepPrints);
});

test('reading a deer print says it is a deer', () => {
  const r = readTrack({ id: 1, type: 'deerTrack', x: 0, z: 0, data: { pair: true, even: true }, rotationY: 0 }, null, () => 0);
  assert.equal(r.hint, DEER_READ);
});
