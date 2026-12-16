// #438 A sunset that lingers: the sun eases along its own path, nearly still 6:00-7:30 PM, and the shadows step.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { eveningKeys, eveningU, dayGrade, sunPath, ORO } from '../src/maps/oroMedonte.js';
import { sunAt, smoothKnots, SUN_PATH, DUSK_NIGHT } from '../src/maps/cinematicLighting.js';
import { DaylightCycle, DAYLIGHT_SHADOW_STEP } from '../src/maps/daylight.js';

const RATE = (ORO.dusk.endMin - ORO.dusk.startMin) / (ORO.dusk.seconds / 60);   // trip min per real min at 1×
const degPerRealMin = (m) => { const a = sunPath(m), b = sunPath(m + 1); return Math.hypot(b.el - a.el, b.az - a.az) * RATE; };

test('#438 the trip clock is unchanged (20 real minutes, 5:30 PM to 9:40 PM)', () => {
  assert.equal(ORO.dusk.seconds, 1200); assert.equal(ORO.dusk.startMin, 17 * 60 + 30); assert.equal(ORO.dusk.endMin, 21 * 60 + 40);
});

test('#438 the sun barely moves 6:00-7:30 PM (under 4 degrees per real minute) and never jumps', () => {
  for (let m = 18 * 60; m < 19 * 60 + 30; m += 5) assert.ok(degPerRealMin(m) < 4, `${m}: ${degPerRealMin(m).toFixed(2)}°/real min`);
  for (let m = ORO.dusk.startMin; m < 19 * 60 + 58; m += 2) assert.ok(degPerRealMin(m) < 40, `no jump at ${m}`);
  const el = [];
  for (let m = ORO.dusk.startMin; m <= 19 * 60 + 58; m += 2) el.push(sunPath(m).el);
  for (let i = 1; i < el.length; i++) assert.ok(el[i] <= el[i - 1] + 1e-9, 'the sun only sinks');
  assert.ok(sunPath(19 * 60).el > 3, 'still a low warm sun at 7 PM');   // #453 the path starts low (8.5 degrees) and holds
});

test('#438 the key dims to almost nothing before the sun hands over to the moon', () => {
  const h = SUN_PATH.handover, eps = 1e-4;
  const before = sunAt(h - eps), after = sunAt(h + eps);
  assert.ok(before.sun && !after.sun && after.dir == null);
  assert.ok(before.dim < 0.06 && after.dim < 0.06, `dim ${before.dim} / ${after.dim}`);
  assert.equal(sunAt(0.3).dim, 1);
  // #462 the moon comes back up slowly, over the night's darkening: full by moonRise (deep night), not already at nightBy
  assert.ok(sunAt(DUSK_NIGHT.nightBy).dim < 0.5 && sunAt(SUN_PATH.moonRise).dim === 1, 'the moon is back at full by deep night');
  let prev = 0; for (let p = SUN_PATH.handover; p <= SUN_PATH.moonRise; p += 0.01) { const d = sunAt(p).dim; assert.ok(d >= prev - 1e-9); prev = d; }
});

test('#438 smoothKnots passes through its knots and stays monotone between them', () => {
  const K = SUN_PATH.el;
  for (const [x, y] of K) assert.ok(Math.abs(smoothKnots(K, x) - y) < 1e-9);
  let prev = Infinity; for (let x = 0; x <= 0.6; x += 0.005) { const y = smoothKnots(K, x); assert.ok(y <= prev + 1e-9); prev = y; }
});

test('#438 the daylight cycle aims the light at the sun path, and re-aims the shadows with it (#462 continuously)', () => {
  const mat = { uniforms: { horizon: { value: new THREE.Color() }, zenith: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, band: { value: new THREE.Color() } } };
  const night = { moon: new THREE.DirectionalLight(), moonDir: new THREE.Vector3(0, 1, 0), sky: { children: [{ material: mat }, { material: { opacity: 0 } }] }, cfg: {} };
  const scene = { fog: new THREE.FogExp2(0xffffff, 0.01), background: new THREE.Color() };
  const d = new DaylightCycle({ night, hemi: new THREE.HemisphereLight(), scene, day: dayGrade(), grades: { keys: eveningKeys() } });
  const go = (m) => d.updateU(eveningU(m), sunPath(m));
  go(18 * 60); const s = sunPath(18 * 60);
  assert.ok(night.moonDir.clone().angleTo(new THREE.Vector3(...s.dir)) < 1e-6, 'the light points along the sun path');
  const r0 = d.reaims ?? 0;
  for (let m = 18 * 60; m <= 19 * 60 + 30; m += 0.25) go(m);   // 90 trip min in quarter-minute ticks
  const steps = (d.reaims ?? 0) - r0;
  // #462 the shadows follow the sun continuously: re-aimed every other update (30 a second in play), not in steps
  assert.ok(steps > 361 / 15 && steps <= 361 / 2 + 2, `re-aimed every other update (${steps})`);
  assert.ok(night.aimDir.angleTo(night.moonDir) <= DAYLIGHT_SHADOW_STEP + 1e-9, 'the aim never lags more than a step');
});
