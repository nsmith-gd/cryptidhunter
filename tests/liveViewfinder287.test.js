// #287 The viewfinder's live line names the same problem the graded photo would, by creatureQuality's own
// thresholds: too dark, too small or far (with a rough distance), blur, part hidden, head hidden, else good.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PhotoCamera } from '../src/hunt/photoCamera.js';
import { PHOTO_EVIDENCE } from '../src/evidence/photoEvidence.js';

// liveCheck on a stand-in camera: evaluate() returns the shot; light comes from a scene lamp near the subject.
function live({ shot, lux = 'bright', shake = 0, look = 0 }) {
  const scene = new THREE.Scene();
  if (lux === 'bright') { const l = new THREE.PointLight(0xffffff, 6, 0, 2); l.position.set(0, 2, 0); scene.add(l); }
  scene.updateMatrixWorld(true);
  const self = { evaluate: () => ({ subject: 'creature', subjectPoint: new THREE.Vector3(0, 1, 0), ...shot }), scene,
    evidenceContext: () => ({ ambient: 0.03 }), getShake: () => shake, lookSpeed: look };
  return PhotoCamera.prototype.liveCheck.call(self);
}
const good = { visible: 6, samples: 6, screenSize: 0.4, distance: 8, headVisible: true };
const firstProblem = (q) => q.problems[0] ?? '';

test('a clear, lit, steady, close frame: "Good frame: shoot", and the graded photo has no problems', () => {
  const r = live({ shot: good });
  assert.equal(r.text, 'Good frame: shoot');
  assert.deepEqual(r.quality.problems, []);
  assert.ok(r.quality.diagnostic);
});

test('torch off and no lamp: "Too dark", the same as the grade says', () => {
  const r = live({ shot: good, lux: 'none' });
  assert.equal(r.text, 'Too dark: it needs light on it');
  assert.ok(r.light < PHOTO_EVIDENCE.darkBelow);
  assert.match(firstProblem(r.quality), /^Too dark/);
});

test('far away: "Too small or far: about 35 m, get within ~15 m" (rounded to 5 m)', () => {
  const r = live({ shot: { ...good, distance: 34, screenSize: 0.05 } });
  assert.equal(r.text, 'Too small or far: about 35 m, get within ~15 m');
  assert.ok(r.quality.problems.some((p) => /^Too small/.test(p)));
});

test('turning the view fast: "Hold still: it will blur", the same as the grade says', () => {
  const r = live({ shot: good, look: 20 });
  assert.equal(r.text, 'Hold still: it will blur');
  assert.ok(r.steadiness < PHOTO_EVIDENCE.blurBelow);
  assert.ok(r.quality.problems.some((p) => /^Blurred/.test(p)));
});

test('head out of sight: "Its head is hidden: wait for a clear view", and the photo would not be diagnostic', () => {
  const r = live({ shot: { ...good, headVisible: false } });
  assert.equal(r.text, 'Its head is hidden: wait for a clear view');
  assert.ok(r.quality.problems.some((p) => /^Head not in the shot/.test(p)));
  assert.equal(r.quality.diagnostic, false);
});

test('the live line is "good" exactly when the graded photo has no problems', () => {
  for (const shot of [good, { ...good, visible: 2 }, { ...good, screenSize: 0.08, distance: 20 }, { ...good, headVisible: false }])
    for (const lux of ['bright', 'none']) for (const look of [0, 20]) {
      const r = live({ shot, lux, look });
      assert.equal(r.key === 'good', r.quality.problems.length === 0, JSON.stringify({ shot, lux, look, key: r.key, p: r.quality.problems }));
    }
});

test('no creature in frame: no live line', () => {
  const self = { evaluate: () => ({ subject: null }) };
  assert.equal(PhotoCamera.prototype.liveCheck.call(self), null);
});
