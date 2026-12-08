// #284 The player's collision without the garbage: exactly the old positions, step for step, among walls, posts and
// ledges (the reference is the old moveAxis, verbatim), and no new box per collider.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Player, PLAYER } from '../src/player.js';

// The moveAxis before #284, verbatim (a shrunk clone of the body box for every collider).
function oldMoveAxis(axis, delta) {
    if (delta === 0) return;
    const eps = 1e-4;
    const shrink = (b) => { for (const a of ['x', 'y', 'z']) if (a !== axis) { b.min[a] += eps; b.max[a] -= eps; } return b; };
    const before = shrink(this.bodyBox());
    this.position[axis] += delta;
    const box = this.bodyBox();
    const depth = (bb, c) => Math.min(bb.max[axis] - c.min[axis], c.max[axis] - bb.min[axis]);
    for (const c of this.colliders) {
      if (c.intersectsBox(before)) {
        if (axis !== 'y' && c.max.y - this.position.y <= PLAYER.stepHeight && this.tryStepUp(c)) { this.bodyBox(this.position, this.height, box); continue; }   // #357
        const now = shrink(box.clone());
        if (c.intersectsBox(now) && depth(now, c) > depth(before, c) + 1e-9) {
          this.position[axis] -= delta; this.velocity[axis] = 0; this.bodyBox(this.position, this.height, box);
        }
        continue;
      }
      // Shrink slightly on the other axes so touching faces don't count as overlap.
      const b = shrink(box.clone());
      if (!c.intersectsBox(b)) continue;
      if (axis !== 'y' && this.tryStepUp(c)) { this.bodyBox(this.position, this.height, box); continue; }
      if (delta > 0) this.position[axis] -= (b.max[axis] + eps) - c.min[axis];
      else this.position[axis] += c.max[axis] - (b.min[axis] - eps);
      if (axis === 'y') {
        if (delta < 0) this.grounded = true;
        this.velocity.y = 0;
      } else {
        this.velocity[axis] = 0;
      }
      this.bodyBox(this.position, this.height, box);
    }
}

const box = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
function field(seed) {
  let s = seed; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const c = [box(-20, -1, -20, 20, 0, 20)];                                   // floor
  for (let i = 0; i < 80; i++) {
    const x = (r() - 0.5) * 30, z = (r() - 0.5) * 30, w = 0.2 + r() * 3, d = 0.2 + r() * 3, h = r() < 0.3 ? 0.1 + r() * 0.3 : 0.5 + r() * 3;   // ledges you step up, walls
    c.push(box(x, 0, z, x + w, h, z + d));
  }
  return { c, r };
}
function rig(colliders, old) {
  const keys = new Set();
  const input = { keys, down: (...k) => k.some((q) => keys.has(q)), consumeMouse: () => [0, 0] };
  const p = new Player(new THREE.PerspectiveCamera(), input, colliders);
  if (old) p.moveAxis = oldMoveAxis;
  p.position.set(0.5, 0, 0.5);
  return { p, keys };
}

test('the same positions as the old collision, step for step (6 random fields, 1200 steps each)', () => {
  for (let f = 1; f <= 6; f++) {
    const { c, r } = field(f * 104729);
    const A = rig(c, true), B = rig(c, false);
    for (let i = 0; i < 1200; i++) {
      if (i % 40 === 0) { const keys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'Space'].filter(() => r() < 0.4); for (const R of [A, B]) { R.keys.clear(); keys.forEach((k) => R.keys.add(k)); } const yaw = r() * Math.PI * 2; A.p.yaw = B.p.yaw = yaw; }
      A.p.update(1 / 60); B.p.update(1 / 60);
      assert.deepEqual(B.p.position.toArray(), A.p.position.toArray(), `field ${f} step ${i}`);
      assert.deepEqual(B.p.velocity.toArray(), A.p.velocity.toArray(), `field ${f} step ${i} velocity`);
      assert.equal(B.p.grounded, A.p.grounded);
    }
  }
});

test('no new box per collider per step', () => {
  const { c } = field(5);
  const B = rig(c, false); B.keys.add('KeyW');
  const clone = THREE.Box3.prototype.clone; let n = 0;
  THREE.Box3.prototype.clone = function () { n++; return clone.call(this); };
  try { for (let i = 0; i < 120; i++) B.p.update(1 / 60); } finally { THREE.Box3.prototype.clone = clone; }
  assert.equal(n, 0, `${n} boxes cloned in 120 steps among ${c.length} colliders`);
});
