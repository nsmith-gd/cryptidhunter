// #463 The lit campfire as a night landmark: sparks, smoke and a distance glow on the one fire light (no new lights,
// at most one shadowed); the glow is an impostor that fades in past the light's reach and out past the trail's 100 m.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CampSite, CAMPSITE, FIRE_FX, stepFireFx } from '../src/survival/campsite.js';

const rig = () => { const scene = new THREE.Scene(); const cs = new CampSite({ scene, rings: [{ x: 0, z: 0, name: 'r', seats: [] }], player: { position: new THREE.Vector3(0, 0, 30) } }); return { scene, cs, fx: cs.rings[0].fire.fx }; };

test('#463 still one fire light, and at most one shadowed light', () => {
  const { scene } = rig(), lights = []; scene.traverse((o) => { if (o.isLight) lights.push(o); });
  assert.equal(lights.length, 1);
  assert.ok(lights.filter((l) => l.castShadow).length <= 1);
});

test('#463 the fire carries sparks, a smoke column and a glow card', () => {
  const { fx } = rig();
  assert.equal(fx.sparks.geometry.attributes.position.count, FIRE_FX.sparks);
  assert.ok(fx.smoke.material.transparent && !fx.smoke.material.depthWrite);
  assert.ok(fx.glow.isSprite && fx.glow.material.blending === THREE.AdditiveBlending && fx.glow.material.depthTest !== false, 'hidden by trunks');
});

test('#463 the glow is off near the fire (the light does that), full from the trail at 60-100 m, gone far off', () => {
  const { fx } = rig(), at = (d, k = 1) => { stepFireFx(fx, 0.016, d, k); return fx.glow.material.opacity; };
  assert.equal(at(5), 0);
  assert.ok(CAMPSITE.light.distance <= FIRE_FX.glowFull, 'the impostor takes over past the light\'s range');
  for (const d of [60, 80, 100]) assert.ok(at(d) > 0.7, `bright at ${d} m`);
  assert.equal(at(200), 0);
  assert.equal(at(80, 0), 0, 'an unlit fire shows no glow');
  const s60 = (stepFireFx(fx, 0.016, 60), fx.glow.scale.x), s100 = (stepFireFx(fx, 0.016, 100), fx.glow.scale.x);
  assert.ok(s100 > s60, 'grows with distance so it stays a point of fire');
});

test('#463 sparks rise and respawn', () => {
  const { fx } = rig(), y0 = fx.pos[1];
  for (let i = 0; i < 30; i++) stepFireFx(fx, 0.05, 30);
  let high = 0; for (let i = 0; i < FIRE_FX.sparks; i++) high = Math.max(high, fx.pos[i * 3 + 1]);
  assert.ok(high > y0 && high < 8);
});
