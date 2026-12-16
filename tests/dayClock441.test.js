// #441 The Oro-Medonte day clock: dusk lingers at the start (the sun and its shadows hold still), then the light falls
// into the dark at a steady rate, with no holds or sudden steps, so the walk back is at night.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { eveningKeys, eveningU, dayGrade, ORO, EVENING_HOLD } from '../src/maps/oroMedonte.js';
import { DaylightCycle, DAYLIGHT_SHADOW_STEP, gradeBrightness } from '../src/maps/daylight.js';
import { clockAt, elapsedAt, clockPace } from '../src/hunt/huntLoop.js';

const C = ORO.dusk, hm = (h, m = 0) => h * 60 + m;
function rig() {
  const mat = { uniforms: { horizon: { value: new THREE.Color() }, zenith: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, band: { value: new THREE.Color() } } };
  const night = { moon: new THREE.DirectionalLight(), moonDir: new THREE.Vector3(0, 1, 0), aimDir: new THREE.Vector3(0, 1, 0), sky: { children: [{ material: mat }, { material: { opacity: 0 } }] }, cfg: {} };
  const d = new DaylightCycle({ night, hemi: new THREE.HemisphereLight(), scene: { fog: new THREE.FogExp2(0xffffff, 0.01), background: new THREE.Color() }, day: dayGrade(), grades: { keys: eveningKeys() } });
  return { d, night };
}
const at = (r, sec) => r.d.updateU(eveningU(clockAt(sec, C)));
const lnB = (sec) => Math.log(gradeBrightness(eveningKeys(), eveningU(clockAt(sec, C))));

test('the clock keeps its ends and the director\'s times, on a pace that lingers first', () => {
  assert.equal(clockAt(0, C), hm(17, 30)); assert.equal(clockAt(C.seconds, C), hm(21, 40)); assert.equal(clockAt(C.seconds + 99, C), hm(21, 40));
  assert.equal(clockAt(300, C), hm(17, 30) + EVENING_HOLD.minutes, 'the first 5 real minutes cover only 6 trip minutes');
  assert.ok(Math.abs(elapsedAt(C.darkMin, C) / 60 - 10.5) < 1e-9, 'night (7:30 PM) at 10.5 real minutes');
  for (let s = 0; s <= C.seconds; s += 37) assert.ok(Math.abs(elapsedAt(clockAt(s, C), C) - s) < 1e-6, `round trip at ${s}`);
  let prev = -1; for (let s = 0; s <= C.seconds; s += 5) { const m = clockAt(s, C); assert.ok(m > prev); prev = m; }
  assert.ok(clockPace(60, C) < 1.5 && clockPace(500, C) > 15, 'slow while dusk holds, steady after');
  // a trip without a pace runs evenly, as before
  const E = { startMin: 0, endMin: 100, seconds: 50 }; assert.equal(clockAt(25, E), 50); assert.equal(elapsedAt(50, E), 25);
});

test('standing still at the start: over the first minute, and the whole 5-minute hold, the shadows never move', () => {
  const r = rig(); at(r, 0);
  const aim0 = r.night.aimDir.clone(), sun0 = r.night.moonDir.clone(), reaims = r.d.reaims;
  for (let s = 0; s <= 300; s += 1 / 4) at(r, s);
  assert.equal(r.d.reaims, reaims, 'no shadow re-aim during the hold');
  assert.ok(r.night.aimDir.angleTo(aim0) === 0, 'the light the shadows use has not moved');
  assert.ok(r.night.moonDir.angleTo(sun0) < DAYLIGHT_SHADOW_STEP, `the sun itself moved ${(r.night.moonDir.angleTo(sun0) * 180 / Math.PI).toFixed(2)}°`);
  assert.ok(Math.abs(lnB(300) - lnB(0)) < 0.02, 'and the light holds');
});

test('after the hold the light falls steadily: no stall, no lurch, until night', () => {
  const steps = []; for (let s = 345; s < 630; s += 15) steps.push(lnB(s) - lnB(s + 15));
  const mean = steps.reduce((a, b) => a + b) / steps.length;
  for (const x of steps) { assert.ok(x > mean * 0.6, `no stall (${x.toFixed(3)} vs ${mean.toFixed(3)})`); assert.ok(x < mean * 1.6, `no lurch (${x.toFixed(3)} vs ${mean.toFixed(3)})`); }
  // and it never brightens again, through to the end of the trip
  for (let s = 0; s < C.seconds; s += 10) assert.ok(lnB(s + 10) <= lnB(s) + 1e-9);
  assert.ok(Math.abs(eveningU(C.failsMin) - 1) < 1e-9 && Math.abs(eveningU(C.darkMin) - 2) < 1e-9, 'last light 6:45, night 7:30 PM');
});

test('the walk back is in the dark: from 10.5 real minutes it is night, deepest from 8:15 PM', () => {
  assert.ok(eveningU(clockAt(630, C)) >= 2 - 1e-9);
  assert.equal(eveningU(hm(20, 15)), 2.5); assert.equal(eveningU(C.endMin), 2.5);
  assert.ok(elapsedAt(hm(20, 15), C) / 60 < 15, 'deep night with over 5 real minutes of trip left');
});
