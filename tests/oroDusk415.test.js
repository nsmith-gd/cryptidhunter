// #415 Oro-Medonte's evening grade: keyed stops through golden hour, sunset, last light and night.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { eveningKeys, eveningU, dayGrade, ORO } from '../src/maps/oroMedonte.js';
import { DUSK_NIGHT, lightPhase, phaseU } from '../src/maps/cinematicLighting.js';
import { DaylightCycle } from '../src/maps/daylight.js';

function rig() {
  const mat = { uniforms: { horizon: { value: new THREE.Color() }, zenith: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, band: { value: new THREE.Color() } } };
  const night = { moon: new THREE.DirectionalLight(), moonDir: new THREE.Vector3(0, 1, 0), sky: { children: [{ material: mat }, { material: { opacity: 0 } }] }, cfg: {} };
  const scene = { fog: new THREE.FogExp2(0xffffff, 0.01), background: new THREE.Color() };
  const hemi = new THREE.HemisphereLight();
  return { d: new DaylightCycle({ night, hemi, scene, day: dayGrade(), grades: { keys: eveningKeys() } }), night, scene, hemi, mat };
}
const at = (r, h, m) => r.d.updateU(eveningU(h * 60 + m));
const sat = (c) => { const hsl = {}; c.getHSL(hsl); return hsl.s; };

test('#426/#438 the keys run in order on the light phase: golden at the start, last light 7:45, night 8:15, deepest by ~9 PM', () => {
  const C = ORO.dusk, at = (p) => C.startMin + p * (C.endMin - C.startMin);
  assert.equal(eveningU(C.startMin), 0.7); assert.equal(eveningU(at(DUSK_NIGHT.lastLight)), 1); assert.equal(eveningU(at(DUSK_NIGHT.nightBy)), 2);
  assert.ok(Math.abs(eveningU(19 * 60 + 45) - 1) < 1e-6 && Math.abs(eveningU(20 * 60 + 15) - 2) < 1e-6, '#438 the lingering sunset: last light 7:45, night 8:15 PM');
  assert.equal(eveningU(at(DUSK_NIGHT.deepBy)), 2.5); assert.equal(eveningU(C.endMin), 2.5); assert.equal(eveningU(15 * 60 + 30), 0);
  const K = eveningKeys();
  for (let i = 1; i < K.length; i++) assert.ok(K[i][0] > K[i - 1][0]);
  assert.ok(K.some(([k]) => k === 1) && K.some(([k]) => k === 2)); assert.equal(K.at(-1)[0], 2.5);
});

test('#426/#438 the evening darkens at every check: 6:00, 7:00, 7:50, 9:00 PM; the start is a low warm sun', () => {
  const r = rig(), sun = [], amb = [], sky = [];
  for (const [h, m] of [[18, 0], [19, 0], [19, 50], [21, 0]]) { at(r, h, m); sun.push(r.night.moon.intensity); amb.push(r.hemi.intensity); sky.push(r.mat.uniforms.zenith.value.getHSL({}).l); }
  for (let i = 1; i < 4; i++) { assert.ok(amb[i] < amb[i - 1], `ambient falls (${amb})`); assert.ok(sun[i] < sun[i - 1] + 0.4, `the key fades (${sun})`); assert.ok(sky[i] <= sky[i - 1], `the sky darkens (${sky})`); }
  assert.ok(amb[3] < 0.5 && sun[3] < 0.5, `9 PM is deep night: the torch matters (ambient ${amb[3]}, moon ${sun[3]})`);
  at(r, 17, 30); assert.ok(r.night.moon.intensity > 2.5 && r.night.moonDir.y < 0.3 && r.night.moon.color.r > r.night.moon.color.b * 1.5, 'the start: a strong, low, warm sun');
  at(r, 18, 15); assert.ok(r.mat.uniforms.band.value.r > 0.01, 'the sunset ember band');
  at(r, 20, 30); assert.ok(r.night.moon.color.b > r.night.moon.color.r, 'a cool moon at night'); assert.ok(r.scene.fog.density > 0.025, 'the haze closes in');
});

test('#426 a different trip clock still ends in darkness (the curve follows the phase, not clock times)', () => {
  const C = { startMin: 16 * 60, endMin: 19 * 60 };
  assert.equal(lightPhase(17 * 60 + 30, C), 0.5);
  assert.equal(phaseU(C.startMin, C), 0.7); assert.equal(phaseU(C.endMin, C), 2.5); assert.ok(phaseU(C.startMin + DUSK_NIGHT.nightBy * 180 + 1, C) >= 2);
  let prev = -1; for (let m = C.startMin; m <= C.endMin; m += 5) { const u = phaseU(m, C); assert.ok(u >= prev); prev = u; }
});

test('nothing goes flat grey or black: the fog keeps a hue at every stop', () => {
  const r = rig();
  for (const [h, m] of [[17, 30], [18, 15], [18, 45], [19, 30], [19, 50], [21, 0]]) {
    at(r, h, m);
    const f = r.scene.fog.color;
    assert.ok(sat(f) > 0.2, `${h}:${m} fog has colour (${f.getHexString()})`);
    assert.ok(Math.max(f.r, f.g, f.b) > 0.004, `${h}:${m} fog not black (${f.getHexString()})`);
    if (h * 60 + m >= 19 * 60 + 50) assert.ok(f.b > f.r, `${h}:${m} after last light the haze is blue-violet (${f.getHexString()})`);
  }
});
