import * as THREE from 'three';
import { boxUV } from './forestKit.js';

// #391 Oro-Medonte's rocks as the ice left them: rounded, ice-worn granite and gneiss, no straight-edged blocks. Each
// rock is a subdivided icosahedron pushed by smooth low-frequency bumps (no per-vertex jitter, so the facets stay
// broad and the silhouette round), its base flattened where it beds into the soil, a gently domed top, and 1-3 chipped
// faces knocked off its flanks (a flat facet with a hard edge, where frost split a slab away). Moss sits on the tops,
// lichen in patches on the shoulders.
//   roundGraniteGeometry([w, h, d], { seed, detail, chips, bump, base }) -> non-indexed geometry, base at y = 0
//   capFaces(g, test, puff)  faces whose normal passes test(n) (moss tops, lichen shoulders), lifted a hair off the rock
//   outcropShelfGeometry(len, seed)  a whaleback shelf: smooth, low dome up the slope, a plucked steeper face down it

function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; }

export function roundGraniteGeometry([w, h, d], { seed = 1, detail = 2, chips = 2, bump = 0.1, base = 0.2, pluck = null } = {}) {
  const r = rng(seed * 7919 + 13);
  const g = new THREE.IcosahedronGeometry(0.5, detail);
  const pos = g.attributes.position, v = new THREE.Vector3();
  // smooth bumps: a few broad waves over the sphere's directions (the same direction moves the same way: closed facets)
  const waves = [];
  for (let k = 0; k < 4; k++) waves.push({ d: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), f: 2 + r() * 2.5, p: r() * 6.283, a: bump * (0.5 + r() * 0.5) });
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let k = 1;
    for (const wv of waves) k += wv.a * Math.sin(v.dot(wv.d) * wv.f + wv.p);
    v.multiplyScalar(0.5 * k);
    if (v.y > 0.12) v.y = 0.12 + (v.y - 0.12) * 0.82;   // glacier-worn: the top domed low, not pointed
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  const cut = (n, kk) => {
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const over = v.dot(n) - kk;
      if (over > 0) { v.addScaledVector(n, -over); pos.setXYZ(i, v.x, v.y, v.z); }
    }
  };
  // chipped faces on the flanks (shallow: they shave a facet, they don't square the rock off)
  for (let c = 0; c < chips; c++) {
    const a = r() * 6.283;
    cut(new THREE.Vector3(Math.cos(a), (r() - 0.3) * 0.5, Math.sin(a)).normalize(), 0.4 + r() * 0.06);
  }
  if (pluck) cut(new THREE.Vector3(0, pluck[1], 1).normalize(), pluck[0]);   // a whaleback's plucked lee face (+z)
  cut(new THREE.Vector3(0, -1, 0), 0.5 - base);   // the bed: flat underneath where it sits in the soil
  g.scale(w, h / (1 - base), d);
  let minY = Infinity;
  for (let i = 0; i < pos.count; i++) minY = Math.min(minY, pos.getY(i));
  g.translate(0, -minY, 0);
  const out = g.toNonIndexed();
  out.computeVertexNormals();
  boxUV(out, 1);
  return out;
}

/** The faces of g whose facing passes test(normal), copied a hair outward (for moss and lichen caps). */
export function capFaces(g, test, puff = 1.01) {
  const pos = g.attributes.position, uv = g.attributes.uv, p = [], u = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3();
  for (let k = 0; k < pos.count; k += 3) {
    a.fromBufferAttribute(pos, k); b.fromBufferAttribute(pos, k + 1); c.fromBufferAttribute(pos, k + 2);
    n.subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b)).normalize();
    m.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    if (!test(n, m)) continue;
    for (const q of [a, b, c]) p.push(q.x * puff, q.y * puff + 0.01, q.z * puff);
    for (let j = 0; j < 3; j++) u.push(uv.getX(k + j), uv.getY(k + j));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  out.computeVertexNormals();
  return out;
}
/** Moss on the tops: faces facing up past minNy. */
export const mossTop = (g, minNy = 0.62) => capFaces(g, (n) => n.y > minNy, 1.012);
/** Lichen on the shoulders: patches (by position) on the faces between steep and flat. */
export const lichenPatches = (g, seed = 1) => capFaces(g, (n, m) => n.y > 0.15 && n.y <= 0.62 && Math.sin(m.x * 5.1 + seed) * Math.sin(m.z * 4.3 - seed) + Math.sin(m.y * 6.7 + seed * 2) * 0.5 > 0.45, 1.008);

/** #391 An outcrop shelf: a long, low whaleback of granite breaking through a hillside (len along x). Smooth and domed
 *  up the slope (-z), a plucked, steeper face down it (+z), mossed on top. */
export function outcropShelfGeometry(len, seed) {
  return roundGraniteGeometry([len, len * 0.24, len * 0.42], { seed, detail: 2, chips: 1, bump: 0.07, base: 0.3, pluck: [0.3, 0.25] });
}

/** Typical height of each rounded piece at scale 1 (for sinking it 20-40% into the ground). */
export const ROCK_HEIGHT = {
  'boulder:0': 0.72, 'boulder:1': 1.3, 'boulder:2': 2.3, 'erratic:0': 2.1, 'erratic:1': 2.6, 'rootedBoulder:0': 2.1,
  'rockBank:0': 1.5, 'rockBank:1': 2.0, 'edgeRock:0': 0.2, 'edgeRock:1': 0.28, 'edgeRock:2': 0.36,
  'outcropShelf:0': 1.4, 'outcropShelf:1': 1.9, 'outcropShelf:2': 1.15, 'ledgeBoulder:0': 1.6,
};
