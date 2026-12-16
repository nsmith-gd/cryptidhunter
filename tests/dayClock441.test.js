// #441 The Oro-Medonte day clock: dusk lingers at the start (the sun and its shadows hold still), then the light falls
// into the dark at a steady rate, with no holds or sudden steps, so the walk back is at night. (#438 owns the light's
// look and its curve on the clock; this paces the clock so the curve plays out that way in real time.)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { eveningKeys, eveningU, sunPath, dayGrade, ORO } from '../src/maps/oroMedonte.js';
import { DaylightCycle, DAYLIGHT_SHADOW_STEP, DAYLIGHT_SHADOW_CREEP, nightAt } from '../src/maps/daylight.js';
import { clockAt, elapsedAt, clockPace } from '../src/hunt/huntLoop.js';

const C = ORO.dusk, hm = (h, m = 0) => h * 60 + m;
function rig() {
  const mat = { uniforms: { horizon: { value: new THREE.Color() }, zenith: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, band: { value: new THREE.Color() } } };
  const night = { moon: new THREE.DirectionalLight(), moonDir: new THREE.Vector3(0, 1, 0), sky: { children: [{ material: mat }, { material: { opacity: 0 } }] }, cfg: {} };
  const hemi = new THREE.HemisphereLight();
  const d = new DaylightCycle({ night, hemi, scene: { fog: new THREE.FogExp2(0xffffff, 0.01), background: new THREE.Color() }, day: dayGrade(), grades: { keys: eveningKeys() } });
  return { d, night, hemi };
}
const at = (r, sec) => { const m = clockAt(sec, C); r.d.updateU(eveningU(m), sunPath(m)); };
/** the light on open ground: sky fill plus the key light on the ground */
const light = (r, sec) => { at(r, sec); return r.hemi.intensity + r.night.moon.intensity * Math.max(0, r.night.moonDir.y); };

test('the clock keeps its ends and its times, on a pace that lingers first', () => {
  assert.equal(clockAt(0, C), hm(17, 30)); assert.equal(clockAt(C.seconds, C), hm(21, 40)); assert.equal(clockAt(C.seconds + 99, C), hm(21, 40));
  assert.ok(clockAt(180, C) - C.startMin <= 2, '#457 the first 3 real minutes cover under 2 trip minutes');
  for (let s = 0; s <= C.seconds; s += 37) assert.ok(Math.abs(elapsedAt(clockAt(s, C), C) - s) < 1e-6, `round trip at ${s}`);
  let prev = -1; for (let s = 0; s <= C.seconds; s += 5) { const m = clockAt(s, C); assert.ok(m > prev); prev = m; }
  assert.ok(clockPace(60, C) < 0.6 && clockPace(400, C) > 15, 'slow while dusk holds, steady after');
  const E = { startMin: 0, endMin: 100, seconds: 50 }; assert.equal(clockAt(25, E), 50); assert.equal(elapsedAt(50, E), 25);   // no pace: even, as before
});

test('standing still at the start: through the 3-minute hold the sun barely moves (well under half a degree)', () => {
  const r = rig(); at(r, 0);
  const sun0 = r.night.moonDir.clone(), l0 = light(r, 0);
  for (let s = 0; s <= 180; s += 1 / 4) at(r, s);
  assert.ok(r.night.moonDir.angleTo(sun0) < DAYLIGHT_SHADOW_STEP, `the sun moved ${(r.night.moonDir.angleTo(sun0) * 180 / Math.PI).toFixed(2)}°`);
  assert.ok(Math.abs(light(r, 180) / l0 - 1) < 0.02, 'and the light holds');
});

test('#457 the shadows creep with the sun, never jump: over the whole trip at 60 updates a second, every re-aim is tiny', () => {
  const r = rig(); at(r, 0);
  let biggest = 0, n = 0, prev = r.d.reaims;
  // (#438's sun-to-moon handover swaps the light's direction while the key light is dimmed to a few percent, and the moon
  // settles in under a faint light: no shadow to see. Counted: steps while the key light can cast a visible shadow)
  for (let f = 1; f <= 900 * 60; f++) { at(r, f / 60); if (r.d.reaims !== prev) { prev = r.d.reaims; n++; if (r.night.moon.intensity > 0.5) biggest = Math.max(biggest, r.d.lastAimStep); } }
  const deg = biggest * 180 / Math.PI;
  assert.ok(deg < 0.04, `the largest single shadow step is ${deg.toFixed(3)}° (a creep, not a jump)`);
  assert.ok(n <= 900 * 60 / DAYLIGHT_SHADOW_CREEP.every + 2, `${n} re-aims: at most one frame in ${DAYLIGHT_SHADOW_CREEP.every}`);
});

test('after the hold the light only ever falls, in small even steps (no jumps), until night', () => {
  const r = rig(), L = []; for (let s = 180; s <= 720; s += 10) L.push(Math.log(light(r, s)));
  const drops = L.slice(1).map((v, i) => L[i] - v), total = L[0] - L.at(-1), even = total / drops.length;
  // (the one brief lift: #438's key light dips at the sun-to-moon handover and the moon comes up, a hair brighter)
  for (const x of drops) { assert.ok(x > -0.3 * even, `never brightens noticeably (${x.toFixed(3)})`); assert.ok(x < even * 3.5, `no sudden step (${x.toFixed(3)} vs an even ${even.toFixed(3)})`); }
  assert.ok(total > 1.5, `a real fall into the dark (${total.toFixed(2)} in log light)`);
});

test('#457 dark by the photo: night 10.5 real minutes in, deepest by 12; the walk back is at night', () => {
  assert.equal(nightAt(clockAt(630, C), C), 1, 'night by 10.5 real minutes');
  assert.equal(nightAt(clockAt(480, C), C), 0, 'still light at 8 real minutes');
  assert.ok(elapsedAt(C.failsMin, C) / 60 > 8 && elapsedAt(C.failsMin, C) / 60 < 9.5, 'the light fails about 8.7 real minutes in');
  assert.ok(eveningU(clockAt(630, C)) >= 2 - 1e-9, 'the grade is night when the game says night');
  assert.ok(eveningU(clockAt(720, C)) >= 2.5 - 1e-9 && eveningU(C.endMin) === 2.5, 'deepest night from 12 real minutes');
});
