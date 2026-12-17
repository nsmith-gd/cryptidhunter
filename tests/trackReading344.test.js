// #344 Predictive track reading: worked out from the found signs only; contour read for the Gouger, straight for deer.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readTrack, predictPath, coneContains, alongSlope, READING, TrackReader } from '../src/clues/trackReading.js';

// A hillside rising to the north-west in a bowl: contours curve, so a contour read bends.
const H = (x, z) => 0.002 * (x * x + z * z) - 0.15 * z;
const pair = (id, x, z, rotationY, extra = {}) => ({ id, type: 'footprint', x, z, rotationY, data: { length: 0.2, width: 0.13, uneven: 0.6, pair: true, up: 1, ...extra } });
const deer = (id, x, z) => ({ id, type: 'deerTrack', x, z, rotationY: 0, data: {} });
const turn = (c) => { const a = Math.atan2(c[1].x - c[0].x, c[1].z - c[0].z), b = Math.atan2(c.at(-1).x - c.at(-2).x, c.at(-1).z - c.at(-2).z); return Math.abs(((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI); };

test('#344 two lopsided pairs: a line back and a contour cone that bends with the slope; words read the gait', () => {
  // Walking east along the slope (the uphill is north, -z... here H rises toward -z: uphill north).
  const a = pair(1, 0, 10, -Math.PI / 2), b = pair(2, 3, 10, -Math.PI / 2);
  const r = readTrack(b, a, H);
  assert.ok(r.contour && r.centre.length === Math.round(READING.coneLength / READING.step) + 1);
  assert.deepEqual(r.from, { x: 0, z: 10 });
  assert.ok(r.along > 0.9, 'its signs run along the slope');
  assert.ok(turn(r.centre) > 0.15, `bends with the contour (${turn(r.centre).toFixed(2)} rad)`);
  assert.match(r.hint, /^Lopsided pair, short side uphill: it's walking the contour heading [a-z-]+\.$/);
  assert.doesNotMatch(r.hint, /\d/, 'no distances or destinations');
});

test('#344 deer prints read straight, even on the same slope', () => {
  const r = readTrack(deer(2, 3, 10), deer(1, 0, 10), H);
  assert.equal(r.contour, false);
  assert.ok(turn(r.centre) < 1e-9);
  assert.match(r.hint, /^Deer: two even hoof halves, the same size on both sides/);   // #410 the read says what they are
});

test('#344 the reading takes nothing but the two signs (and the ground): same inputs, same cone', () => {
  const a = pair(1, 0, 10, -Math.PI / 2), b = pair(2, 3, 10, -Math.PI / 2);
  assert.deepEqual(readTrack(b, a, H).centre, readTrack({ ...b }, { ...a }, H).centre);
});

test('#344 one sign alone: no cone; climbing straight up the slope: no bend', () => {
  const one = readTrack(pair(1, 0, 10, -Math.PI / 2), null, H);
  assert.equal(one.centre, null);
  assert.match(one.hint, /Find the next sign/);
  const up = readTrack(pair(2, 0, 7, 0), pair(1, 0, 10, 0), H);   // heading north, straight uphill
  assert.ok(alongSlope(H, { x: 0, z: 7 }, { x: 0, z: -1 }) === 0 && turn(up.centre) < 1e-9);
  const back = readTrack(pair(2, 3, 10, Math.PI / 2), pair(1, 0, 10, Math.PI / 2), H);   // toes point west, you walked east
  assert.match(back.hint, /following it backwards/);
});

test('#344 the cone widens: near its tip only close points, far out a wide band', () => {
  const r = { centre: predictPath({ x: 0, z: 0 }, { x: 1, z: 0 }, () => 0, false) };
  assert.ok(coneContains(r, 2, 0.4) && !coneContains(r, 2, 1.5));
  assert.ok(coneContains(r, 24, 5) && !coneContains(r, 24, 7.5) && !coneContains(r, 40, 0));
});

test('#344 TrackReader keeps the last 2 readings and loses the line after 90 s or 40 m', () => {
  const scene = new THREE.Scene(), player = { position: new THREE.Vector3(0, 0, 10) };
  const tr = new TrackReader({ scene, player, heightAt: H });
  let lost = null; tr.onLost = (w) => { lost = w; };
  for (let i = 0; i < 4; i++) tr.read(pair(i + 1, i * 3, 10, -Math.PI / 2));
  assert.equal(tr.readings.length, 2);
  assert.equal(scene.getObjectByName('track-readings').children.length, 2);
  tr.update(60); assert.equal(tr.readings.length, 2);
  tr.update(31); assert.equal(tr.readings.length, 0); assert.equal(lost, 'time');
  tr.read(pair(9, 0, 10, -Math.PI / 2)); tr.read(pair(10, 3, 10, -Math.PI / 2));
  player.position.set(50, 0, 10); tr.update(0.1);
  assert.equal(tr.readings.length, 0); assert.equal(lost, 'far');
});
