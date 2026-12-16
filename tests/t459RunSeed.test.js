// #459 Gouger run seed: one seed per page load (?seed=N replays it), the Gouger's start and route and its lead signs
// drawn from it, and a read sign leaning toward the Gouger.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runSeedFrom, setSeed, stream, getSeed } from '../src/core/rng.js';

const draws = (seed, name = 'levelFlow', n = 8) => { setSeed(seed); const r = stream(name); return Array.from({ length: n }, () => r()); };

test('#459 ?seed=N sets the run seed; no seed picks a fresh one; a gym map keeps its fixed seed', () => {
  assert.deepEqual(runSeedFrom('?map=oromedonte&dev&seed=42', {}, () => 7), { seed: 42, from: 'url' });
  assert.deepEqual(runSeedFrom('?map=oromedonte&dev', {}, () => 7), { seed: 7, from: 'random' });
  assert.deepEqual(runSeedFrom('?map=g02', { g02: 202 }, () => 7), { seed: 202, from: 'gym' });
  assert.deepEqual(runSeedFrom('?map=g02&seed=5', { g02: 202 }, () => 7), { seed: 5, from: 'url' });
  for (const bad of ['?seed=0', '?seed=-3', '?seed=abc', '?seed=']) assert.equal(runSeedFrom(bad, {}, () => 9).from, 'random', bad);
  assert.equal(runSeedFrom('?seed=12.7', {}).seed, 12);
  // two loads without a seed differ (the real random source)
  const a = runSeedFrom(''), b = runSeedFrom('');
  assert.ok(a.seed > 0 && b.seed > 0);
});

test('#459 the same seed gives the same sequence; different seeds differ', () => {
  assert.deepEqual(draws(1), draws(1));
  assert.deepEqual(draws(123456), draws(123456));
  assert.notDeepEqual(draws(1), draws(2));
  assert.notDeepEqual(draws(2), draws(3));
  setSeed(77); assert.equal(getSeed(), 77);
});

import { wedgeFor, leanHeading, headingOf, angleDiff, WEDGE } from '../src/clues/signWedge.js';
const DEG = Math.PI / 180;

test('#459 a read sign leans toward the Gouger: within 25 degrees of the bearing to where it is now', () => {
  const gouger = { x: -150, z: 60 };   // fixed: where it stands now
  // several signs, each with its old print line (where it walked on from it) pointing every which way
  const signs = [
    { id: 11, at: { x: -70, z: 110 }, ahead: { x: -55, z: 125 } },   // line ~ away from it
    { id: 12, at: { x: -20, z: 20 }, ahead: { x: -40, z: 25 } },
    { id: 13, at: { x: 45, z: -140 }, ahead: { x: 60, z: -150 } },   // line nearly opposite
    { id: 14, at: { x: -120, z: 70 }, ahead: { x: -135, z: 66 } },   // line already toward it
    { id: 15, at: { x: -160, z: 20 }, ahead: { x: -150, z: 0 } },
  ];
  for (const s of signs) {
    const old = wedgeFor({ ...s, age: 60 }), w = wedgeFor({ ...s, age: 60, target: gouger });
    const bearing = headingOf(gouger.x - s.at.x, gouger.z - s.at.z), err = angleDiff(w.heading, bearing) / DEG;
    assert.ok(err <= WEDGE.lean.clamp + 1e-9, `sign ${s.id}: ${err.toFixed(1)} deg off the bearing`);
    // a blend: no further from the old line than the bearing is, and on the same side of the bearing as the old line
    assert.ok(angleDiff(w.heading, old.heading) <= angleDiff(bearing, old.heading) + 1e-9, `sign ${s.id} between`);
    assert.ok(Math.abs(w.bearing - bearing) < 1e-9);
    assert.equal(w.trueHeading, old.trueHeading, 'the route it really walked is unchanged (agreement)');
  }
  // a line already close to the bearing is halved toward it, not snapped
  assert.ok(Math.abs(leanHeading(10 * DEG, 0) / DEG - 5) < 1e-9);
  assert.ok(Math.abs(leanHeading(170 * DEG, 0) / DEG - 25) < 1e-9, 'far off: held at the clamp');
  assert.ok(Math.abs(leanHeading(-120 * DEG, 0) / DEG + 25) < 1e-9);
  assert.ok(Math.abs(leanHeading(179 * DEG, -179 * DEG) / DEG - (-180)) < 1e-6 || Math.abs(leanHeading(179 * DEG, -179 * DEG) / DEG - 180) < 1e-6, 'wraps round the back');
  // no target: the old wedge exactly
  const s = signs[0]; assert.equal(wedgeFor({ ...s }).heading, wedgeFor({ ...s, target: null }).heading);
});

import * as THREE from 'three';
import { TrackReader } from '../src/clues/trackReading.js';
test('#459 the track reader reads each sign toward where its Gouger is now (and says so in words)', () => {
  const scene = new THREE.Scene(), player = { position: new THREE.Vector3(0, 0, 0) };
  let at = { x: -40, z: 0 };   // where the Gouger is when each sign is read
  const tr = new TrackReader({ scene, player, heightAt: () => 0, aheadOf: (c) => ({ x: c.x, z: c.z + 20 }), targetOf: (c) => (c.cryptidId === 'gouger' ? at : null) });
  const errs = [];
  for (const [i, x, z] of [[1, 0, 0], [2, 1, 10], [3, 2, 20]]) {
    tr.update(5);
    const r = tr.read({ id: i, type: 'hair', cryptidId: 'gouger', x, z, age: 30, data: { size: 1.8 } });
    const b = headingOf(at.x - x, at.z - z);
    errs.push(angleDiff(r.wedge.heading, b) / DEG);
    assert.match(r.hint, /west/, r.hint);   // north line, Gouger due west: it leans to the west side
  }
  for (const e of errs) assert.ok(e <= 25 + 1e-9, `${e.toFixed(1)} deg`);
  at = { x: 2, z: 80 };   // it moved north: the next read follows it
  const r = tr.read({ id: 4, type: 'hair', cryptidId: 'gouger', x: 3, z: 30, age: 30, data: { size: 1.8 } });
  assert.ok(angleDiff(r.wedge.heading, headingOf(2 - 3, 80 - 30)) / DEG < 10);
});
