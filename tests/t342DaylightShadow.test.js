import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DaylightCycle } from '../src/maps/daylight.js';
import { DAYLIGHT_SHADOW_CREEP } from '../src/maps/daylight.js';
import { timeOfDayConfig } from '../src/maps/atmosphere.js';

// #342 On the daylight map the sun's shadow was forced to re-render every frame (DaylightCycle set shadowAge = 99 on
// every update), a whole extra scene pass. It's re-aimed now only once the sun has really moved.

function rig() {
  const night = { moon: { color: new THREE.Color(), intensity: 1 }, moonDir: new THREE.Vector3(0, 1, 0), shadowAge: 0,
    sky: { children: [] } };
  const scene = { fog: new THREE.FogExp2(0x888888, 0.01), background: new THREE.Color() };
  const day = timeOfDayConfig('forest', 'dusk');
  return { night, cycle: new DaylightCycle({ night, hemi: new THREE.HemisphereLight(), scene, day: { ...day, moonDir: [0.3, 0.9, 0.2] } }) };
}

test('20 minutes of afternoon at 60 fps re-aim the sun a bounded number of times, not every frame (#457: at most one frame in 15, so it creeps)', () => {
  const { night, cycle } = rig();
  let forced = 0;
  const frames = 20 * 60 * 60;
  for (let f = 0; f <= frames; f++) {
    night.shadowAge = 0;
    cycle.update(f / frames);
    if (night.shadowAge === 99) forced++;
  }
  assert.ok(forced >= 2, `the sun's shadow still follows it (${forced})`);
  assert.ok(forced <= frames / DAYLIGHT_SHADOW_CREEP.every + 2, `${forced} forced re-renders in ${frames} frames`);
});

test('a frame where the sun has not moved forces nothing', () => {
  const { night, cycle } = rig();
  cycle.update(0.3); night.shadowAge = 0;
  for (let i = 0; i < 50; i++) cycle.update(0.3);
  assert.equal(night.shadowAge, 0);
});
