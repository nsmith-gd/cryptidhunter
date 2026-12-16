// #469 Dusk light changes smoothly: the sun's direction, colour and intensity, the ambient and the fog follow the trip
// clock every frame with no steps; only the shadow map is drawn from the stepped aim (and stays steady between redraws).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { NightLighting } from '../src/maps/nightLighting.js';
import { DaylightCycle } from '../src/maps/daylight.js';
import { eveningU, sunPath, eveningKeys, dayGrade, duskGrade, nightGrade, ORO } from '../src/maps/oroMedonte.js';

function rig() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), hemi = new THREE.HemisphereLight(), moon = new THREE.DirectionalLight();
  scene.add(hemi, moon);
  const night = new NightLighting({ scene, camera, hemi, moon, config: dayGrade() });
  const day = new DaylightCycle({ night, hemi, scene, day: dayGrade(), grades: { dusk: duskGrade(), night: nightGrade(), keys: eveningKeys() } });
  return { scene, night, day, moon, hemi };
}
const lightDir = (moon) => moon.position.clone().sub(moon.target.position).normalize();

test('#469 6:30-7:40 PM: the light, ambient and fog change a little every frame, never in a jump', () => {
  const r = rig(), C = ORO.dusk, focus = { x: 0, z: 0 };
  const dt = 1 / 60, minsPerSec = 0.5;   // a fast gym clock: half a trip minute a real second
  let prev = null, worstAngle = 0, worstI = 0, worstFog = 0, worstAmb = 0, frames = 0;
  for (let m = 18 * 60 + 30; m <= 19 * 60 + 40; m += minsPerSec * dt) {
    r.day.updateU(eveningU(m), sunPath(m), dt); r.night.update(focus, dt);
    const cur = { dir: lightDir(r.moon), i: r.moon.intensity, fog: r.scene.fog.density, amb: r.hemi.intensity };
    if (prev) {
      worstAngle = Math.max(worstAngle, cur.dir.angleTo(prev.dir)); worstI = Math.max(worstI, Math.abs(cur.i - prev.i));
      worstFog = Math.max(worstFog, Math.abs(cur.fog - prev.fog)); worstAmb = Math.max(worstAmb, Math.abs(cur.amb - prev.amb));
    }
    prev = cur; frames++;
  }
  void C;
  assert.ok(frames > 8000);
  assert.ok(worstAngle < 0.05 * Math.PI / 180, `the sun turns at most ${(worstAngle * 180 / Math.PI).toFixed(4)} deg a frame`);
  assert.ok(worstI < 0.01, `intensity steps at most ${worstI.toFixed(4)} a frame`);
  assert.ok(worstFog < 2e-5, `fog density at most ${worstFog.toExponential(2)} a frame`);
  assert.ok(worstAmb < 0.01, `ambient at most ${worstAmb.toFixed(4)} a frame`);
});

test('#469 the light follows the live sun every frame even between shadow redraws', () => {
  const r = rig(), focus = { x: 0, z: 0 };
  let redraws = 0, frames = 0, worst = 0;
  for (let m = 18 * 60 + 40; m < 19 * 60 + 20; m += 0.05) {
    r.moon.shadow.needsUpdate = false;
    r.day.updateU(eveningU(m), sunPath(m), 1 / 60); r.night.update(focus, 1 / 60);
    if (r.moon.shadow.needsUpdate) redraws++;
    frames++;
    worst = Math.max(worst, lightDir(r.moon).angleTo(r.night.moonDir));
  }
  assert.ok(worst < 1e-6, 'the light points along the live sun every frame');
  assert.ok(redraws < frames / 2, `shadow map redrawn ${redraws} of ${frames} frames (not every frame)`);
});

test('#469 a shadow redraw takes its matrices from the stepped aim, and the light is left on the live sun', () => {
  const r = rig();
  r.night.update({ x: 0, z: 0 }, 0);
  r.night.aimDir = new THREE.Vector3(-0.8, 0.3, -0.3).normalize();
  r.night.moonDir.set(-0.7, 0.35, -0.4).normalize(); r.night.aimLight();
  r.moon.updateMatrixWorld(); r.moon.target.updateMatrixWorld();
  r.moon.shadow.updateMatrices(r.moon);
  const camDir = new THREE.Vector3(); r.moon.shadow.camera.getWorldDirection(camDir);
  assert.ok(camDir.clone().negate().angleTo(r.night.aimDir) < 1e-4, 'the shadow camera looks down the stepped aim');
  assert.ok(lightDir(r.moon).angleTo(r.night.moonDir) < 1e-6, 'and the light itself still points along the live sun');
});

import { clockAt, elapsedAt } from '../src/hunt/huntLoop.js';
const runClock = (r, fromMin, toMin, speed, each) => {   // the trip clock at `speed`x real time, 60 frames a second
  const C = ORO.dusk; let e = elapsedAt(fromMin, C), frames = 0;
  while (clockAt(e, C) < toMin && frames < 400000) { const m = clockAt(e, C); r.day.updateU(eveningU(m), sunPath(m), 1 / 60); r.night.update({ x: 0, z: 0 }, 1 / 60); each(m); e += speed / 60; frames++; }
  return frames;
};

test('#469 a fast gym clock (60x) never makes the light snap to catch up', () => {
  const r = rig(); let snaps = -1, prev = null, worst = 0;   // the first update takes the light as it is
  runClock(r, 18 * 60 + 30, 20 * 60 + 30, 60, () => {
    if (r.day.snapped) snaps++;
    const i = r.moon.intensity; if (prev != null) worst = Math.max(worst, Math.abs(i - prev)); prev = i;
  });
  assert.equal(snaps, 0, 'no catch-up snaps');
  assert.ok(worst < 0.2, `key intensity changes at most ${worst.toFixed(3)} a frame at 60x`);
});

test('#469 the sun-to-moon handover swings the light round, never a jump (real pace)', () => {
  const r = rig(); let prev = null, worst = 0;
  runClock(r, 19 * 60 + 35, 20 * 60 + 20, 1, () => { const d = lightDir(r.moon); if (prev) worst = Math.max(worst, d.angleTo(prev)); prev = d; });
  assert.ok(worst * 180 / Math.PI < 0.5, `at most ${(worst * 180 / Math.PI).toFixed(3)} deg a frame through the handover`);
});

test('#469 a scrub or a teleport still takes the new light at once', () => {
  const r = rig();
  r.day.updateU(eveningU(18 * 60 + 30), sunPath(18 * 60 + 30), 1 / 60);
  r.day.updateU(eveningU(20 * 60 + 30), sunPath(20 * 60 + 30), 1 / 60);
  assert.ok(r.day.snapped, 'a jump of the clock itself');
});
