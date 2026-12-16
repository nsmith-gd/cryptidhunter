// #445 Find your way back: your own faint boot prints on soft ground (a capped ring buffer that fades). The road behind
// the car is #436's (oroRoad.js); prints are kept off its gravel.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const ctx = { beginPath() {}, ellipse() {}, fill() {}, fillRect() {} };
globalThis.document ??= { createElement: () => ({ getContext: () => ctx }) };
const { PlayerPrints, PRINTS } = await import('../src/nav/playerPrints.js');

const walk = (pp, from, to, ground = () => 'leaf', step = 0.2) => {
  const p = new THREE.Vector3(from.x, 0, from.z), L = Math.hypot(to.x - from.x, to.z - from.z), n = Math.ceil(L / step);
  for (let i = 0; i <= n; i++) { p.set(from.x + (to.x - from.x) * i / n, 0, from.z + (to.z - from.z) * i / n); pp.update(0.1, p, { grounded: true }); }
};

test('a print every stride on soft ground, alternating feet either side of your line', () => {
  const pp = new PlayerPrints(new THREE.Scene(), { heightAt: () => 0, groundAt: () => 'leaf' });
  walk(pp, { x: 0, z: 0 }, { x: 0, z: 20 });
  assert.ok(Math.abs(pp.count - 20 / PRINTS.stride) <= 2, `${pp.count} prints over 20 m`);
  const m = new THREE.Matrix4(), xs = [];
  for (let i = 0; i < 4; i++) { pp.mesh.getMatrixAt(i, m); xs.push(m.elements[12]); }
  assert.ok(xs[0] * xs[1] < 0 && xs[1] * xs[2] < 0, `left, right, left (${xs})`);
  assert.ok(xs.every((x) => Math.abs(Math.abs(x) - PRINTS.side) < 0.02));
});

test('no prints on rock (or gravel), in the air, or across a teleport', () => {
  const pp = new PlayerPrints(new THREE.Scene(), { heightAt: () => 0, groundAt: (x, z) => (z > 10 ? 'rock' : 'soil') });
  walk(pp, { x: 0, z: 0 }, { x: 0, z: 20 });
  const n = pp.count; assert.ok(n > 8 && n < 16, `${n}: only the soil half`);
  const p = new THREE.Vector3(0, 0, 0); pp.update(0.1, p.set(0, 0, 100)); assert.equal(pp.count, n, 'a teleport lays nothing');
  for (let z = 100; z < 110; z += 0.2) pp.update(0.1, p.set(0, 0, z), { grounded: false });
  assert.equal(pp.count, n, 'jumping or swimming lays nothing');
});

test('capped ring buffer: the oldest print is reused; prints fade with age; crouching brings them up', () => {
  const pp = new PlayerPrints(new THREE.Scene(), { heightAt: () => 0, groundAt: () => 'mud' });
  walk(pp, { x: 0, z: 0 }, { x: 0, z: PRINTS.stride * (PRINTS.max + 50) }, undefined, 0.3);
  assert.equal(pp.count, PRINTS.max); assert.equal(pp.mesh.count, PRINTS.max);
  assert.ok(pp.next > 0 && pp.next < 80, 'wrapped round to the start');
  const newest = pp.born.getX((pp.next + PRINTS.max - 1) % PRINTS.max), oldest = pp.born.getX(pp.next);
  assert.ok(newest > oldest);
  assert.ok(PRINTS.life >= 600, 'they last most of the trip');
  const a0 = pp.uni.uAlpha.value; for (let i = 0; i < 20; i++) pp.update(0.1, new THREE.Vector3(0, 0, 1e4), { crouching: true });
  assert.ok(pp.uni.uAlpha.value > a0 + 0.15, 'crouched: the prints come up');
});

test('no prints on the gravel road (the skip hook)', () => {
  const scene = new THREE.Scene();
  const pp = new PlayerPrints(scene, { heightAt: () => 0, groundAt: () => 'soil', skip: (x) => x > 5 });
  const f = new THREE.Vector3(0, 0, 0);
  for (let i = 0; i < 400; i++) { f.x += 0.05; pp.update(1 / 60, f, { grounded: true, crouching: false }); }
  assert.ok(pp.count > 3, 'prints on the soil before the road');
  const before = pp.count;
  for (let i = 0; i < 200; i++) { f.x += 0.05; pp.update(1 / 60, f, { grounded: true, crouching: false }); }
  assert.equal(pp.count, before, 'none on the gravel');
});
