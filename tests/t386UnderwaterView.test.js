// #386 The underwater view switches on the camera's own height this frame against the water surface where the camera
// is, so it flips the frame the lens crosses the surface: swimming, diving, or crouched in the shallows.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { cameraUnderWater, createWaterTraversal } from '../src/water/index.js';
import { oroWaterAt, oroHeight, ORO } from '../src/maps/oroMedonte.js';

test('the camera is under exactly when it is below the surface where it is', () => {
  const w = oroWaterAt(ORO.lake.x, ORO.lake.z);
  assert.ok(w && w.depth > 1, 'the lake centre is deep');
  assert.equal(cameraUnderWater(w.surface - 0.01, w), true);
  assert.equal(cameraUnderWater(w.surface + 0.01, w), false);
  assert.equal(cameraUnderWater(5, null), false);
});

test('crouching in the shallows puts the eyes under: the view switches without any swim state', () => {
  // walk out from the shore until the water is 1.1-1.5 m deep: standing eyes (1.65 m) are above, crouched (1.0 m) under
  let spot = null;
  for (let d = 0; d < 80 && !spot; d += 0.25) {
    const x = ORO.lake.x - ORO.lake.r - 10 + d, z = ORO.lake.z, w = oroWaterAt(x, z);
    if (w && w.depth > 1.1 && w.depth < 1.5) spot = { x, z, w };
  }
  assert.ok(spot, 'found shallows 1.1-1.5 m deep');
  const g = oroHeight(spot.x, spot.z);
  assert.equal(cameraUnderWater(g + 1.65, spot.w), false, 'standing: eyes above');
  assert.equal(cameraUnderWater(g + 1.0, spot.w), true, 'crouched: eyes under');
  // the traversal reads the camera passed in (this frame), not the player's state
  const map = { water: { swimOnly: true }, waterAt: oroWaterAt, surfaceAt: () => 'shallow' };
  const player = { position: new THREE.Vector3(spot.x, g, spot.z), velocity: new THREE.Vector3() };
  const survival = { health: { exposure() {} }, thermo: {} };
  const tr = createWaterTraversal({ scene: new THREE.Scene(), map, player, input: { keys: new Set() }, survival });
  const cam = new THREE.PerspectiveCamera();
  cam.position.set(spot.x, g + 1.65, spot.z); cam.updateMatrixWorld();
  assert.equal(tr.view(cam), false);
  cam.position.y = g + 1.0; cam.updateMatrixWorld();
  assert.equal(tr.view(cam), true, 'switches the same frame the camera drops below');
  assert.equal(tr.aquatic.mode, 'dry', 'no swim state involved');
});

test('#386 step 2: under, the fog turns green-brown and closes in to under 10 m; surfacing puts the land fog back', () => {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x8090d0, 20, 120); scene.background = new THREE.Color(0x8090d0);
  const w = oroWaterAt(ORO.lake.x, ORO.lake.z);
  const map = { water: { swimOnly: true }, waterAt: oroWaterAt, surfaceAt: () => 'deep' };
  const player = { position: new THREE.Vector3(ORO.lake.x, w.surface, ORO.lake.z), velocity: new THREE.Vector3() };
  const tr = createWaterTraversal({ scene, map, player, input: { keys: new Set() }, survival: { health: { exposure() {} }, thermo: {} } });
  const cam = new THREE.PerspectiveCamera();
  cam.position.set(ORO.lake.x, w.surface - 0.3, ORO.lake.z); cam.updateMatrixWorld();
  tr.view(cam);
  assert.ok(scene.fog.far >= 6 && scene.fog.far <= 10, `visibility ${scene.fog.far} m`);
  const c = scene.fog.color;
  assert.ok(c.g >= c.b && c.r >= c.b, 'green-brown, not blue');
  cam.position.y = w.surface + 0.3; cam.updateMatrixWorld();
  tr.view(cam);
  assert.equal(scene.fog.far, 120); assert.equal(scene.fog.color.getHex(), 0x8090d0);
  assert.equal(scene.background.getHex(), 0x8090d0);
});
