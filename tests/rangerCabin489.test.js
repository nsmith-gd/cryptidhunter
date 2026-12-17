// #489 The ranger cabin's colliders match its model: the dock and the porch (with its steps) are walked on, the woodpile
// stops you, the walls have a doorway that the door shuts; inside, the four supplies are taken once each.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Player } from '../src/player.js';
import { CabinSupplies } from '../src/survival/cabinSupplies.js';

const stub = () => new Proxy(() => stub(), { get: (t, k) => (k === 'data' ? new Uint8ClampedArray(4 * 64 * 64) : k in t ? t[k] : stub()), set: (t, k, v) => { t[k] = v; return true; }, apply: () => stub() });
const ctx = stub();
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) };   // a canvas stand-in
const { buildRangerCabin, CABIN } = await import('../src/maps/oroLandmarks.js');

// The cabin facing the lake (+z here, unturned), on ground falling gently toward the water and steeply under it.
const WATER_Y = -1.2;
const ground = (x, z) => (z < 14 ? -0.06 * z : -0.84 - (z - 14) * 0.5);
const cabin = buildRangerCabin({ face: 0, waterY: WATER_Y, groundAt: ground });
const boxes = cabin.solids.map((b) => new THREE.Box3(new THREE.Vector3(b.x0, b.y0, b.z0), new THREE.Vector3(b.x1, b.y1, b.z1)));
const doorBox = new THREE.Box3(new THREE.Vector3(cabin.door.box.x0, cabin.door.box.y0, cabin.door.box.z0), new THREE.Vector3(cabin.door.box.x1, cabin.door.box.y1, cabin.door.box.z1));
const DT = 1 / 60, { w: W, d: D, porch: P, sill: S } = CABIN;

function rig({ x, z, yaw, y = null, withDoor = true }) {
  const keys = new Set(), input = { keys, down: (...c) => c.some((k) => keys.has(k)), consumeMouse: () => [0, 0] };
  const p = new Player(new THREE.PerspectiveCamera(), input, withDoor ? [...boxes, doorBox] : boxes);
  p.floorAt = (px, pz) => { const g = ground(px, pz); return g < WATER_Y - 1.1 ? WATER_Y : g; };   // deep water: you float at the surface
  p.position.set(x, y ?? p.floorAt(x, z), z); p.yaw = yaw;
  p.update(0);
  return { p, keys, walk(s) { keys.add('KeyW'); for (let i = 0; i < s * 60; i++) p.update(DT); keys.delete('KeyW'); for (let i = 0; i < 30; i++) p.update(DT); } };
}
const toLake = Math.PI, toCabin = 0, east = -Math.PI / 2;   // yaw: 0 faces -z (here: from the lake toward the cabin)

test('the dock: you walk out to its end on the boards, never dropping into the water', () => {
  const dk = cabin.dock, r = rig({ x: dk.x, z: dk.z0 - 0.3, yaw: toLake });
  let lowest = Infinity;
  r.keys.add('KeyW');
  for (let i = 0; i < 12 * 60 && r.p.position.z < dk.z1 - 0.4; i++) { r.p.update(DT); if (r.p.position.z > dk.z0 + 1) lowest = Math.min(lowest, r.p.position.y); }
  assert.ok(r.p.position.z > dk.z1 - 0.6, `reached the end (${r.p.position.z.toFixed(1)} of ${dk.z1.toFixed(1)})`);
  assert.ok(lowest >= dk.y + 0.05, `feet stay on the deck (lowest ${lowest.toFixed(2)}, deck ${(dk.y + 0.06).toFixed(2)}; the water at ${WATER_Y})`);
});

test('the porch: up the steps onto the deck at the door', () => {
  const r = rig({ x: 0, z: D / 2 + P + 2.5, yaw: toCabin });
  r.walk(3);
  assert.ok(Math.abs(r.p.position.y - S) < 0.02, `on the porch (y ${r.p.position.y.toFixed(2)})`);
  assert.ok(r.p.position.z > D / 2 && r.p.position.z < D / 2 + 0.6, `stopped at the shut door (z ${r.p.position.z.toFixed(2)})`);
});

test('the porch rail: off the steps you can\'t walk up onto it', () => {
  const r = rig({ x: 2.5, z: D / 2 + P + 2.5, yaw: toCabin });
  r.walk(3);
  assert.ok(r.p.position.y < 0.2 && r.p.position.z > D / 2 + P, `still on the ground in front (y ${r.p.position.y.toFixed(2)}, z ${r.p.position.z.toFixed(2)})`);
});

test('the woodpile is solid', () => {
  const r = rig({ x: -W / 2 - 3, z: -1, yaw: east });
  r.walk(3);
  assert.ok(r.p.position.x < -W / 2 - 1.05 - 0.2, `stopped against it (x ${r.p.position.x.toFixed(2)})`);
  assert.ok(r.p.position.y < ground(r.p.position.x, -1) + 0.1, 'not up on top of it');
});

test('the door: shut it\'s a wall, open you walk in onto the floor; the side walls stay solid', () => {
  const shut = rig({ x: 0, z: D / 2 + 1, y: S, yaw: toCabin });
  shut.walk(1.5);
  assert.ok(shut.p.position.z > D / 2, `shut: stopped outside (z ${shut.p.position.z.toFixed(2)})`);
  const open = rig({ x: 0, z: D / 2 + 1, y: S, yaw: toCabin, withDoor: false });
  open.walk(2);
  assert.ok(open.p.position.z < D / 2 - 1, `open: walked in (z ${open.p.position.z.toFixed(2)})`);
  assert.ok(Math.abs(open.p.position.y - cabin.room.floor) < 0.02, `on the floor (y ${open.p.position.y.toFixed(2)})`);
  const wall = rig({ x: 2.5, z: D / 2 + 1, y: S, yaw: toCabin });
  wall.walk(1.5);
  assert.ok(wall.p.position.z > D / 2, 'the front wall beside the door stops you');
});

test('the supplies: E takes the one you look at, once; E at the door opens and shuts it', () => {
  const placed = { ...cabin, toWorld: (x, y, z) => new THREE.Vector3(x, y, z), doorBoxes: [doorBox] };
  const player = { position: new THREE.Vector3(), yaw: 0, pitch: 0, eyeHeight: 1.6 };
  const given = [];
  const cs = new CabinSupplies({ cabin: placed, player, give: (id) => { given.push(id); return id; } });
  assert.deepEqual(cs.items.map((i) => i.id).sort(), ['batteries', 'coffee', 'firstAid', 'water']);
  // at the door
  player.position.set(0, S, D / 2 + 0.8);
  assert.match(cs.prompt(), /Open the door/);
  assert.ok(cs.use() && cs.doorOpen && doorBox.max.y < -1000, 'open: the doorway is clear');
  for (let i = 0; i < 60; i++) cs.update(DT);
  assert.ok(cabin.door.pivot.rotation.y > 1.5, 'the door swung in');
  // each supply: stand in front of it, look at it, E
  for (const it of cs.items) {
    const toRoom = new THREE.Vector3(-it.at.x * 0.3, 0, -it.at.z).setLength(1.1);
    player.position.set(it.at.x + toRoom.x, cabin.room.floor, it.at.z + toRoom.z);
    const dx = it.at.x - player.position.x, dz = it.at.z - player.position.z;
    player.yaw = Math.atan2(-dx, -dz); player.pitch = Math.atan2(it.at.y - (player.position.y + 1.6), Math.hypot(dx, dz));
    assert.match(cs.prompt(), /Take the/, it.id);
    assert.ok(cs.use(), it.id);
    assert.equal(it.mesh.visible, false);
    assert.ok(!/Take the/.test(cs.prompt()) || cs.offer().item.id !== it.id, 'gone: no second take');
  }
  assert.deepEqual(given.sort(), ['batteries', 'coffee', 'firstAid', 'water']);
  assert.equal(cs.take('water'), false, 'once per trip');
  // shut it again from the porch
  player.position.set(0, S, D / 2 + 1.2); player.yaw = 0; player.pitch = 0;
  assert.match(cs.prompt(), /Shut the door/);
  cs.use();
  assert.ok(!cs.doorOpen && doorBox.max.y > S + 2, 'shut: the doorway is a wall again');
});
