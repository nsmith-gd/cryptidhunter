import * as THREE from 'three';

// Static batching (#238): replace many meshes that share one material and one geometry shape with a
// single InstancedMesh, so a line of 128 footprints is one draw call instead of 128. Only for props that
// never move or change after the level is built (floor decals, painted marks).
//   batchStatic(group, (mesh) => mesh.name.startsWith('print:'))  -> number of meshes folded away
// The meshes are removed from their parents, so any holder groups (and their names, userData and
// transforms) stay where they were for code that reads them; only the drawing moves to the batch.
// Meshes group by material and geometry (type + parameters); a bucket of one is left as it was.

const geomKey = (g) => `${g.type}:${JSON.stringify(g.parameters ?? g.uuid)}`;

export function batchStatic(group, pick = () => true) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map();
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !pick(o)) return;
    const k = `${o.material.uuid}|${geomKey(o.geometry)}`;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(o);
  });
  let folded = 0;
  const m = new THREE.Matrix4();
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const first = list[0];
    const inst = new THREE.InstancedMesh(first.geometry, first.material, list.length);
    inst.name = `batch:${first.name || first.geometry.type}`;
    inst.castShadow = list.some((x) => x.castShadow); inst.receiveShadow = list.some((x) => x.receiveShadow);
    inst.renderOrder = first.renderOrder;
    list.forEach((x, i) => { inst.setMatrixAt(i, m.multiplyMatrices(inv, x.matrixWorld)); });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();   // one sphere over every instance, so frustum culling still works
    inst.userData.batched = list.length;
    for (const x of list) { x.parent.remove(x); if (x !== first) x.geometry.dispose(); }
    group.add(inst);
    folded += list.length - 1;
  }
  return folded;
}
