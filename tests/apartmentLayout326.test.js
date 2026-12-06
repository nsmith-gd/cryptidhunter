// #326 The longer living room (sofa clear of the kitchenette), the bathroom door closing the hall, the workroom's bed.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { resolveCircle, colliderLines } from '../src/apartment/roomColliders.js';

// The room paints its textures on canvases: a no-op 2D context is enough to build it here.
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ctx), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {}, toDataURL: () => '' }) };
const { buildSpareRoom } = await import('../src/apartment/spareRoom.js');
const { APT_LAYOUT } = await import('../src/apartment/apartmentRooms.js');
const { colliders, bounds, apt } = buildSpareRoom();
const R = 0.25;   // the gym's body radius
const box = (name) => colliders.find((c) => c.name === name);

test('#326 the living room is a metre longer: the east wall at 7.6', () => {
  assert.equal(APT_LAYOUT.bounds.x1, 7.6);
  assert.equal(APT_LAYOUT.living.x1, 7.6);
  assert.equal(APT_LAYOUT.hall.x1, 7.6);
  assert.equal(bounds.x1, 7.6);
});

test('#326 a walkable gap between the sofa and the kitchenette', () => {
  const couch = box('couch'), kitchen = box('kitchenette'), fridge = box('fridge');
  assert.ok(couch && kitchen && fridge);
  const gap = Math.min(kitchen.x0, fridge.x0) - couch.x1;
  assert.ok(gap >= 2 * R + 0.3, `gap ${gap.toFixed(2)} m fits a body with room to spare`);
  // Walk the gap from the south end of the sofa to its north end: nothing pushes you sideways.
  const x = (couch.x1 + Math.min(kitchen.x0, fridge.x0)) / 2;
  for (let z = couch.z0; z <= couch.z1; z += 0.1) {
    const p = resolveCircle({ x, z }, R, colliders, bounds);
    assert.ok(Math.abs(p.x - x) < 1e-6 && Math.abs(p.z - z) < 1e-6, `free at z ${z.toFixed(2)}`);
  }
});

test('#326 the bed, its side table and the bathroom door are solid, and the C overlay draws them', () => {
  for (const name of ['bed', 'side table', 'bathroom door']) {
    const b = box(name);
    assert.ok(b && b.x1 > b.x0 && b.z1 > b.z0 && b.h > 0, `${name} collider`);
  }
  const door = box('bathroom door');
  assert.equal(door.x1, APT_LAYOUT.bounds.x1, 'the door collider meets the east wall');
  const bed = box('bed');
  assert.ok(bed.x0 >= APT_LAYOUT.bounds.x0 && bed.z1 < bounds.z1, 'the bed is inside the workroom');
  // You can't stand in the bed or walk through the bathroom door.
  // Walk west into the bed from the open floor: you stop at its edge.
  const p = { x: 0, z: (bed.z0 + bed.z1) / 2 };
  for (let i = 0; i < 60; i++) { p.x -= 0.05; resolveCircle(p, R, colliders, bounds); }
  assert.ok(p.x >= bed.x1 + R - 1e-3, `stopped at the bed's side (x ${p.x.toFixed(2)})`);
  // And east down the hall into the bathroom door.
  const q = { x: 5, z: APT_LAYOUT.bathroomZ };
  for (let i = 0; i < 80; i++) { q.x += 0.05; resolveCircle(q, R, colliders, bounds); }
  assert.ok(q.x <= door.x0 - R + 1e-3, `stopped at the bathroom door (x ${q.x.toFixed(2)})`);
  // The overlay draws 12 segments per collider, so every collider (new ones included) is in it.
  const lines = colliderLines(colliders);
  assert.equal(lines.geometry.getAttribute('position').count, colliders.length * 24);
});

test('#326 the bathroom door: a lit gap under it, a light, and an E box that only says "Bathroom"', () => {
  const { bathroom, spill, bathUse } = apt.parts;
  assert.ok(bathroom && spill, 'door piece and light spill');
  let light = null; apt.parts.bathroom.parent?.traverse((o) => { if (o.isPointLight && o.name === 'hall:bathroom') light = o; });
  assert.ok(light, 'the bathroom light behind the door');
  assert.ok(bathUse instanceof THREE.Box3 && !bathUse.isEmpty(), 'E target box');
  assert.ok(bathUse.max.x <= APT_LAYOUT.bounds.x1 && bathUse.min.z < APT_LAYOUT.bathroomZ && bathUse.max.z > APT_LAYOUT.bathroomZ);
});
