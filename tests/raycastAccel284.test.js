// #284 The faster ray tests give three's own answers: every hit (object, instance, distance, face) the same, for big
// merged meshes (one or two sided; a mesh with a material per group keeps three's own test), instanced sets, and things that move after the trees and
// grids are built (they fall back to three's own test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const plainMesh = THREE.Mesh.prototype.raycast, plainInst = THREE.InstancedMesh.prototype.raycast;
const { accelerateRaycasts } = await import('../src/render/raycastAccel.js');

function scene(seed = 1) {
  let s = seed; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const sc = new THREE.Scene();
  // A long merged "trim" mesh: many small boxes in one geometry, two material groups (one front-sided, one double).
  const parts = [];
  for (let i = 0; i < 300; i++) { const b = new THREE.BoxGeometry(0.5 + r(), 0.3 + r(), 0.5 + r()); b.translate((r() - 0.5) * 200, r() * 3, (r() - 0.5) * 30); parts.push(b.toNonIndexed()); }
  const merged = new THREE.BufferGeometry(), pos = [];
  for (const p of parts) pos.push(...p.attributes.position.array);
  merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const n = pos.length / 3; merged.addGroup(0, Math.floor(n / 6) * 3, 0); merged.addGroup(Math.floor(n / 6) * 3, n - Math.floor(n / 6) * 3, 1);
  merged.computeVertexNormals();
  sc.add(new THREE.Mesh(merged, [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })]));   // groups: three's own test
  const one = new THREE.Mesh(merged.clone(), new THREE.MeshBasicMaterial()); one.geometry.clearGroups(); one.position.set(0.3, 0, 12); sc.add(one);   // one material: the tree
  // An indexed wall mesh, rotated and scaled.
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(200, 3, 64, 4), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  wall.position.set(0, 1.5, -10); wall.rotation.y = 0.02; wall.scale.set(1, 1.1, 1); sc.add(wall);
  // Instanced sets along the level.
  for (const [geo, count] of [[new THREE.BoxGeometry(0.2, 0.2, 0.2), 900], [new THREE.CylinderGeometry(0.05, 0.05, 2, 6), 200], [new THREE.PlaneGeometry(0.3, 0.3), 500]]) {
    const im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), count), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < count; i++) im.setMatrixAt(i, m.compose(new THREE.Vector3((r() - 0.5) * 200, r() * 3, (r() - 0.5) * 30), q.setFromEuler(e.set(r() * 3, r() * 3, r() * 3)), new THREE.Vector3(1, 1, 1).multiplyScalar(0.5 + r())));
    im.position.set(1, 0, 0.5); sc.add(im);
  }
  sc.updateMatrixWorld(true);
  return { sc, r };
}

const hitKey = (hits) => hits.map((h) => `${h.object.id}:${h.instanceId ?? -1}:${h.faceIndex}:${h.distance.toFixed(5)}`).join('|');
function cast(sc, rays, plain) {
  const saved = [THREE.Mesh.prototype.raycast, THREE.InstancedMesh.prototype.raycast];
  if (plain) { THREE.Mesh.prototype.raycast = plainMesh; THREE.InstancedMesh.prototype.raycast = plainInst; }
  try {
    const rc = new THREE.Raycaster();
    return rays.map(([o, d, far]) => { rc.set(o, d); rc.far = far; return hitKey(rc.intersectObjects(sc.children, true)); });
  } finally { [THREE.Mesh.prototype.raycast, THREE.InstancedMesh.prototype.raycast] = saved; }
}
const randomRays = (r, n) => Array.from({ length: n }, (_, i) => {
  const o = new THREE.Vector3((r() - 0.5) * 210, r() * 3.2, (r() - 0.5) * 32);
  const d = i % 3 === 0 ? new THREE.Vector3(1, 0, 0) : i % 3 === 1 ? new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.2, r() - 0.5) : new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5);
  return [o, d.normalize(), i % 4 === 0 ? Infinity : 5 + r() * 80];
});

test('the same hits as three, ray for ray (trees on merged meshes, grids on instanced sets)', async () => {
  const { sc, r } = scene(7);
  const rays = randomRays(r, 600);
  const want = cast(sc, rays, true);
  const rep = await accelerateRaycasts(sc, { minTriangles: 64 });
  assert.ok(rep.geometries >= 3 && rep.instancedSets === 3, JSON.stringify(rep));
  const got = cast(sc, rays, false);
  let hits = 0; want.forEach((w, i) => { if (w) hits++; assert.equal(got[i], w, `ray ${i}`); });
  assert.ok(hits > 150, `plenty of rays hit something (${hits})`);
});

test('moved after the trees and grids were built: still three\'s answer', async () => {
  const { sc, r } = scene(11);
  await accelerateRaycasts(sc, { minTriangles: 64 });
  const im = sc.children.find((o) => o.isInstancedMesh), m = new THREE.Matrix4();
  for (let i = 0; i < 50; i++) { im.getMatrixAt(i, m); m.setPosition(0, 1, 0); im.setMatrixAt(i, m); }
  im.instanceMatrix.needsUpdate = true;                     // instances moved
  const wall = sc.children.find((o) => o.geometry?.type === 'PlaneGeometry' && !o.isInstancedMesh);
  wall.geometry.attributes.position.setY(0, 9); wall.geometry.attributes.position.needsUpdate = true;   // vertices moved
  sc.children[0].position.x += 3; sc.updateMatrixWorld(true);                                             // a mesh moved
  const rays = randomRays(r, 300);
  assert.deepEqual(cast(sc, rays, false), cast(sc, rays, true));
});
