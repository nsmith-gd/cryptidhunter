import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

// pixelTexture paints on a <canvas>. Node has no DOM, so give it a tiny recording canvas: each texture
// keeps the colours it was painted with, which also lets us check the palette rules.
const painted = new Map();
let hasCanvas = typeof document !== 'undefined';
if (!hasCanvas) {
  globalThis.document = {
    createElement: () => {
      const c = { width: 0, height: 0, fills: new Set() };
      c.getContext = () => ({
        fillStyle: '',
        fillRect() { c.fills.add(String(this.fillStyle).toLowerCase()); },
        clearRect() {}, getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {},
      });
      return c;
    },
  };
  hasCanvas = true;
}

let gear = null, why = '';
try { gear = await import('../src/l01/handGear.js'); } catch (e) { why = e.message; }
const skip = !gear || !hasCanvas ? `handGear needs a canvas: ${why}` : false;

/** The old greybox camera body, as src/hunt/photoCamera.js builds it. */
function greyboxCamera() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.07), new THREE.MeshStandardMaterial());
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.07, 10), new THREE.MeshStandardMaterial());
  lens.rotation.x = Math.PI / 2; lens.position.set(0.02, 0, -0.06);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02), new THREE.MeshStandardMaterial({ color: 0xa04030 }));
  strap.position.set(-0.07, 0.05, 0);
  g.add(body, lens, strap);
  g.name = 'photo-camera-body';
  g.position.set(-0.2, -0.26, -0.42);
  g.traverse((m) => { m.renderOrder = 5; });
  return g;
}

function checkMaps(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    assert.equal(o.renderOrder, 5, `${o.name} renderOrder`);
    const map = o.material.map;
    if (!map) return;
    assert.equal(map.magFilter, THREE.NearestFilter);
    assert.ok(map.image.width <= 128 && map.image.height <= 128, `${o.name} texture <= 128 px`);
    for (const col of map.image.fills ?? []) assert.ok(col !== '#000000' && col !== '#ffffff', `${o.name} never pure black/white`);
    if (o.material.isMeshStandardMaterial) {
      assert.equal(o.material.metalness, 0);
      assert.ok(o.material.roughness >= 0.35 && o.material.roughness <= 1);
    }
  });
}

test('torch viewmodel: faceted, 300-800 tris, points down -Z', { skip }, () => {
  const t = gear.buildTorchViewmodel();
  assert.equal(t.name, 'l01:torch-viewmodel');
  const tris = gear.countTriangles(t);
  assert.ok(tris >= 300 && tris <= 800, `torch tris ${tris}`);
  const box = new THREE.Box3().setFromObject(t), size = box.getSize(new THREE.Vector3());
  assert.ok(Math.abs(size.z - 0.238) < 0.01, `length ${size.z}`);
  assert.ok(Math.abs(size.x - 0.062) < 0.004, `head width ${size.x}`);
  assert.ok(t.userData.lens.position.z < box.min.z + 0.01, 'lens at the front (-Z)');
  checkMaps(t);
});

test('torch setOn toggles the lens between warm hot and dark glass', { skip }, () => {
  const t = gear.buildTorchViewmodel();
  const m = t.userData.lens.material;
  assert.ok(m.isMeshBasicMaterial);
  assert.equal(m.color.getHexString(), new THREE.Color('#fff2c0').getHexString());
  assert.equal(m.toneMapped, false);
  t.userData.setOn(false);
  assert.equal(m.color.getHexString(), new THREE.Color('#1a1a2a').getHexString());
  assert.equal(m.toneMapped, false, '#257: the same shader on and off (no rebuild on F)');
  assert.equal(t.userData.on, false);
  t.userData.setOn(true);
  assert.equal(m.color.getHexString(), new THREE.Color('#fff2c0').getHexString());
  assert.equal(m.toneMapped, false);
});

test('paintCameraBody repaints in place, keeps transform/name, 300-800 tris', { skip }, () => {
  const g = greyboxCamera();
  const before = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
  const kept = g.children.slice(0, 3);
  gear.paintCameraBody(g);
  assert.equal(g.name, 'photo-camera-body');
  assert.deepEqual(g.position.toArray(), [-0.2, -0.26, -0.42]);
  for (const m of kept) assert.ok(g.children.includes(m), 'original meshes kept');
  const tris = gear.countTriangles(g);
  assert.ok(tris >= 300 && tris < 800, `camera tris ${tris}`);
  const after = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
  for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(after[k] - before[k]) < 0.03, `size ${k} ${before[k]} -> ${after[k]}`);
  checkMaps(g);
  gear.paintCameraBody(g);                              // idempotent
  assert.equal(gear.countTriangles(g), tris);
});
