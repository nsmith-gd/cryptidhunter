// #356 Reading a sign lays a wide, faint wedge roughly toward where the cryptid really went; bait taken leaves a sign.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WEDGE, wedgeFor, wedgeContains, buildWedgeMesh, angleDiff } from '../src/clues/signWedge.js';
import { TrackReader } from '../src/clues/trackReading.js';
import { BUILDERS, CLUE_TYPES } from '../src/clues/clueTypes.js';

const DEG = Math.PI / 180;
const flat = () => 0;
const hair = (id, x, z, age = 20) => ({ id, type: 'hair', x, z, age, data: { size: 1.8 } });

test('#356 one fresh sign: a 40-60 degree wedge that holds the true way, never a point', () => {
  for (let id = 1; id < 40; id++) {
    const w = wedgeFor({ id, at: { x: 0, z: 0 }, ahead: { x: 20, z: 0 }, age: 10 });
    assert.ok(w.angle >= 40 * DEG - 1e-9 && w.angle <= 60 * DEG + 1e-9, `angle ${w.angle / DEG}`);
    assert.ok(angleDiff(w.heading, Math.PI / 2) <= WEDGE.jitter * w.angle + 1e-9);   // nudged, but not far
    assert.ok(wedgeContains(w, 20, 0) && wedgeContains(w, 12, 1));
    assert.ok(!wedgeContains(w, -10, 0) && !wedgeContains(w, 0, 15) && !wedgeContains(w, 40, 0));
  }
});

test('#356 old signs: wider and dimmer; fresh agreeing signs: narrower, never under 40', () => {
  const fresh = wedgeFor({ id: 3, at: { x: 0, z: 0 }, ahead: { x: 0, z: 20 }, age: 5 });
  const old = wedgeFor({ id: 3, at: { x: 0, z: 0 }, ahead: { x: 0, z: 20 }, age: 900 });
  assert.ok(old.angle > fresh.angle && old.opacity < fresh.opacity);
  assert.ok(old.angle <= 60 * DEG + 1e-9);
  const e1 = wedgeFor({ id: 1, at: { x: 0, z: -20 }, ahead: { x: 2, z: 0 }, age: 30 });
  const e2 = wedgeFor({ id: 2, at: { x: 0, z: -10 }, ahead: { x: 1, z: 10 }, age: 25 });
  const agreed = wedgeFor({ id: 3, at: { x: 0, z: 0 }, ahead: { x: 0, z: 20 }, age: 5, earlier: [e1, e2] });
  assert.equal(agreed.agree, 2);
  assert.ok(agreed.angle < fresh.angle && agreed.angle >= WEDGE.min * DEG - 1e-9);
  const off = wedgeFor({ id: 4, at: { x: 30, z: 0 }, ahead: { x: 50, z: 0 }, age: 5, earlier: [e1, e2] });   // off their wedges, pointing another way
  assert.equal(off.agree, 0);
});

test('#356 TrackReader with the true route: a wedge per sign, no line back, words say "roughly"', () => {
  const scene = new THREE.Scene(), player = { position: new THREE.Vector3(0, 0, 0) };
  const route = (c) => ({ x: c.x + 3, z: c.z + 20 });   // it went north-ish (+z) from every sign
  const tr = new TrackReader({ scene, player, heightAt: flat, aheadOf: route });
  const r1 = tr.read(hair(1, 0, 0));
  assert.ok(r1.wedge && !r1.from && !r1.centre);
  assert.match(r1.hint, /roughly/);
  assert.equal(scene.getObjectByName('track-readings').getObjectByName('reading-line'), undefined);
  tr.update(5); const r2 = tr.read(hair(2, 1, 10));
  tr.update(5); const r3 = tr.read(hair(3, 2, 20));
  assert.ok(r3.wedge.angle < r1.wedge.angle, 'three fresh signs agree: narrower');
  assert.equal(tr.readings.length, 3);
  for (const r of [r1, r2, r3]) assert.ok(wedgeContains(r.wedge, r.at.x + 3, r.at.z + 20));
  // gone cold: no wedge, and it says so
  const cold = new TrackReader({ scene, player, heightAt: flat, aheadOf: () => null });
  const rc = cold.read(hair(9, 0, 0));
  assert.ok(!rc.wedge); assert.match(rc.hint, /cold/);
  // lost after a long while
  tr.update(WEDGE.lostAfter + 1); assert.equal(tr.readings.length, 0);
});

test('#356 the wedge mesh fans out and fades (no solid end)', () => {
  const w = wedgeFor({ id: 5, at: { x: 0, z: 0 }, ahead: { x: 0, z: 20 }, age: 0 });
  const m = buildWedgeMesh(w, flat), col = m.geometry.attributes.color;
  const n = col.count, rays = 15;
  assert.equal(col.getW(n - 1 - 7), 0);            // far ring: faded out
  assert.ok(col.getW(rays * 3 + 7) > 0.1);         // near the sign, on its centre line: visible
  assert.ok(col.getW(rays * 3) < col.getW(rays * 3 + 7));   // soft sides
});

test('#356 the torn-up bait spot is a sign with its own look', () => {
  assert.ok(CLUE_TYPES.baitTaken && BUILDERS.baitTaken);
  const g = BUILDERS.baitTaken({});
  assert.ok(g.isGroup && g.children.length > 0);
});
