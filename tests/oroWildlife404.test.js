// #404 Small harmless wildlife: each creature stays round its home, flees when you come close (or run), and settles
// again once you've gone; far ones are hidden and left alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

globalThis.document ??= { createElement: () => { const ctx = { fillStyle: '#000', fillRect() {}, clearRect() {} }; return { width: 0, height: 0, getContext: () => ctx }; } };
const { buildWildlife, WILD } = await import('../src/art/oroWildlife.js');

const ctx = { heightAt: () => 0, waterY: 0.3 };
let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const player = (x, z, sprinting = false) => ({ position: new THREE.Vector3(x, 0, z), sprinting });
const run = (w, p, secs) => { for (let t = 0; t < secs; t += 1 / 30) w.update(1 / 30, p); };

test('a squirrel runs up its trunk when you come close, and comes down once you have gone', () => {
  const w = buildWildlife(new THREE.Scene(), [{ kind: 'squirrel', x: 1.5, z: 0, trunk: { x: 0, z: 0, r: 0.3, h: 14 } }], ctx, rand);
  const s = w.critters[0];
  run(w, player(30, 0), 3);
  assert.ok(s.o.position.y < 0.3, 'foraging on the ground');
  run(w, player(5, 0), 4);
  assert.ok(s.o.position.y > 3, `up the trunk (${s.o.position.y.toFixed(2)} m)`);
  assert.ok(Math.hypot(s.o.position.x, s.o.position.z) < 0.6, 'on the bark');
  run(w, player(60, 0), 25);
  assert.ok(s.o.position.y < 0.3, 'back down');
});

test('songbirds fly up to their branch and come back down; a running player scares from further off', () => {
  const w = buildWildlife(new THREE.Scene(), [{ kind: 'chickadee', x: 0, z: 0, perch: { x: 2, y: 6, z: 0 } }], ctx, rand);
  const b = w.critters[0];
  run(w, player(WILD.scare.bird * 1.5, 0, false), 2);
  assert.ok(b.o.position.y < 0.2, 'a walker 1.5x the scare distance off: still hopping');
  run(w, player(WILD.scare.bird * 1.5, 0, true), 3);
  assert.ok(b.o.position.y > 5, 'a runner: up on the branch');
  run(w, player(60, 0), 15);
  assert.ok(b.o.position.y < 0.2, 'down again');
});

test('a chipmunk ducks into its burrow and pops back up later; the heron flies to its far spot', () => {
  const w = buildWildlife(new THREE.Scene(), [
    { kind: 'chipmunk', x: 0, z: 0, y: 0.4, burrow: { x: 3, z: 0 } },
    { kind: 'heron', x: 40, z: 0, spots: [{ x: 40, z: 0 }, { x: 70, z: 0 }] },
  ], ctx, rand);
  const [c, h] = w.critters;
  run(w, player(-3, 0), 2);
  assert.equal(c.state, 'hidden'); assert.equal(c.o.visible, false);
  run(w, player(-40, 0), 12);
  assert.equal(c.state, 'idle'); assert.equal(c.o.visible, true);
  run(w, player(30, 0), 0.2);
  assert.equal(h.state, 'fly');
  run(w, player(30, 0), 8);
  assert.ok(h.o.position.x > 65, `landed at the far spot (${h.o.position.x.toFixed(1)})`);
});

test('butterflies stay over their patch; creatures beyond range are hidden', () => {
  const w = buildWildlife(new THREE.Scene(), [{ kind: 'butterfly', x: 0, z: 0, r: 5 }], ctx, rand);
  const f = w.critters[0];
  for (let i = 0; i < 300; i++) { w.update(1 / 10, player(20, 20)); assert.ok(Math.hypot(f.o.position.x, f.o.position.z) < 6, 'over its patch'); assert.ok(f.o.position.y > 0.2 && f.o.position.y < 1.4); }
  w.update(0.1, player(WILD.range + 50, 0));
  assert.equal(f.o.visible, false);
});
