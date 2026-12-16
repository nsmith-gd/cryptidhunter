import * as THREE from 'three';

// #433 Split a big static mesh (Oro-Medonte's 720 m terrain, the merged cliff bands) into square tiles that three.js can
// frustum-cull. The whole terrain and every cliff on the map were drawn every frame, about 500 k triangles, even behind
// you. Each tile is a render-only twin: it shares the source's vertex buffers (uploaded once) and material, and holds
// only the triangles whose centre falls in its square, with its own bounds. The source keeps answering raycasts and
// anything that reads it; it just isn't drawn. Nothing changes on screen: the same triangles, the same material.
export const TILE = { terrain: 130, cliffs: 130 };

/** Tile `mesh` into `size` m squares (by triangle centre, world xz). Returns the tile meshes (added beside the source). */
export function tileMesh(mesh, size) {
  const geo = mesh.geometry, pos = geo.attributes.position;
  const idx = geo.index ? geo.index.array : null, triCount = (idx ? idx.length : pos.count) / 3;
  mesh.updateMatrixWorld(true);
  const m = mesh.matrixWorld, v = new THREE.Vector3();
  const buckets = new Map();
  for (let t = 0; t < triCount; t++) {
    let cx = 0, cz = 0;
    for (let k = 0; k < 3; k++) { const i = idx ? idx[t * 3 + k] : t * 3 + k; v.fromBufferAttribute(pos, i).applyMatrix4(m); cx += v.x; cz += v.z; }
    const key = `${Math.floor(cx / 3 / size)},${Math.floor(cz / 3 / size)}`;
    let b = buckets.get(key); if (!b) buckets.set(key, b = []);
    for (let k = 0; k < 3; k++) b.push(idx ? idx[t * 3 + k] : t * 3 + k);
  }
  if (buckets.size <= 1) return [];
  const tiles = [];
  const IndexArray = pos.count > 65535 ? Uint32Array : Uint16Array;
  for (const [key, list] of buckets) {
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(geo.attributes)) g.setAttribute(name, attr);   // shared, not copied
    g.setIndex(new THREE.BufferAttribute(new IndexArray(list), 1));
    const box = new THREE.Box3();
    for (const i of list) box.expandByPoint(v.fromBufferAttribute(pos, i));
    g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const tile = new THREE.Mesh(g, mesh.material);
    tile.name = `${mesh.name}~tile${key}`;
    tile.castShadow = mesh.castShadow; tile.receiveShadow = mesh.receiveShadow; tile.renderOrder = mesh.renderOrder;
    tile.onBeforeRender = mesh.onBeforeRender; tile.layers.mask = mesh.layers.mask;
    tile.position.copy(mesh.position); tile.quaternion.copy(mesh.quaternion); tile.scale.copy(mesh.scale);
    tile.raycast = () => {};   // the source answers raycasts
    tile.userData.tileOf = mesh;
    mesh.parent.add(tile);
    tiles.push(tile);
  }
  mesh.visible = false;
  mesh.userData.tiles = tiles; mesh.userData.drawnByTwins = true;   // #434 hidden but still solid for sight lines
  return tiles;
}

/** #433 Oro-Medonte: tile the terrain and each of the cliffs' merged meshes. Returns { terrain, cliffs } tile counts. */
export function tileOroStatics(scene) {
  const out = { terrain: 0, cliffs: 0 };
  const ground = scene.getObjectByName('oro-terrain');
  if (ground?.isMesh) out.terrain = tileMesh(ground, TILE.terrain).length;
  const cliffs = scene.getObjectByName('oro-cliffs');
  for (const c of [...(cliffs?.children ?? [])]) if (c.isMesh && !c.userData.tileOf) out.cliffs += tileMesh(c, TILE.cliffs).length;
  return out;
}
