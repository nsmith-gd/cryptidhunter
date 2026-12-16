import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lightAt, nightAt } from '../src/maps/daylight.js';
import { elapsedAt } from '../src/hunt/huntLoop.js';
import { ORO } from '../src/maps/oroMedonte.js';
import { GOUGER } from '../src/cryptids/profiles.js';
import { WoodsLife, WOODS } from '../src/wildlife/woodsLife.js';

// #421 The Oro-Medonte trip runs 5:30 PM into dark (9:40 PM) over 20 minutes; the Gouger lies up by day.
const C = ORO.dusk, hm = (h, m = 0) => h * 60 + m;

test('the trip clock: 5:30 PM to 9:40 PM in 20 real minutes, labelled dark; #441 (on #438\'s light) sunset light 7:15, light failing from 7:45, night by 8:15', () => {
  assert.equal(C.startMin, hm(17, 30)); assert.equal(C.endMin, hm(21, 40)); assert.equal(C.seconds, 1200);
  assert.equal(C.label, 'dark'); assert.equal(C.sunsetMin, hm(19, 15)); assert.equal(C.failsMin, hm(19, 45)); assert.equal(C.darkMin, hm(20, 15));
  const realMin = (m) => elapsedAt(m, C) / 60;
  assert.ok(realMin(C.failsMin) > 8 && realMin(C.failsMin) < 9.5, `#457 the light fails about 8.7 real minutes in (${realMin(C.failsMin).toFixed(1)})`);
  assert.ok(realMin(C.darkMin) > 10 && realMin(C.darkMin) < 11, `#457 night about 10.5 real minutes in (${realMin(C.darkMin).toFixed(1)})`);
});

test('light (the generic curve, for trips without a grade of their own): dusk to sunset, then dark by the end', () => {
  const C = { ...ORO.dusk, sunsetMin: hm(18, 15) };   // a trip whose sunset comes within 75 min of its start
  assert.ok(lightAt(C.startMin, C).progress >= 0.7, 'already the dusk grade at the start');
  assert.equal(lightAt(C.sunsetMin, C).progress, 1);
  assert.equal(lightAt(C.endMin, C, 180).past, 180, 'night at the deadline');
});

test('night: zero by day, rising from last light (7:45), full by 8:15', () => {
  assert.equal(nightAt(hm(17, 30), C), 0); assert.equal(nightAt(hm(19, 45), C), 0);
  assert.ok(nightAt(hm(20, 5), C) > 0.4 && nightAt(hm(20, 5), C) < 1);
  assert.equal(nightAt(hm(20, 15), C), 1);
  assert.equal(nightAt(hm(21), { startMin: 0, endMin: 1 }), null, 'no sunset, no night');
  assert.equal(nightAt(hm(20, 30), { sunsetMin: hm(20, 50) }), 0, 'without failsMin/darkMin: 20 min before sunset');
});

test('the Gouger is nocturnal: it wakes as the light fails and leaves few signs by day', () => {
  const N = GOUGER.nocturnal;
  assert.ok(N && N.wakes > 0 && N.wakes < 0.5 && N.daySignRate < 0.5 && N.oldHead >= 3600);
});

test('the woods thin out at dusk (the same creatures go first) and come back with the knob', () => {
  const critter = (rank) => ({ rank, ctx: {}, o: { visible: true } });
  const wl = new WoodsLife({ scene: { add() {}, remove() {} }, wildlife: { critters: [0.1, 0.25, 0.5, 0.8].map(critter) }, ctx: { rand: () => 0.5, heightAt: () => 0 } });
  for (const [c, r] of wl.wildlife.critters.map((c, i) => [c, [0.1, 0.25, 0.5, 0.8][i]])) c.rank = r;
  wl.setDensity(1);
  assert.equal(wl.wildlife.critters.filter((c) => !c.off).length, 4);
  wl.setNight(1);
  assert.ok(Math.abs(wl.out - WOODS.dusk.thin) < 1e-9);
  assert.deepEqual(wl.wildlife.critters.map((c) => !c.off), [true, true, false, false]);
  wl.setNight(0);
  assert.equal(wl.wildlife.critters.filter((c) => !c.off).length, 4);
});

test('the dusk startle: never by day; at dusk, walking, something bursts out within a few metres', () => {
  const said = [], scares = [];
  const wl = new WoodsLife({ scene: { add() {}, remove() {} }, wildlife: { critters: [] },
    ctx: { rand: () => 0.3, heightAt: () => 0, walkable: () => true, captions: { say: (t) => said.push(t) }, startle: (a) => scares.push(a) } });
  const player = { position: { x: 0, y: 0, z: 0 }, velocity: { x: 1.4, z: 0 } };
  for (let i = 0; i < 2000; i++) wl.update(0.1, player);
  assert.equal(scares.length, 0, 'none by day');
  wl.setNight(0.6);
  for (let i = 0; i < 2000; i++) wl.update(0.1, player);
  assert.ok(scares.length >= 1 && scares.length <= 6, `${scares.length} startles in 200 s`);
  assert.ok(said.some((t) => /bursts out of the brush/.test(t)));
});
