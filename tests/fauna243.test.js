import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Fauna, FAUNA, wallSpots, buildRat, buildBat } from '../src/l01/fauna.js';
import { buildGrid, cellToWorld, PLACES } from '../src/l01/tunnelLayout.js';

const make = () => { const ev = []; const f = new Fauna({ scene: new THREE.Scene(), grid: buildGrid(), rand: (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })(), onEvent: (t, d) => ev.push({ t, d }) }); return { f, ev }; };
const far = { x: 999, y: 1.6, z: 999 };

test('wall spots sit against walls on floor cells', () => {
  const s = wallSpots(buildGrid());
  assert.ok(s.length > 50);
  for (const p of s) assert.equal(Math.abs(p.ax) + Math.abs(p.az), 1);
});
test('rat groups placed, none near the start', () => {
  const g = buildGrid(), st = cellToWorld(PLACES.start);
  const f = new Fauna({ scene: new THREE.Scene(), grid: g, avoid: [st] });
  assert.equal(f.groups.length, FAUNA.rats.groups);
  for (const gr of f.groups) assert.ok(Math.hypot(gr.spot.x - st.x, gr.spot.z - st.z) > 14);
});
test('rats scatter when you come close, run and vanish into a crack, then regroup', () => {
  const { f, ev } = make(); const gr = f.groups[0];
  f.update(0.1, { pos: far }); assert.equal(gr.scattered, false);
  f.update(0.1, { pos: { x: gr.spot.x + 2, y: 1.6, z: gr.spot.z } });
  assert.equal(gr.scattered, true); assert.equal(ev[0].t, 'fauna-rats-scatter'); assert.equal(ev[0].d.why, 'you came close');
  for (let i = 0; i < 60; i++) f.update(0.1, { pos: far });
  assert.ok(gr.rats.every((r) => r.state === 'gone'));
  for (let i = 0; i < 300; i++) f.update(0.1, { pos: far });
  assert.equal(gr.scattered, false); assert.ok(gr.rats.every((r) => r.state === 'idle' && r.m.visible));
});
test('footsteps: a sprint scatters rats a walk does not', () => {
  const { f } = make(); const gr = f.groups[0], at = { x: gr.spot.x + 7, y: 1.6, z: gr.spot.z };
  f.update(0.1, { pos: at, noise: 0.45 }); assert.equal(gr.scattered, false);
  f.update(0.1, { pos: at, noise: 1 }); assert.equal(gr.scattered, true);
});
test('the bat roost bursts once per run', () => {
  const { f, ev } = make(); const r = f.roostAt;
  f.update(0.1, { pos: { x: r.x + 3, y: 1.6, z: r.z } });
  assert.equal(ev.filter((e) => e.t === 'fauna-bats-burst').length, 1);
  for (let i = 0; i < 50; i++) f.update(0.1, { pos: { x: r.x + 3, y: 1.6, z: r.z } });
  assert.equal(ev.filter((e) => e.t === 'fauna-bats-burst').length, 1);
  assert.ok(f.bats.every((b) => b.state === 'gone'));
  assert.equal(f.burstBats('again'), false);
  assert.equal(f.burstBats('gym', null, { force: true }), true);
});
test('the torch beam bursts the roost from range', () => {
  const { f } = make(); const r = f.roostAt;
  const cam = new THREE.PerspectiveCamera(); cam.position.set(r.x, 1.6, r.z + 10); cam.lookAt(r.x, r.y - 0.2, r.z); cam.updateMatrixWorld();
  f.update(0.1, { pos: cam.position, cam, torchOn: false }); assert.equal(f.batsDone, false);
  f.update(0.1, { pos: cam.position, cam, torchOn: true }); assert.equal(f.batsDone, true);
});
test('no amber eyeshine on the fauna', () => {
  for (const m of [buildRat(), buildBat()]) m.traverse((o) => { if (o.isMesh) assert.notEqual('#' + o.material.color.getHexString(), '#ffb020'); });
});
test('rats freeze in the torch beam, then bolt', () => {
  const { f } = make(); const gr = f.groups[0], r = gr.rats[0].m.position;
  const cam = new THREE.PerspectiveCamera(); cam.position.set(r.x - gr.spot.nx * 1.5 + gr.spot.ax * 7, 1.6, r.z - gr.spot.nz * 1.5 + gr.spot.az * 7); cam.lookAt(r.x, 0.05, r.z); cam.updateMatrixWorld();
  f.update(0.1, { pos: cam.position, cam, torchOn: true }); assert.equal(gr.scattered, false);
  for (let i = 0; i < 6; i++) f.update(0.1, { pos: cam.position, cam, torchOn: true });
  assert.equal(gr.scattered, true);
});
