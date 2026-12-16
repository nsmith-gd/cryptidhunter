// #453 Sunset light that holds: the sun's direction turns by under 1 degree per real minute while it casts shadows, the
// light eases over a few real seconds (no step), and a big move of the sun is walked over in small shadow re-aims.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { eveningKeys, eveningU, dayGrade, sunPath, ORO } from '../src/maps/oroMedonte.js';
import { paceSeconds } from '../src/maps/cinematicLighting.js';
import { DaylightCycle, SUN_SHADOW_STEP, LIGHT_EASE } from '../src/maps/daylight.js';

const dirAt = (m) => new THREE.Vector3(...sunPath(m).dir);

function rig() {
  const mat = { uniforms: { horizon: { value: new THREE.Color() }, zenith: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, band: { value: new THREE.Color() } } };
  const night = { moon: new THREE.DirectionalLight(), moonDir: new THREE.Vector3(0, 1, 0), sky: { children: [{ material: mat }, { material: { opacity: 0 } }] }, cfg: {} };
  const scene = { fog: new THREE.FogExp2(0xffffff, 0.01), background: new THREE.Color() };
  const d = new DaylightCycle({ night, hemi: new THREE.HemisphereLight(), scene, day: dayGrade(), grades: { keys: eveningKeys() } });
  return { d, night, scene };
}

test('#453 the trip clock is untouched (20 real minutes, 5:30 PM to 9:40 PM)', () => {
  assert.equal(ORO.dusk.seconds, 1200); assert.equal(ORO.dusk.startMin, 17 * 60 + 30); assert.equal(ORO.dusk.endMin, 21 * 60 + 40);
});

/** The clock reading `sec` real seconds into the trip, on its pace (#441): bisection on paceSeconds. */
const clockAtSec = (sec) => { let a = ORO.dusk.startMin, b = ORO.dusk.endMin; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (paceSeconds(m, ORO.dusk) < sec) a = m; else b = m; } return (a + b) / 2; };

test('#453 while the sun casts shadows its direction turns under 1 degree per real minute (on the paced clock)', () => {
  let worst = 0;
  for (let sec = 0; ; sec += 5) {
    const m = clockAtSec(sec), m2 = clockAtSec(sec + 60), b = sunPath(m2);   // one real minute later
    if (!b.sun || b.dim < 0.5) break;               // the key light is fading out: no readable shadow
    worst = Math.max(worst, THREE.MathUtils.radToDeg(dirAt(m).angleTo(dirAt(m2))));
  }
  assert.ok(worst > 0 && worst < 1, `worst ${worst.toFixed(2)} deg per real minute`);
  const total = THREE.MathUtils.radToDeg(dirAt(ORO.dusk.startMin).angleTo(dirAt(19 * 60 + 30)));
  assert.ok(total < 8, `a small arc over the whole golden hour (${total.toFixed(1)} deg)`);
});

test('#453 the light eases: a frame-to-frame step in the clock moves the grade only a little, and it settles', () => {
  const { d, scene } = rig();
  const m0 = 19 * 60 + 30;
  d.updateU(eveningU(m0), sunPath(m0), 1 / 60);
  const f0 = scene.fog.density;
  d.updateU(eveningU(m0 + 6), sunPath(m0 + 6), 1 / 60);   // a 6 trip-minute jump (under the snap): eased
  const f1 = scene.fog.density;
  for (let i = 0; i < 60 * 6 * LIGHT_EASE.tau; i++) d.updateU(eveningU(m0 + 6), sunPath(m0 + 6), 1 / 60);
  const f2 = scene.fog.density;
  assert.notEqual(f0, f2);
  assert.ok(Math.abs(f1 - f0) < 0.02 * Math.abs(f2 - f0), `first frame moves under 2% of the way (${f0} ${f1} ${f2})`);
  assert.ok(Math.abs(f2 - f0) > 0 && Math.abs(d.ease.u - eveningU(m0 + 6)) < 1e-3, 'settles on the clock');
  // a big jump (a look spot) is taken at once
  d.updateU(eveningU(20 * 60 + 30), sunPath(20 * 60 + 30), 1 / 60);
  assert.ok(Math.abs(d.ease.u - eveningU(20 * 60 + 30)) < 1e-9);
});

test('#453 a big move of the sun is walked over in small shadow re-aims (one a frame), never one pop', () => {
  const { d, night } = rig();
  d.updateU(eveningU(18 * 60), sunPath(18 * 60), 1 / 60);
  const start = night.aimDir.clone();
  // scrub-like: the light direction moves by a few degrees but the grade axis stays under the snap
  const m1 = 19 * 60 + 40;
  let maxStep = 0, prev = night.aimDir.clone();
  for (let i = 0; i < 60 * 30; i++) {
    d.updateU(eveningU(m1), sunPath(m1), 1 / 60);
    maxStep = Math.max(maxStep, prev.angleTo(night.aimDir)); prev.copy(night.aimDir);
  }
  assert.ok(start.angleTo(night.aimDir) > 0.02, 'the shadows did follow');
  assert.ok(maxStep <= 2.5 * SUN_SHADOW_STEP, `largest single re-aim ${THREE.MathUtils.radToDeg(maxStep).toFixed(3)} deg`);
  assert.ok(night.aimDir.angleTo(night.moonDir) <= SUN_SHADOW_STEP + 1e-9);
});
