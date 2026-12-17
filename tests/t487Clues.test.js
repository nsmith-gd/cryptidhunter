// #487 Unread signs get a soft rim within ~8 m (deer a cooler one, read signs none); the ground wedge is gone and the
// way a sign points shows as an on-screen heading arc instead.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ClueSystem } from '../src/clues/clueSystem.js';
import { OUTLINE, outlineKind, outlineStrength, wireOutlines } from '../src/clues/clueOutline.js';
import { TrackReader } from '../src/clues/trackReading.js';
import { relativeBearing } from '../src/ui/headingArc.js';
import * as wedge from '../src/clues/signWedge.js';

const types = ['footprint', 'hair', 'scat', 'scuff', 'deerTrack'];

test('#487 every Gouger sign and deer print gets a rim; the deer one is cooler; read signs lose it', () => {
  const scene = new THREE.Scene(), clues = new ClueSystem(scene), viewer = new THREE.Vector3(0, 0, 0);
  const rims = wireOutlines(clues);
  const made = types.map((t, i) => clues.spawn(t, { cryptidId: t === 'deerTrack' ? 'deer' : 'gouger', position: { x: i * 0.2, y: 0.001, z: 3 }, data: t === 'footprint' ? { uneven: true } : {} }));
  for (const c of made) assert.ok(c.outline, `${c.type} has a rim`);
  const warm = new THREE.Color(OUTLINE.quarry), cool = new THREE.Color(OUTLINE.deer);
  const deer = made.at(-1).outline.material.color, hair = made[1].outline.material.color;
  assert.ok(deer.b - deer.r > 0.1 && Math.abs(hair.r - warm.r) < 1e-6 && cool.b > warm.b);
  for (let i = 0; i < 60; i++) { clues.update(1 / 30); rims.update(1 / 30, viewer); }
  for (const c of made) assert.ok(c.outline.visible && c.outline.material.opacity > 0.4, `${c.type} rim shows at 3 m`);
  made[1].read = true;
  for (let i = 0; i < 60; i++) rims.update(1 / 30, viewer);
  assert.ok(!made[1].outline.visible, 'read: no rim');
  assert.ok(made[0].outline.visible, 'others keep theirs');
  // the clue system's own fade leaves the rim's opacity alone
  clues.update(1 / 30); assert.ok(made[0].outline.material.opacity > 0.4);
  // not the fox or the feather
  assert.equal(outlineKind({ type: 'foxTrack', cryptidId: 'fox' }), null);
  assert.equal(outlineKind({ type: 'owlFeather', cryptidId: 'owl' }), null);
});

test('#487 the rim shows within about 8 m and fades in as you come closer', () => {
  assert.equal(outlineStrength(9), 0);
  assert.equal(outlineStrength(OUTLINE.near), 0);
  assert.ok(outlineStrength(7) > 0 && outlineStrength(7) < outlineStrength(6));
  assert.equal(outlineStrength(OUTLINE.full), 1);
  assert.equal(outlineStrength(1), 1);
  const scene = new THREE.Scene(), clues = new ClueSystem(scene), rims = wireOutlines(clues);
  const c = clues.spawn('hair', { cryptidId: 'gouger', position: { x: 0, y: 0.001, z: 12 } });
  for (let i = 0; i < 60; i++) rims.update(1 / 30, new THREE.Vector3(0, 0, 0));
  assert.ok(!c.outline.visible, '12 m away: no rim');
});

test('#487 reading a sign puts nothing on the ground and hands its heading to the arc', () => {
  assert.equal(wedge.buildWedgeMesh, undefined);
  const scene = new THREE.Scene(), player = { position: new THREE.Vector3(0, 0, 0) }, seen = [];
  const tr = new TrackReader({ scene, player, heightAt: () => 0, aheadOf: (c) => ({ x: c.x + 20, z: c.z }) });
  tr.onHeading = (h) => seen.push(h);
  const r = tr.read({ id: 1, type: 'hair', x: 0, z: 0, age: 20, data: {} });
  let meshes = 0; scene.traverse((o) => { if (o.isMesh) meshes++; });
  assert.equal(meshes, 0, 'no cone or wedge on the ground');
  assert.equal(seen.length, 1);
  assert.equal(seen[0].name, 'Hair');
  assert.ok(seen[0].fresh.length > 0);
  assert.ok(Math.abs(seen[0].heading - r.wedge.heading) < 1e-9, 'the same way the wedge pointed');
  // reading it again shows it again
  tr.reread({ id: 1, type: 'hair', x: 0, z: 0, age: 40, data: {} });
  assert.equal(seen.length, 2);
});

test('#487 the arc tick: ahead is centre, east is right when facing north, behind wraps', () => {
  const north = 0;   // yaw 0 looks along -z (north)
  const H = (dx, dz) => Math.atan2(dx, dz);
  assert.ok(Math.abs(relativeBearing(H(0, -1), north)) < 1e-9);
  assert.ok(relativeBearing(H(1, 0), north) > 1.5, 'east: to the right');
  assert.ok(relativeBearing(H(-1, 0), north) < -1.5, 'west: to the left');
  // turned to face east (turning right lowers yaw): east is ahead
  assert.ok(Math.abs(relativeBearing(H(1, 0), -Math.PI / 2)) < 1e-9);
});
