import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as torchLook from '../src/l01/torchLook.js';
const { TORCH_LOOK, torchDrawLook } = torchLook;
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

test('#298 no torch-only lens dust: torchLook has no dust of its own', () => {
  assert.equal(torchLook.buildTorchDust, undefined);
  assert.equal(TORCH_LOOK.beam.dust, undefined);
});

test('#258 build stamp: a dev stamp outside a build, no DOM needed', () => {
  assert.equal(typeof BUILD_STAMP, 'string');
  assert.equal(addBuildStamp({ doc: null }), null);
});
