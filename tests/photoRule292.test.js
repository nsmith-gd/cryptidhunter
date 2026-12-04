// #292 The photo rule: your torch beam on the creature caps the photo at grade 1 with the named problem, and the
// viewfinder's live line says the same. Lit by the scene with the beam off it, the same frame grades 2+.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PhotoCamera } from '../src/hunt/photoCamera.js';
import { creatureQuality, BEAM_PROBLEM } from '../src/evidence/photoEvidence.js';
import { gradeOf } from '../src/evidence/quality.js';

const good = { visible: 6, samples: 6, screenSize: 0.4, distance: 8, headVisible: true };
function live(beam) {
  const scene = new THREE.Scene(), l = new THREE.PointLight(0xffffff, 6, 0, 2); l.position.set(0, 2, 0); scene.add(l);
  scene.updateMatrixWorld(true);
  const self = { evaluate: () => ({ subject: 'creature', subjectPoint: new THREE.Vector3(0, 1, 0), ...good }), scene,
    evidenceContext: () => ({ ambient: 0.03, beamOn: () => beam }), getShake: () => 0, lookSpeed: 0 };
  return PhotoCamera.prototype.liveCheck.call(self);
}

test('beam on it: grade 1 at best, the named problem first, nothing diagnostic', () => {
  const q = creatureQuality({ shot: good, light: 0.95, steadiness: 1, beamOn: true });
  assert.equal(gradeOf(q.Q).grade, 1);
  assert.equal(q.problems[0], BEAM_PROBLEM);
  assert.equal(q.diagnostic, false);
});

test('the same frame lit by the scene, beam off it: grade 2 or better and diagnostic', () => {
  const q = creatureQuality({ shot: good, light: 0.95, steadiness: 1 });
  assert.ok(gradeOf(q.Q).grade >= 2);
  assert.ok(q.diagnostic);
});

test('the viewfinder names it live: "Your light is on it: eyes flared, turned away"', () => {
  assert.equal(live(true).text, 'Your light is on it: eyes flared, turned away');
  assert.equal(live(true).key, 'beam');
  assert.equal(live(false).text, 'Good frame: shoot');
});
