import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lightAt, nightAt } from '../src/maps/daylight.js';
import { ORO } from '../src/maps/oroMedonte.js';
import { GOUGER } from '../src/cryptids/profiles.js';
import { WoodsLife, WOODS } from '../src/wildlife/woodsLife.js';

// #421 The Oro-Medonte trip runs 5:30 PM into dark (9:40 PM) over 20 minutes; the Gouger lies up by day.
const C = ORO.dusk, hm = (h, m = 0) => h * 60 + m;

test('the trip clock: 5:30 PM to 9:40 PM in 20 real minutes, sunset 8:50, labelled dark', () => {
  assert.equal(C.startMin, hm(17, 30)); assert.equal(C.endMin, hm(21, 40)); assert.equal(C.seconds, 1200);
  assert.equal(C.label, 'dark'); assert.equal(C.sunsetMin, hm(20, 50));
});

test('light: afternoon, then the dusk grade to sunset, then fully dark by 9:40', () => {
  assert.deepEqual(lightAt(C.startMin, C), { progress: 0, past: 0 });
  assert.ok(lightAt(hm(19), C).progress < 0.7, 'still afternoon at 7 PM');
  assert.ok(lightAt(hm(20, 10), C).progress > 0.7 && lightAt(hm(20, 10), C).progress < 1, 'dusk at 8:10');
  assert.equal(lightAt(C.sunsetMin, C).progress, 1);
  assert.equal(lightAt(C.endMin, C, 180).past, 180, 'night at the deadline');
});

test('night: zero by day, rising from 8:30, full by 9:30', () => {
  assert.equal(nightAt(hm(18), C), 0); assert.equal(nightAt(hm(20, 30), C), 0);
  assert.ok(nightAt(hm(21), C) > 0.4 && nightAt(hm(21), C) < 1);
  assert.equal(nightAt(hm(21, 30), C), 1);
  assert.equal(nightAt(hm(21), { startMin: 0, endMin: 1 }), null, 'no sunset, no night');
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
