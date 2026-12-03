import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TORCH_LOOK, torchDrawLook, buildTorchDust } from '../src/l01/torchLook.js';
import { BUILD_STAMP, addBuildStamp } from '../src/buildStamp.js';

test('#258 one torch look: the draw look sets cone, colour and reach from TORCH_LOOK.beam', () => {
  const l = new THREE.SpotLight(0xffffff, 1, 5, 1, 0.5, 1);
  torchDrawLook(l);
  const B = TORCH_LOOK.beam;
  assert.ok(Math.abs(l.angle - THREE.MathUtils.degToRad(B.outerDeg)) < 1e-9);
  assert.equal(l.color.getHexString(), new THREE.Color(B.color).getHexString());
  assert.equal(l.distance, B.distance); assert.equal(l.decay, B.decay);
  assert.equal(l.penumbra, 1 - B.innerDeg / B.outerDeg, 'no cookie: the penumbra makes the soft edge');
  torchDrawLook(l, { outerDeg: 30 });
  assert.ok(Math.abs(l.angle - THREE.MathUtils.degToRad(30)) < 1e-9, 'the gym slider can still override the cone');
});

test('#258 beam dust: motes stay inside the cone, only while the torch is lit', () => {
  const cam = new THREE.PerspectiveCamera();
  let s = 7; const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const d = buildTorchDust(cam, { rand });
  assert.equal(d.points.parent, cam);
  d.update(0.1, false); assert.equal(d.points.visible, false);
  for (let i = 0; i < 50; i++) d.update(0.1, true);
  assert.equal(d.points.visible, true);
  const p = d.points.geometry.attributes.position, D = TORCH_LOOK.beam.dust, tanA = Math.tan(THREE.MathUtils.degToRad(TORCH_LOOK.beam.outerDeg));
  for (let i = 0; i < p.count; i++) {
    const z = -p.getZ(i);
    assert.ok(z >= D.near - 1e-6 && z <= D.far + 1e-6);
    assert.ok(Math.hypot(p.getX(i) - 0.18, p.getY(i) + 0.15) <= tanA * z + 1e-6);
  }
});

test('#258 build stamp: a dev stamp outside a build, no DOM needed', () => {
  assert.equal(typeof BUILD_STAMP, 'string');
  assert.equal(addBuildStamp({ doc: null }), null);
});
