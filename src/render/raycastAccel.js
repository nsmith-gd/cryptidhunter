import * as THREE from 'three';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';

// #284 Faster ray tests against the level, with the same answers. A ray against a mesh with no index tests every one
// of its triangles: the long merged meshes of the tunnel (trim, cables, kerbs: thousands of triangles each, reaching
// the length of the level) made each line-of-sight ray from the photo camera about 5 ms, and the live line in the
// viewfinder casts up to seven every 0.12 s while you frame the creature (a hitch every few frames, the reveal
// included). Each big static geometry gets a bounding-volume tree (three-mesh-bvh), built in slices behind the
// loading cards; a ray then tests only the triangles near it. The hits are the same as three's own (the same
// triangles, sides and groups); a geometry whose vertices have moved since its tree was built (the tarp in the draught)
// falls back to three's own test, as does anything without a tree.
// Instanced sets (the drips, brick piles, glints, pipes: hundreds to thousands of instances along the whole level) get
// a flat grid of their instances' bounding spheres: a ray visits only the instances whose spheres it could touch and
// tests those exactly as three does (three's own per-instance test turns the others away on that same sphere). A set
// whose instances, count or placement have changed since its grid was made falls back to three's own loop.
//   await accelerateRaycasts(scene, { minTriangles, sliceMs });  -> { geometries, triangles, ms }

const plainRaycast = THREE.Mesh.prototype.raycast;
const plainInstancedRaycast = THREE.InstancedMesh.prototype.raycast;
let installed = false;
const _mesh = new THREE.Mesh(), _local = new THREE.Matrix4(), _world = new THREE.Matrix4(), _sphere = new THREE.Sphere(), _hits = [];

/** Mesh.raycast: the tree when there is a current one, else three's own. */
function raycast(raycaster, intersects) {
  const g = this.geometry, tree = g?.boundsTree;
  // (One material for the whole mesh only: with a material per group the tree's side tests don't follow each group's.)
  if (tree && tree.positionVersion === g.attributes.position.version && !Array.isArray(this.material) && !this.morphTargetInfluences?.length && !this.isSkinnedMesh) {
    return acceleratedRaycast.call(this, raycaster, intersects);
  }
  return plainRaycast.call(this, raycaster, intersects);
}

/** InstancedMesh.raycast: three's own, over only the instances the grid says the ray can reach. */
function instancedRaycast(raycaster, intersects) {
  const grid = this.instanceGrid;
  if (!grid || grid.version !== this.instanceMatrix.version || grid.count !== this.count || !grid.matrixWorld.equals(this.matrixWorld)) {
    return plainInstancedRaycast.call(this, raycaster, intersects);
  }
  _mesh.geometry = this.geometry; _mesh.material = this.material;
  if (_mesh.material === undefined) return;
  if (this.boundingSphere === null) this.computeBoundingSphere();
  _sphere.copy(this.boundingSphere).applyMatrix4(this.matrixWorld);
  if (raycaster.ray.intersectsSphere(_sphere) === false) return;
  for (const id of gridCandidates(grid, raycaster)) {
    this.getMatrixAt(id, _local);
    _world.multiplyMatrices(this.matrixWorld, _local);
    _mesh.matrixWorld = _world;
    _mesh.raycast(raycaster, _hits);
    for (const h of _hits) { h.instanceId = id; h.object = this; intersects.push(h); }
    _hits.length = 0;
  }
}

export function installAcceleratedRaycast() {
  if (installed) return;
  THREE.Mesh.prototype.raycast = raycast;   // InstancedMesh tests each instance through Mesh.raycast too
  THREE.InstancedMesh.prototype.raycast = instancedRaycast;
  installed = true;
}

/** The instances' world bounding spheres, bucketed on a flat (x, z) grid: each into every cell its sphere's box covers. */
function buildInstanceGrid(im, cell = 4) {
  const g = im.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
  const n = im.count, cx = new Float32Array(n), cz = new Float32Array(n), cr = new Float32Array(n), c = new THREE.Vector3(), m = new THREE.Matrix4();
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) {
    im.getMatrixAt(i, m); m.premultiply(im.matrixWorld);
    c.copy(g.boundingSphere.center).applyMatrix4(m);
    const r = g.boundingSphere.radius * m.getMaxScaleOnAxis() + 0.05;   // padded: rounding at a cell edge never drops one
    cx[i] = c.x; cz[i] = c.z; cr[i] = r;
    x0 = Math.min(x0, c.x - r); z0 = Math.min(z0, c.z - r); x1 = Math.max(x1, c.x + r); z1 = Math.max(z1, c.z + r);
  }
  const nx = Math.max(1, Math.ceil((x1 - x0) / cell)), nz = Math.max(1, Math.ceil((z1 - z0) / cell));
  const cells = Array.from({ length: nx * nz }, () => []);
  const ix = (x) => Math.min(nx - 1, Math.max(0, Math.floor((x - x0) / cell))), iz = (z) => Math.min(nz - 1, Math.max(0, Math.floor((z - z0) / cell)));
  for (let i = 0; i < n; i++) {
    for (let a = iz(cz[i] - cr[i]); a <= iz(cz[i] + cr[i]); a++) for (let b = ix(cx[i] - cr[i]); b <= ix(cx[i] + cr[i]); b++) cells[a * nx + b].push(i);
  }
  return { version: im.instanceMatrix.version, count: n, matrixWorld: im.matrixWorld.clone(), x0, z0, cell, nx, nz, cells: cells.map((l) => Int32Array.from(l)), seen: new Uint32Array(n), stamp: 0 };
}

/** Every instance in the cells the ray's segment [near, far] crosses on the flat grid, in instance order. */
function gridCandidates(G, raycaster) {
  const o = raycaster.ray.origin, d = raycaster.ray.direction;
  const far = Number.isFinite(raycaster.far) ? raycaster.far : 1e4;
  if (++G.stamp === 0xffffffff) { G.seen.fill(0); G.stamp = 1; }
  const out = [];
  const take = (a, b) => { if (a < 0 || b < 0 || a >= G.nz || b >= G.nx) return; for (const i of G.cells[a * G.nx + b]) if (G.seen[i] !== G.stamp) { G.seen[i] = G.stamp; out.push(i); } };
  // Clip the segment to the grid's box (x, z), then walk the cells it passes (Amanatides & Woo).
  let t0 = Math.max(0, raycaster.near), t1 = far;
  const X1 = G.x0 + G.nx * G.cell, Z1 = G.z0 + G.nz * G.cell;
  for (const [p, v, lo, hi] of [[o.x, d.x, G.x0, X1], [o.z, d.z, G.z0, Z1]]) {
    if (Math.abs(v) < 1e-12) { if (p < lo || p > hi) return out; continue; }
    let a = (lo - p) / v, b = (hi - p) / v; if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  if (t0 > t1) return out;
  const px = o.x + d.x * t0, pz = o.z + d.z * t0;
  let bx = Math.min(G.nx - 1, Math.max(0, Math.floor((px - G.x0) / G.cell))), bz = Math.min(G.nz - 1, Math.max(0, Math.floor((pz - G.z0) / G.cell)));
  const sx = d.x > 0 ? 1 : d.x < 0 ? -1 : 0, sz = d.z > 0 ? 1 : d.z < 0 ? -1 : 0;
  const nextX = sx ? (G.x0 + (bx + (sx > 0 ? 1 : 0)) * G.cell - o.x) / d.x : Infinity, nextZ = sz ? (G.z0 + (bz + (sz > 0 ? 1 : 0)) * G.cell - o.z) / d.z : Infinity;
  const dX = sx ? G.cell / Math.abs(d.x) : Infinity, dZ = sz ? G.cell / Math.abs(d.z) : Infinity;
  let tX = nextX, tZ = nextZ;
  const inside = () => bx >= 0 && bz >= 0 && bx < G.nx && bz < G.nz;
  while (inside()) {
    take(bz, bx);
    if (Math.min(tX, tZ) > t1) break;
    if (Math.abs(tX - tZ) < 1e-6) { take(bz, bx + sx); take(bz + sz, bx); bx += sx; bz += sz; tX += dX; tZ += dZ; }   // through a corner
    else if (tX < tZ) { bx += sx; tX += dX; } else { bz += sz; tZ += dZ; }
  }
  out.sort((a, b) => a - b);
  return out;
}

const triangles = (g) => (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3;
const nextFrame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));

/** Build trees for every mesh geometry in `root` with at least minTriangles, a few ms at a time. */
export async function accelerateRaycasts(root, { minTriangles = 256, sliceMs = 12 } = {}) {
  installAcceleratedRaycast();
  const t0 = performance.now(), todo = new Set();
  const sets = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (o.isInstancedMesh && o.count >= 64) sets.push(o);
    if (!o.isMesh || o.isSkinnedMesh || o.morphTargetInfluences?.length) return;
    const g = o.geometry;
    if (g?.isBufferGeometry && g.attributes.position && !g.boundsTree && triangles(g) >= minTriangles) todo.add(g);
  });
  let n = 0, tris = 0, slice = performance.now();
  for (const g of todo) {
    // indirect: the tree keeps its own triangle order and never reorders the geometry's index (so the geometry, its
    // groups and what is drawn are untouched).
    g.boundsTree = new MeshBVH(g, { indirect: true, maxLeafTris: 8 });
    g.boundsTree.positionVersion = g.attributes.position.version;
    n++; tris += triangles(g);
    if (performance.now() - slice > sliceMs) { await nextFrame(); slice = performance.now(); }
  }
  let inst = 0;
  for (const im of sets) {
    im.instanceGrid = buildInstanceGrid(im); inst += im.count;
    if (performance.now() - slice > sliceMs) { await nextFrame(); slice = performance.now(); }
  }
  return { geometries: n, triangles: Math.round(tris), instancedSets: sets.length, instances: inst, ms: Math.round(performance.now() - t0) };
}
