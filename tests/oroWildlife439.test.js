// #439 Wildlife model pass: true proportions, the jointed and named parts the clips drive, and a small triangle budget.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

globalThis.document ??= { createElement: () => { const ctx = { fillStyle: '#000', fillRect() {}, clearRect() {} }; return { width: 0, height: 0, getContext: () => ctx }; } };
const { WILD_MODELS, deerModel, DEER_POSE } = await import('../src/art/oroWildlife.js');
const { Deer } = await import('../src/wildlife/woodsLife.js');
const box = (o) => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); };
const count = (o) => { let m = 0, t = 0; o.traverse((x) => { if (x.isMesh) { m++; t += x.geometry.attributes.position.count / 3; } }); return { m, t }; };

test('#439 each creature stands on the ground at its real size', () => {
  const sizes = { squirrel: [0.25, 0.42, 'z'], chipmunk: [0.15, 0.3, 'z'], chickadee: [0.1, 0.19, 'z'], robin: [0.2, 0.34, 'z'], heron: [0.95, 1.4, 'y'] };
  for (const [k, [lo, hi, ax]] of Object.entries(sizes)) {
    const b = box(WILD_MODELS[k]()), s = b.max[ax] - b.min[ax];
    assert.ok(Math.abs(b.min.y) < 0.012, `${k} feet on the ground (${b.min.y.toFixed(3)})`);
    assert.ok(s > lo && s < hi, `${k} ${ax === 'y' ? 'height' : 'length'} ${s.toFixed(2)} m`);
  }
  const d = deerModel(), b = box(d);
  assert.ok(Math.abs(b.min.y) < 0.03, `deer hooves on the ground (${b.min.y.toFixed(3)})`);
  assert.ok(b.max.y > 1.5 && b.max.y < 1.9, `deer head height ${b.max.y.toFixed(2)} m (ears up)`);
  assert.ok(b.max.z - b.min.z > 1.4 && b.max.z - b.min.z < 2.1, 'deer nose to tail');
});

test('#439 the parts the clips move are there: tails, wings, the heron\'s S-neck, the deer\'s two-jointed legs', () => {
  for (const k of ['squirrel', 'chipmunk']) assert.ok(WILD_MODELS[k]().getObjectByName('tail'));
  for (const k of ['chickadee', 'robin', 'heron']) { const o = WILD_MODELS[k](); assert.ok(o.getObjectByName('wingL') && o.getObjectByName('wingR')); }
  assert.ok(WILD_MODELS.heron().getObjectByName('neckPivot'));
  const d = deerModel();
  assert.equal(d.userData.legs.length, 4);
  for (const l of d.userData.legs) assert.ok(l.userData.lower?.isObject3D, 'a knee / hock under every hip');
  assert.ok(d.getObjectByName('neckPivot') && d.getObjectByName('head') && d.getObjectByName('tail'));
  // the squirrel's tail curls up over its back: its top is higher than the head
  const sq = WILD_MODELS.squirrel(), tb = box(sq.getObjectByName('tail')), hb = box(sq.getObjectByName('squirrel-body'));
  assert.ok(tb.max.y > hb.max.y * 1.2, 'tail over the back');
});

test('#439 a grazing deer gets its nose down to the grass; alarmed, it lifts its head and flags its tail', () => {
  const d = new Deer({ x: 0, z: 0 }, { heightAt: () => 0, walkable: () => true, clues: null, rand: () => 0.5 });
  const nose = () => { d.o.updateMatrixWorld(true); return box(d.o.getObjectByName('head')).min.y; };
  d.state = 'alert'; for (let i = 0; i < 60; i++) d.sync(1 / 30);
  const up = nose();
  d.state = 'graze'; d.t = 1; d.wait = 99; for (let i = 0; i < 60; i++) { d.t = 1; d.sync(1 / 30); }
  assert.ok(nose() < 0.45, `head down (${nose().toFixed(2)} m)`);
  assert.ok(up > 1.2, `head up before (${up.toFixed(2)} m)`);
  d.state = 'alert'; for (let i = 0; i < 60; i++) d.sync(1 / 30);
  assert.ok(nose() > 1.2); assert.ok(d.o.getObjectByName('tail').rotation.x > 2, 'the white flag up');
  assert.equal(DEER_POSE.graze > 2, true);
});

test('#439 the bounding legs fold at the knee and hock on the forward swing', () => {
  const d = new Deer({ x: 0, z: 0 }, { heightAt: () => 0, walkable: () => true, clues: null, rand: () => 0.5 });
  d.state = 'bound'; const bends = new Set();
  for (let i = 0; i < 30; i++) { d.t = i / 30; d.sync(1 / 30); bends.add(d.o.userData.legs[0].userData.lower.rotation.x.toFixed(2)); }
  assert.ok(bends.size > 5, 'the knee works');
});

test('#439 within the #428 budget: a few hundred triangles and at most a dozen meshes a creature', () => {
  for (const [k, f] of Object.entries(WILD_MODELS)) { const { m, t } = count(f()); assert.ok(t <= 600 && m <= 4, `${k}: ${m} meshes, ${t} tris`); }
  const { m, t } = count(deerModel()); assert.ok(t <= 800 && m <= 12, `deer: ${m} meshes, ${t} tris`);
});

test('#439 the deer casts its shadow from the body, neck, head and tail only (4 shadow draws, was 10)', () => {
  let n = 0; deerModel().traverse((x) => { if (x.isMesh && x.castShadow) n++; });
  assert.equal(n, 4);
});
