import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { tileMesh } from '../src/render/tileMesh.js';
import { InstanceCull } from '../src/render/instanceCull.js';
import { warmShaders } from '../src/render/warmShaders.js';

test('#433 tiles hold every triangle of the source exactly once, share its buffers and material, and the source stops drawing', () => {
  const scene = new THREE.Scene();
  const geo = new THREE.PlaneGeometry(400, 400, 40, 40).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshLambertMaterial();
  const ground = new THREE.Mesh(geo, mat); ground.name = 'oro-terrain'; ground.receiveShadow = true;
  scene.add(ground);
  const tiles = tileMesh(ground, 100);
  assert.equal(tiles.length, 16);
  assert.equal(ground.visible, false);
  const seen = new Map();
  for (const t of tiles) {
    assert.equal(t.material, mat); assert.equal(t.receiveShadow, true);
    assert.equal(t.geometry.attributes.position, geo.attributes.position);   // shared, not copied
    const ix = t.geometry.index.array;
    for (let i = 0; i < ix.length; i += 3) { const k = [ix[i], ix[i + 1], ix[i + 2]].join(); seen.set(k, (seen.get(k) ?? 0) + 1); }
    const r = t.geometry.boundingSphere.radius;
    assert.ok(r < 80, `tile bound is its square, not the map (${r.toFixed(0)} m)`);
  }
  assert.equal(seen.size, geo.index.count / 3);
  assert.ok([...seen.values()].every((n) => n === 1));
  // only the tiles in front of a camera are drawn
  const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 200); cam.position.set(0, 2, 150); cam.lookAt(0, 2, 300); cam.updateMatrixWorld();
  const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  scene.updateMatrixWorld(true);
  const inView = tiles.filter((t) => f.intersectsObject(t)).length;
  assert.ok(inView <= 6, `${inView} tiles in view`);
});

test('#433 a kit cull rebuild visits only nearby map cells, keeps the source order, and bounds the twin by its reach', () => {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera();
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 2000); im.name = 'kit-oak';
  const m = new THREE.Matrix4();
  for (let i = 0; i < im.count; i++) im.setMatrixAt(i, m.makeTranslation(((i * 37) % 500) - 250, 0, ((i * 91) % 500) - 250));
  scene.add(im); scene.updateMatrixWorld(true);
  const cull = new InstanceCull(cam, scene); cull.add(im, 60);
  cam.position.set(0, 2, 0); cam.lookAt(0, 2, 10); cam.updateMatrixWorld();
  cull.update(true);
  const twin = cull.items[0].twin, src = [], out = [];
  const v = new THREE.Vector3(), d = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < im.count; i++) {
    im.getMatrixAt(i, m); v.setFromMatrixPosition(m);
    const r = Math.hypot(v.x, v.z);
    if (r <= 60 && (r <= 40 || (v.x * d.x + v.z * d.z) >= 0.26 * r)) src.push(v.toArray().join());
  }
  for (let i = 0; i < twin.count; i++) { twin.getMatrixAt(i, m); out.push(v.setFromMatrixPosition(m).toArray().join()); }
  assert.deepEqual(out, src);
  assert.ok(twin.boundingSphere.radius >= 60 && twin.boundingSphere.radius < 70);
  assert.ok(twin.count < 300);
});

test('#433 the shader warm-up draws everything once and puts every object back as it was', () => {
  const scene = new THREE.Scene();
  const a = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()); a.visible = false;
  const b = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 4); b.count = 0;
  scene.add(a, b);
  const renderer = { info: { programs: [] }, shadowMap: { autoUpdate: true, needsUpdate: false } };
  let during = null;
  const r = warmShaders(scene, renderer, () => { during = [a.visible, a.frustumCulled, b.count]; });
  assert.deepEqual(during, [true, false, 1]);
  assert.deepEqual([a.visible, a.frustumCulled, b.count], [false, true, 0]);
  assert.equal(renderer.shadowMap.needsUpdate, true);
  assert.equal(r.programs, 0);
});
