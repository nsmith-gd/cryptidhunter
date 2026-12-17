import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

// #486 Level 2 shows Level 1's camera: in your hand (the viewmodel) and on the ground after the Gouger's hit.
if (typeof document === 'undefined') {
  globalThis.document = { body: { append() {} }, createElement: () => { const c = { width: 0, height: 0, style: {} };
    c.getContext = () => ({ fillStyle: '', fillRect() {}, clearRect() {}, getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, drawImage() {} });
    return c; } };
}
const { buildCameraModel, paintCameraBody } = await import('../src/l01/handGear.js');
const { GougerHit } = await import('../src/hunt/gougerHit.js');

const parts = (g) => { const n = []; g.traverse((o) => { if (o.isMesh) n.push([o.name, o.geometry.attributes.position.count]); }); return n.sort().join('|'); };

test('buildCameraModel is Level 1\'s painted camera body', () => {
  const g = buildCameraModel();
  assert.ok(g.userData.handGearPainted);
  // Level 1 paints PhotoCamera's own greybox body: the same parts and geometry.
  const l1 = new THREE.Group();
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.07, 10)); lens.rotation.x = Math.PI / 2;
  l1.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.07)), lens, new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02)));
  paintCameraBody(l1);
  assert.equal(parts(g), parts(l1));
  for (const n of ['camera:strap', 'camera:lens', 'camera:viewfinder']) assert.ok(g.getObjectByName(n), n);
});

test('the camera the Gouger knocks out of your hand is the same model', () => {
  const scene = new THREE.Scene();
  const hands = { right: 'camera', set(side, v) { this[side] = v; } };
  const hit = new GougerHit({ player: { position: new THREE.Vector3() }, hands, health: { hp: 100 }, scene, notify() {}, floorAt: () => 0 });
  assert.ok(hit.dropCamera(new THREE.Vector3(0, 0, 0)));
  const m = scene.getObjectByName('dropped-camera');
  assert.ok(m && m.userData.handGearPainted);
  assert.equal(parts(m), parts(buildCameraModel()));
});

test('Oro\'s viewmodel holds that model, not the old rough hand', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../src/gear/viewmodel.js', import.meta.url), 'utf8');
  assert.match(src, /buildCameraModel\(\)/);
  assert.doesNotMatch(src, /buildCameraHand/);
});
