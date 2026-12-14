// #415 Oro-Medonte's evening grade: keyed stops through golden hour, sunset, last light and night.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { eveningKeys, eveningU, dayGrade } from '../src/maps/oroMedonte.js';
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

test('the keys run in clock order: 7:40 PM last light at 1, full night at 2 (8:25 PM)', () => {
  assert.equal(eveningU(19 * 60 + 40), 1); assert.equal(eveningU(20 * 60 + 25), 2); assert.equal(eveningU(18 * 60), 0.7);
  const K = eveningKeys();
  for (let i = 1; i < K.length; i++) assert.ok(K[i][0] > K[i - 1][0]);
  assert.ok(K.some(([k]) => k === 1)); assert.equal(K.at(-1)[0], 2);
});

test('the evening darkens step by step: 6 PM golden, 7 PM sunset, 7:40 last light, then night', () => {
  const r = rig(), sun = [], amb = [], sunY = [];
  for (const [h, m] of [[15, 30], [18, 0], [19, 0], [19, 40]]) { at(r, h, m); sun.push(r.night.moon.intensity); amb.push(r.hemi.intensity); sunY.push(r.night.moonDir.y); }
  r.d.updateU(eveningU(21 * 60 + 40)); const nightAmb = r.hemi.intensity;
  for (let i = 1; i < 4; i++) assert.ok(amb[i] < amb[i - 1], `ambient falls (${amb})`);
  assert.ok(sunY[1] < sunY[0] && sunY[2] < sunY[1] && sunY[3] < sunY[2], 'the sun lowers');
  assert.ok(sun[1] > 2.5, 'golden hour keeps a strong low sun');
  assert.ok(nightAmb <= amb[3] + 1e-6);
  // golden-hour sun is warm (red over blue), the 7:00 PM and 7:40 PM horizons carry the ember band
  at(r, 18, 0); assert.ok(r.night.moon.color.r > r.night.moon.color.b * 1.5);
  at(r, 19, 0); assert.ok(r.mat.uniforms.band.value.r > 0.01);
  at(r, 19, 40); assert.ok(r.mat.uniforms.band.value.r > 0.01);
});

test('nothing goes flat grey or black: the fog keeps a hue at every stop', () => {
  const r = rig();
  for (const [h, m] of [[18, 0], [19, 0], [19, 40], [20, 15]]) {
    at(r, h, m);
    const f = r.scene.fog.color;
    assert.ok(sat(f) > 0.2, `${h}:${m} fog has colour (${f.getHexString()})`);
    assert.ok(Math.max(f.r, f.g, f.b) > 0.004, `${h}:${m} fog not black (${f.getHexString()})`);
    if (h * 60 + m >= 19 * 60 + 40) assert.ok(f.b > f.r, `${h}:${m} after last light the haze is blue-violet (${f.getHexString()})`);
  }
});
