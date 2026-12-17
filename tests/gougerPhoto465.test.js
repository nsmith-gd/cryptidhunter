// #465 Close Gouger photos count: the tree impostor cards (drawn only far off) no longer block the lens, the camera
// also looks for the creature's own model, one rule says "a photo of the target" for the album and the hunt, and the
// extraction manifest lists every photo of it with its distance and score.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PhotoCamera, isPhotoOf } from '../src/hunt/photoCamera.js';
import { HuntLoop } from '../src/hunt/huntLoop.js';
import { manifestText } from '../src/hunt/expedition.js';
import { buildImpostorTiers } from '../src/render/impostors.js';
import { gougerPhotoGrade } from '../src/cryptids/dangerLadder.js';

/** A stand-in for the camera: just what the sight-line methods use. */
function lens(scene, at = new THREE.Vector3(0, 1.6, 0), look = new THREE.Vector3(0, 0.6, -5)) {
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 500);
  camera.position.copy(at); camera.lookAt(look); camera.updateMatrixWorld(true);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const P = PhotoCamera.prototype;
  const self = { scene, camera, frustum, raycaster: new THREE.Raycaster() };
  for (const k of ['modelVisibility', 'firstHit', 'blocks', 'clearLine']) self[k] = P[k].bind(self);
  return self;
}
function beast(z) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 0.6), new THREE.MeshBasicMaterial());
  body.position.y = 0.6; g.add(body); g.position.z = z; g.updateMatrixWorld(true);
  return g;
}

test('a hidden tree source between you and the Gouger blocks it; its impostor card does not', () => {
  const scene = new THREE.Scene(), go = beast(-5); scene.add(go);
  // the impostor tier for one tree right beside you: a crown-wide card
  const kit = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 1);
  kit.name = 'kit-beech'; kit.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0.3, 0, -0.8)); kit.count = 1;
  const atlas = { bounds: new Map([['beech', { r: 6.5, y0: 0, y1: 15 }]]), cell: new Map([['beech', 0]]), cols: 4, rows: 4, texture: null };
  const parent = new THREE.Group(); scene.add(parent);
  const tiers = buildImpostorTiers(atlas, [kit], 'tree', parent);
  for (const t of tiers) { t.mesh.visible = false; t.mesh.userData.drawnByTwins = true; }
  scene.updateMatrixWorld(true);
  const L = lens(scene), eye = L.camera.position.clone();
  assert.equal(L.clearLine(eye, new THREE.Vector3(0, 0.6, -5), go), true, 'the far-off cards never block a sight line');
  const mv = L.modelVisibility(eye, go);
  assert.ok(mv.n > 0 && mv.hits === mv.n, `every model ray reaches the Gouger (${mv.hits}/${mv.n})`);
  // a real (hidden, twin-drawn) trunk in the way still blocks
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(3, 4, 0.4), new THREE.MeshBasicMaterial());
  trunk.position.set(0, 1, -2.5); trunk.visible = false; trunk.userData.drawnByTwins = true; scene.add(trunk); scene.updateMatrixWorld(true);
  assert.equal(L.clearLine(eye, new THREE.Vector3(0, 0.6, -5), go), false);
  assert.equal(L.modelVisibility(eye, go).hits, 0);
});

test('one rule for a photo of the target: the album and the hunt agree', () => {
  const hit = { result: 'HIT', subject: 'Sidehill Gouger' };
  assert.equal(isPhotoOf(hit, 'Sidehill Gouger'), true);
  assert.equal(isPhotoOf({ result: 'MISS', subject: null }, 'Sidehill Gouger'), false);
  assert.equal(isPhotoOf({ result: 'HIT', subject: 'Bigfoot' }, 'Sidehill Gouger'), false);
  const h = { stage: 'search', target: 'Sidehill Gouger', photos: [], photo: null, shotsTaken: 0, missedShots: 0, elapsed: 30 };
  HuntLoop.prototype.onPhoto.call(h, { subject: 'Sidehill Gouger', distance: 24, score: 21 });
  HuntLoop.prototype.onPhoto.call(h, { subject: 'Sidehill Gouger', distance: 4, score: 99 });
  assert.equal(h.stage, 'extract', 'a photo of it lets you drive out with it');
  assert.equal(h.photos.length, 2);
  assert.equal(h.photo.score, 99, 'the best photo is the close one');
});

test('the grade is distance-led: close beats far, the display pose adds, shake costs', () => {
  const near = gougerPhotoGrade({ distance: 4 }), far = gougerPhotoGrade({ distance: 24 });
  assert.ok(near.mul > far.mul);
  assert.ok(gougerPhotoGrade({ distance: 8, stage: 2 }).bonus > 0);
  assert.ok(gougerPhotoGrade({ distance: 8, sprinting: true }).mul < gougerPhotoGrade({ distance: 8 }).mul);
});

test('the manifest lists every photo of the target with distance and score, and says yes or no', () => {
  const t = manifestText({ photos: 3, targetPhotos: 2, target: 'Sidehill Gouger',
    targetShots: [{ distance: 24.2, score: 21, source: 'handheld camera' }, { distance: 4.1, score: 99, source: 'handheld camera' }] });
  assert.match(t, /Photo of the Sidehill Gouger: yes/);
  assert.match(t, /1\. 24 m, score 21/);
  assert.match(t, /2\. 4 m, score 99/);
  assert.match(manifestText({ photos: 1, target: 'Sidehill Gouger', targetShots: [] }), /Photo of the Sidehill Gouger: no/);
});
