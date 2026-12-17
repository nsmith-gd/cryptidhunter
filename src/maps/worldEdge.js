// #474 World edge backdrop, slice A: a far hill ring past the invisible player boundary, so the map no longer ends in an
// empty fog wall. 3-4 rings of low-poly, vertex-coloured hill silhouettes step from dark (nearest the player) to pale
// (the horizon), coloured from the map's dusk fog and haze. Scenery only: no colliders, not walkable, never in a
// ground-height query (the group and every mesh carry userData.walkable = false and userData.collide = false).
// The rings follow a rounded square (superellipse) when `square` is set, so a square map's corners stay inside the
// first ring; each ring is cut into arc segments (one mesh each) so every bearing is covered and off-screen arcs cull.
import * as THREE from 'three';

export const WORLD_EDGE = {
  rings: 4,          // concentric rings
  gap: 40,           // m between rings (four rings stay inside the camera's 200 m reach from the boundary)
  segments: 16,      // arc meshes per ring
  step: 22,          // m between silhouette vertices along a ring
  rise: [[4, 15], [10, 26], [16, 36], [22, 46]],   // [min, max] hill height per ring, near -> far (m above baseY): each
                     // ring stands a little higher in view than the one in front, so the crests layer
  sink: 14,          // m the skirt runs below baseY, so no gap shows at the foot
  squareP: 8,        // superellipse exponent for `square` rings (higher = squarer)
};

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Distance from the middle to the ring at bearing `a` (a circle, or a rounded square of half-size r). */
export function ringRadius(r, a, square = false, p = WORLD_EDGE.squareP) {
  if (!square) return r;
  return r / Math.pow(Math.abs(Math.cos(a)) ** p + Math.abs(Math.sin(a)) ** p, 1 / p);
}

/** The ring colours, near (dark) -> far (pale): the dusk fog sunk toward the night floor, then lifted toward the haze. */
export function ringColors(n, fogColor, hazeColor) {
  const fog = new THREE.Color(fogColor), haze = new THREE.Color(hazeColor), floor = new THREE.Color(0x141a40);
  const near = fog.clone().lerp(floor, 0.55), far = fog.clone().lerp(haze, 0.4);
  return Array.from({ length: n }, (_, i) => near.clone().lerp(far, n > 1 ? i / (n - 1) : 0));
}

/**
 * Build the far hill ring. Returns a THREE.Group (add it to the scene once).
 * @param {object} o
 * @param {number} o.radius   inner ring's distance (half-size for `square`), just past the player boundary
 * @param {number} [o.fogColor]  the map's dusk fog colour
 * @param {number} [o.hazeColor] the map's dusk haze / sky-horizon colour
 * @param {number} [o.baseY]  the ground's height out at the edge
 * @param {boolean} [o.square] follow a rounded square (for square maps) instead of a circle
 * @param {number} [o.center] {x, z} of the ring's middle
 */
export function buildWorldEdge({ radius, fogColor = 0x5a4070, hazeColor = 0xd08a50, baseY = 0, square = false, center = { x: 0, z: 0 },
  rings = WORLD_EDGE.rings, gap = WORLD_EDGE.gap, segments = WORLD_EDGE.segments, seed = 474 } = {}) {
  const group = new THREE.Group();
  group.name = 'worldEdge';
  group.userData.walkable = false; group.userData.collide = false;
  const cols = ringColors(rings, fogColor, hazeColor), rnd = mulberry32(seed);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide });
  mat.name = 'world-edge-hills';
  for (let ri = 0; ri < rings; ri++) {
    const R = radius + ri * gap, [lo, hi] = WORLD_EDGE.rise[Math.min(ri, WORLD_EDGE.rise.length - 1)];
    // the ring's silhouette: one height per vertex all the way round (two octaves of rolling hills plus facet jitter)
    const n = Math.max(segments * 3, Math.round(2 * Math.PI * R / WORLD_EDGE.step)), per = Math.ceil(n / segments);
    const ph1 = rnd() * 6.283, ph2 = rnd() * 6.283, ph3 = rnd() * 6.283, k1 = 7 + Math.floor(rnd() * 5), k2 = 19 + Math.floor(rnd() * 7), k3 = 41 + Math.floor(rnd() * 9);
    const tops = Array.from({ length: n + 1 }, (_, i) => {
      const a = (i % n) / n * Math.PI * 2;
      const u = 0.5 + 0.28 * Math.sin(a * k1 + ph1) + 0.16 * Math.sin(a * k2 + ph2) + 0.08 * Math.sin(a * k3 + ph3) + (i % n ? (rnd() - 0.5) * 0.16 : 0);
      return lo + (hi - lo) * Math.min(1, Math.max(0, u));
    });
    tops[n] = tops[0];
    const base = cols[ri], crest = base.clone().lerp(new THREE.Color(hazeColor), 0.12), foot = base.clone().multiplyScalar(0.8);
    for (let s = 0; s < segments; s++) {
      const i0 = s * per, i1 = Math.min(n, i0 + per);
      if (i0 >= i1) continue;
      const pos = [], col = [], idx = [];
      let cx = 0, cz = 0;
      for (let i = i0; i <= i1; i++) {
        const a = (i % n) / n * Math.PI * 2, r = ringRadius(R, a, square);
        const x = center.x + Math.cos(a) * r, z = center.z + Math.sin(a) * r;
        cx += x; cz += z;
        pos.push(x, baseY - WORLD_EDGE.sink, z, x, baseY + tops[i], z);
        col.push(foot.r, foot.g, foot.b, crest.r, crest.g, crest.b);
      }
      const m = i1 - i0 + 1;
      cx /= m; cz /= m;
      for (let j = 0; j < m; j++) { pos[j * 6] -= cx; pos[j * 6 + 3] -= cx; pos[j * 6 + 2] -= cz; pos[j * 6 + 5] -= cz; }   // local to the segment
      for (let j = 0; j < m - 1; j++) { const a = j * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(idx);
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `worldEdge:ring${ri}:${s}`;
      mesh.position.set(cx, 0, cz);
      mesh.userData.walkable = false; mesh.userData.collide = false; mesh.userData.ring = ri;
      mesh.castShadow = false; mesh.receiveShadow = false;
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      group.add(mesh);
    }
  }
  return group;
}
