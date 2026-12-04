import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildAirDust, dustSourcesFromLights, sceneDustLights, AIR_DUST } from '../src/l01/airDust.js';

const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const world = () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera);
  const torch = new THREE.SpotLight(0xfff2c0, 46, 25, 0.4); camera.add(torch, torch.target);   // the torch rides the camera
  const lamp = new THREE.PointLight(0xffa24a, 30, 10); lamp.position.set(4, 3, 0); scene.add(lamp);
  const drain = new THREE.SpotLight(0xc8d4d8, 60, 10, 0.5); drain.position.set(-3, 3.2, 2); drain.target.position.set(-3, 0, 2); scene.add(drain, drain.target);
  return { scene, camera, torch, lamp, drain };
};

test('#298 air dust hangs under the lamps and drain shafts, never the torch', () => {
  const { scene, lamp, drain } = world();
  const lights = sceneDustLights(scene);
  assert.deepEqual(new Set(lights), new Set([lamp, drain]), 'the torch is not a dust source');
  const src = dustSourcesFromLights(lights);
  const d = buildAirDust({ scene, sources: src, rand: seeded(3) });
  for (let i = 0; i < 60; i++) d.update(1 / 30);
  const p = d.points.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const near = src.some((s) => Math.hypot(p.getX(i) - s.x, p.getZ(i) - s.z) <= s.r + 1e-6 && p.getY(i) >= 0 && p.getY(i) <= s.top);
    assert.ok(near, `mote ${i} is in a lit column of air`);
  }
  assert.equal(d.points.parent, scene, 'anchored in the world, not on the camera');
  assert.ok(d.shown > 10, 'faintly visible');
});

test('#298 torch on or off: the air dust is identical', () => {
  const run = (torchOn) => {
    const w = world(); w.torch.intensity = torchOn ? 46 : 0; w.torch.visible = torchOn;
    const d = buildAirDust({ scene: w.scene, sources: dustSourcesFromLights(sceneDustLights(w.scene)), rand: seeded(11) });
    for (let i = 0; i < 90; i++) d.update(1 / 30, { x: 0, z: 0 });
    return [Array.from(d.points.geometry.attributes.position.array), Array.from(d.points.geometry.attributes.color.array)];
  };
  // sceneDustLights skips intensity-0 lights; the torch is skipped either way (it rides the camera).
  assert.deepEqual(run(true), run(false));
});

test('#298 it follows its lamp, and the gym scale runs 0..2x', () => {
  const { scene, lamp } = world();
  const d = buildAirDust({ scene, sources: dustSourcesFromLights(sceneDustLights(scene)), rand: seeded(5) });
  d.update(0.1); const at1 = d.shown;
  d.scale = 0; d.update(0.1); assert.equal(d.shown, 0);
  d.scale = 2; d.update(0.1); assert.ok(d.shown > at1 * 1.5, `2x: ${d.shown} vs ${at1}`);
  d.scale = 5; assert.equal(d.scale, 2);
  d.scale = 1; lamp.intensity = 0; d.update(0.1); assert.ok(d.shown < at1, 'a dead lamp has no lit dust under it');
  d.update(0.1, { x: 500, z: 500 }); assert.equal(d.shown, 0, `pools past ${AIR_DUST.near} m stay dark`);
});
