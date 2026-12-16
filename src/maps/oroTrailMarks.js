// #424 Trail marks: painted blazes on trunks beside the hiking trail every 25-40 m, and a marker post at each fork.
// Placement is pure (tested); building makes two instanced meshes (paint, posts) and two thin arrow plates per fork.
//
//   blaze   a painted rectangle 18 x 34 cm on the trail-facing side of a trunk 3.5-7 m off the centre line, at eye
//           height (1.7 m; big enough to read at 540 rows from 20 m). The main trail is yellow, the shore branch blue; both read on dark bark and on birch.
//   post    a squared cedar post 1.45 m tall at a fork, standing in the V between the two ways on, a band of each trail's
//           colour round its top and an arrow plate pointing along each way.
import * as THREE from 'three';
import { pointAtArc, polylineLength } from '../clues/leadSigns.js';

export const BLAZE = { every: [25, 40], off: [3.5, 7], h: 1.7, w: 0.18, tall: 0.34, colors: ['#d6a830', '#3a64b0'] };
// trunk radius at 1.5 m per species (the tree kit's base radius); birch:2 (three stems) and snags and cedars carry none
const TRUNK_R = { maple: 0.32, oak: 0.38, beech: 0.3, aspen: 0.17, birch: 0.17, whitePine: 0.36, hemlock: 0.33 };

/** Where the blazes go: for each trail, walk it and every 25-40 m paint the nearest suitable trunk ahead (within 8 m
 *  along). trees: [{ x, z, sp, key, s }] (s the tree's horizontal scale). Returns [{ x, y?, z, nx, nz, trail, tree }]
 *  with (x, z) on the bark and (nx, nz) the outward normal toward the trail. */
export function layBlazes(trails, trees, { rand = Math.random } = {}) {
  const out = [];
  const used = new Set();
  trails.forEach((t, ti) => {
    if (t.length < 2) return;
    const len = polylineLength(t);
    for (let s = 6 + rand() * 6; s < len - 4; ) {
      let best = null;
      for (let ds = 0; ds <= 8 && !best; ds += 1) {
        const p = pointAtArc(t, Math.min(len, s + ds));
        for (const tr of trees) {
          const R = TRUNK_R[tr.sp];
          if (!R || tr.key === 'birch:2' || used.has(tr)) continue;
          const d = Math.hypot(tr.x - p.x, tr.z - p.z);
          if (d < BLAZE.off[0] || d > BLAZE.off[1]) continue;
          if (!best || d < best.d) best = { tr, p, d, R: R * tr.s };
        }
      }
      if (best) {
        const { tr, p, R } = best, nx = (p.x - tr.x) / best.d, nz = (p.z - tr.z) / best.d;
        used.add(tr);
        out.push({ x: tr.x + nx * R, z: tr.z + nz * R, nx, nz, trail: ti, tree: tr });
      }
      s += BLAZE.every[0] + rand() * (BLAZE.every[1] - BLAZE.every[0]);
    }
  });
  return out;
}

/** The forks: where a trail starts on another one. Returns [{ x, z, ways: [{dx, dz, trail}], post: {x, z} }] with the
 *  post `clear` m out from the fork, in the V between the two ways on (the main trail onward and the branch); with
 *  edge(x, z) (metres outside the tread) it steps further out until it stands 0.6 m clear of the tread. */
export function layForkPosts(trails, { clear = 2.4, edge = null } = {}) {
  const out = [];
  trails.forEach((t, ti) => {
    if (ti === 0) return;
    const f = t[0];
    trails.forEach((m, mi) => {
      if (mi === ti) return;
      let k = -1, kd = 3;
      m.forEach((p, i) => { const d = Math.hypot(p.x - f.x, p.z - f.z); if (d < kd) { kd = d; k = i; } });
      if (k < 1 || k >= m.length - 1) return;
      const dir = (a, b) => { const l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { dx: (b.x - a.x) / l, dz: (b.z - a.z) / l }; };
      const on = dir(m[k], m[Math.min(m.length - 1, k + 4)]), br = dir(f, t[Math.min(t.length - 1, 4)]);
      let bx = on.dx + br.dx, bz = on.dz + br.dz; const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
      let r = clear; while (edge && r < 9 && edge(m[k].x + bx * r, m[k].z + bz * r) < 0.6) r += 0.25;
      out.push({ x: m[k].x, z: m[k].z, ways: [{ ...on, trail: mi }, { ...br, trail: ti }], post: { x: m[k].x + bx * r, z: m[k].z + bz * r } });
    });
  });
  return out;
}

/** Build both: returns { group, blazes, forks, colliders: [Box3] }. heightAt(x, z) gives the ground. */
export function buildTrailMarks(scene, { trails, trees, heightAt, rand, edge, blazeTrails = null }) {
  const group = new THREE.Group(); group.name = 'trailMarks';
  // blazeTrails: which trails this paints (the others' blazes are laid elsewhere); the result keeps each trail's index
  const blazes = layBlazes(trails.map((t, i) => (!blazeTrails || blazeTrails.includes(i) ? t : [])), trees, { rand });
  const forks = layForkPosts(trails, { edge });
  const paint = new THREE.MeshLambertMaterial({ color: 0xffffff });   // per-instance colour
  const wood = new THREE.MeshLambertMaterial({ color: '#6a4c34' });
  // blazes and the posts' paint bands and arrows share one instanced box
  const nPaint = blazes.length + forks.length * 4;
  const box = new THREE.BoxGeometry(1, 1, 1);
  const paintMesh = new THREE.InstancedMesh(box, paint, Math.max(1, nPaint));
  const postMesh = new THREE.InstancedMesh(box, wood, Math.max(1, forks.length));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  let pi = 0;
  const put = (x, y, z, yaw, sx, sy, sz, c) => {
    q.setFromAxisAngle(up, yaw); m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
    paintMesh.setMatrixAt(pi, m4); paintMesh.setColorAt(pi, col.set(c)); pi++;
  };
  for (const b of blazes) {
    b.y = heightAt(b.tree.x, b.tree.z) + BLAZE.h;
    // the box's thin axis (z) along the normal; sunk half its depth into the bark
    put(b.x + b.nx * 0.005, b.y, b.z + b.nz * 0.005, Math.atan2(b.nx, b.nz), BLAZE.w, BLAZE.tall, 0.03, BLAZE.colors[b.trail % 2]);
  }
  const colliders = [];
  forks.forEach((f, i) => {
    const { x, z } = f.post, y = heightAt(x, z), H = 1.45, w = 0.18;
    m4.compose(new THREE.Vector3(x, y + H / 2 - 0.2, z), q.identity(), new THREE.Vector3(w, H + 0.4, w));
    postMesh.setMatrixAt(i, m4);
    f.ways.forEach((wy, k) => {
      const c = BLAZE.colors[wy.trail % 2], yaw = Math.atan2(wy.dx, wy.dz);
      put(x, y + H - 0.1 - k * 0.16, z, 0, w + 0.01, 0.14, w + 0.01, c);                       // a band round the top
      // an arrow plate along the way, off the post's face: 0.6 long, its point the plate's far end
      put(x + wy.dx * 0.36, y + H - 0.5 - k * 0.24, z + wy.dz * 0.36, yaw, 0.04, 0.13, 0.6, c);
    });
    colliders.push(new THREE.Box3(new THREE.Vector3(x - w, y - 1, z - w), new THREE.Vector3(x + w, y + H, z + w)));
  });
  paintMesh.count = pi;
  if (paintMesh.instanceColor) paintMesh.instanceColor.needsUpdate = true;
  postMesh.count = forks.length;
  group.add(paintMesh, postMesh);
  scene.add(group);
  return { group, blazes, forks, colliders };
}
