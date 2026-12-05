// #313 Solid furniture: the body (r 0.25 m) stops at a box's face and slides along it, never ends up inside, and
// doesn't stick in a corner where a box meets a wall.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCircle, footprint } from '../src/apartment/roomColliders.js';

const R = 0.25, B = { x0: -1.8, x1: 1.8, z0: -3.7, z1: 1.1 };
const desk = footprint('desk', -1.35, -0.15, 0.3, 1.04);
const inside = (p, b, r = R) => { const cx = Math.max(b.x0, Math.min(p.x, b.x1)), cz = Math.max(b.z0, Math.min(p.z, b.z1)); return Math.hypot(p.x - cx, p.z - cz) < r - 1e-4; };
const walk = (p, dx, dz, steps, boxes) => { for (let i = 0; i < steps; i++) { p.x += dx; p.z += dz; resolveCircle(p, R, boxes, B); } return p; };

test('walking straight into the desk stops at its face', () => {
  const p = walk({ x: -0.75, z: -0.5 }, 0, 0.02, 100, [desk]);
  assert.ok(Math.abs(p.z - (desk.z0 - R)) < 1e-6, `stopped at z ${p.z}`);
  assert.ok(!inside(p, desk));
});

test('walking into the desk at an angle slides along it', () => {
  const p = walk({ x: -1.0, z: -0.5 }, 0.01, 0.02, 100, [desk]);
  assert.ok(p.x > -0.1, `slid along to x ${p.x}`);
  assert.ok(!inside(p, desk));
});

test('a corner where the desk meets the wall never traps you', () => {
  const p = walk({ x: -1.3, z: -0.5 }, -0.02, 0.02, 200, [desk]);   // into the gap between the desk and the shelf wall
  assert.ok(!inside(p, desk));
  walk(p, 0.02, -0.02, 60, [desk]);                                   // and straight back out
  assert.ok(p.z < 0.0, `got back out to z ${p.z}`);
});

test('starting inside a box puts you on its nearest face', () => {
  const p = resolveCircle({ x: -0.75, z: 0.35 }, R, [desk], B);
  assert.ok(!inside(p, desk));
  assert.ok(Math.abs(p.z - (desk.z0 - R)) < 1e-6);
});
