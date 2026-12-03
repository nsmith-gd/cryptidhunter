import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARCH, ARCH_R, ARCH_CY } from './tunnelMaterials.js';

// Trim pieces for the tunnel material set (#206): where flat walls read as boxes, break them up.
//   kerb       a concrete kerb along the foot of every dry wall (0.15 m high, 0.18 m deep, a chamfer)
//   waterline  a scum-and-slime band at the culvert's water surface, just proud of the walls
//   arch ribs  brick arch rings across straight dry corridors: pilasters, impost blocks, voussoirs
// All visual only (no colliders); each kind is one merged mesh.

/** Triangle soup builder (positions, normals, UVs) like tunnelMap's Batch. */
class Soup {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; }
  quad(a, b, c, d, n, uvs) {
    // Wind the triangles to face n: a face wound the other way is a back face, and on a DoubleSide
    // material three.js flips its normal away from the light (#206: half the walls took no torchlight).
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const fx = e1[1] * e2[2] - e1[2] * e2[1], fy = e1[2] * e2[0] - e1[0] * e2[2], fz = e1[0] * e2[1] - e1[1] * e2[0];
    if (fx * n[0] + fy * n[1] + fz * n[2] < 0) { [b, d] = [d, b]; uvs = [uvs[0], uvs[3], uvs[2], uvs[1]]; }
    for (const [p, t] of [[a, uvs[0]], [b, uvs[1]], [c, uvs[2]], [a, uvs[0]], [c, uvs[2]], [d, uvs[3]]]) { this.pos.push(...p); this.nrm.push(...n); this.uv.push(...t); }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
  mesh(material, name) { const m = new THREE.Mesh(this.geometry(), material); m.name = name; m.receiveShadow = true; return m; }
}

// A point on a wall segment: s along it (m from a), d out from the wall (along n), height y.
const segPoint = (seg, s, d, y) => {
  const len = Math.hypot(seg.b[0] - seg.a[0], seg.b[1] - seg.a[1]), tx = (seg.b[0] - seg.a[0]) / len, tz = (seg.b[1] - seg.a[1]) / len;
  return [seg.a[0] + tx * s + seg.n[0] * d, y, seg.a[1] + tz * s + seg.n[2] * d];
};
const segLen = (seg) => Math.hypot(seg.b[0] - seg.a[0], seg.b[1] - seg.a[1]);
const segU = (seg) => (seg.n[0] ? seg.a[1] : seg.a[0]);   // world coordinate along the wall at a (keeps the texture continuous)

/** Kerb along dry walls. segs: [{a, b, n, floor}] (n is the wall's inward normal). */
export function buildKerb(segs, material) {
  const K = new Soup(), H = 0.12, C = 0.03, D = 0.18;
  for (const seg of segs) {
    const L = segLen(seg), y0 = seg.floor, u0 = Math.abs(segU(seg)) % 64, dir = Math.sign((seg.b[0] - seg.a[0]) + (seg.b[1] - seg.a[1])) || 1;
    const u = (s) => u0 + dir * s;
    const up = [0, 1, 0], ch = [seg.n[0] * 0.7071, 0.7071, seg.n[2] * 0.7071];
    // front face (faces into the tunnel), then the chamfer, then the top
    K.quad(segPoint(seg, 0, D, y0), segPoint(seg, L, D, y0), segPoint(seg, L, D, y0 + H), segPoint(seg, 0, D, y0 + H), seg.n, [[u(0), 0], [u(L), 0], [u(L), 10 / 24], [u(0), 10 / 24]]);
    K.quad(segPoint(seg, 0, D, y0 + H), segPoint(seg, L, D, y0 + H), segPoint(seg, L, D - C, y0 + H + C), segPoint(seg, 0, D - C, y0 + H + C), ch, [[u(0), 10 / 24], [u(L), 10 / 24], [u(L), 12 / 24], [u(0), 12 / 24]]);
    K.quad(segPoint(seg, 0, D - C, y0 + H + C), segPoint(seg, L, D - C, y0 + H + C), segPoint(seg, L, 0, y0 + H + C), segPoint(seg, 0, 0, y0 + H + C), up, [[u(0), 12 / 24], [u(L), 12 / 24], [u(L), 1], [u(0), 1]]);
    // end caps (seen where the wall turns away at a corridor mouth)
    for (const [s, sgn] of [[0, -1], [L, 1]]) {
      const tx = (seg.b[0] - seg.a[0]) / L * sgn, tz = (seg.b[1] - seg.a[1]) / L * sgn;
      K.quad(segPoint(seg, s, 0, y0), segPoint(seg, s, D, y0), segPoint(seg, s, D, y0 + H + C), segPoint(seg, s, 0, y0 + H + C), [tx, 0, tz], [[0, 0], [D, 0], [D, 0.4], [0, 0.4]]);
    }
  }
  const m = K.mesh(material, 'l01-trim:kerb'); m.castShadow = false; return m;
}

/** Waterline band on walls standing in water. segs: wall segments with floor < 0; waterY: surface. */
export function buildWaterline(segs, material, waterY) {
  const B = new Soup(), top = waterY + 6 / 64 + 0.01, bot = top - 24 / 64;   // the scum line (texture row 6) sits on the water
  for (const seg of segs) {
    const L = segLen(seg), u0 = Math.abs(segU(seg)), dir = Math.sign((seg.b[0] - seg.a[0]) + (seg.b[1] - seg.a[1])) || 1;
    B.quad(segPoint(seg, 0, 0.015, bot), segPoint(seg, L, 0.015, bot), segPoint(seg, L, 0.015, top), segPoint(seg, 0, 0.015, top), seg.n, [[u0, 0], [u0 + dir * L, 0], [u0 + dir * L, 1], [u0, 1]]);
  }
  return B.mesh(material, 'l01-trim:waterline');
}

// ---- arch ribs ------------------------------------------------------------------------------------
// One rib in a local frame: X across the tunnel (-2 .. 2), Y up, Z along it; faces at z = +-depth/2.
const intradosY = (x) => ARCH_CY + Math.sqrt(ARCH_R * ARCH_R - x * x);
function ribParts(ceiling) {
  const face = new Soup(), soffit = new Soup(), pier = new Soup(), impost = new Soup();
  const zh = ARCH.depth / 2, half = ARCH.half, N = 12;          // strips per half
  // Faces: vertical strips from the intrados up to the vault, u mirrored about the centre line.
  for (const side of [-1, 1]) for (let i = 0; i < N; i++) {
    const xa = side * half * (1 - i / N), xb = side * half * (1 - (i + 1) / N);
    const ya = intradosY(xa), yb = intradosY(xb), ua = 1 - Math.abs(xa) / half, ub = 1 - Math.abs(xb) / half;
    const v = (y) => (y - ARCH.spring) / (ceiling - ARCH.spring);
    for (const fz of [-1, 1]) {
      const z = fz * zh, n = [0, 0, fz];
      const pts = [[xa, ya, z], [xb, yb, z], [xb, ceiling, z], [xa, ceiling, z]], uvs = [[ua, v(ya)], [ub, v(yb)], [ub, 1], [ua, 1]];
      // keep the winding facing n
      if ((xb - xa) * fz > 0) face.quad(pts[0], pts[1], pts[2], pts[3], n, uvs); else face.quad(pts[1], pts[0], pts[3], pts[2], n, [uvs[1], uvs[0], uvs[3], uvs[2]]);
    }
    // Soffit strip under it: normal toward the arch centre.
    const mx = (xa + xb) / 2, my = (ya + yb) / 2, nl = Math.hypot(mx, my - ARCH_CY), n = [-mx / nl, -(my - ARCH_CY) / nl, 0];
    const sa = ARCH_R * Math.atan2(xa, ya - ARCH_CY), sb = ARCH_R * Math.atan2(xb, yb - ARCH_CY);
    const q = [[xa, ya, -zh], [xb, yb, -zh], [xb, yb, zh], [xa, ya, zh]], quv = [[sa, 0], [sb, 0], [sb, ARCH.depth * 2], [sa, ARCH.depth * 2]];
    if ((xb - xa) * n[1] < 0) soffit.quad(q[0], q[1], q[2], q[3], n, quv); else soffit.quad(q[1], q[0], q[3], q[2], n, [quv[1], quv[0], quv[3], quv[2]]);
  }
  // Piers: 0.1 m proud of each wall, the rib's depth wide, floor to the spring; an impost block on top.
  const box = (soup, x0, x1, y0, y1, z0, z1, uScale = 1) => {
    const faces = [
      [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], x1 - x0],
      [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], x1 - x0],
      [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], z1 - z0],
      [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], z1 - z0],
      [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], x1 - x0],
      [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], x1 - x0],
    ];
    for (const [a, b, c, d, n, w] of faces) { const hgt = n[1] ? z1 - z0 : y1 - y0; soup.quad(a, b, c, d, n, [[0, y0 / 2], [w * uScale / 2, y0 / 2], [w * uScale / 2, y0 / 2 + hgt / 2], [0, y0 / 2 + hgt / 2]]); }
  };
  for (const s of [-1, 1]) {
    const xw = s * half, xi = s * (half - 0.1);
    box(pier, Math.min(xw, xi), Math.max(xw, xi), 0.15, ARCH.spring, -zh, zh);
    const xj = s * (half - 0.16);
    box(impost, Math.min(xw, xj), Math.max(xw, xj), ARCH.spring, ARCH.spring + 0.1, -zh - 0.04, zh + 0.04, 4);
  }
  return { face: face.geometry(), soffit: soffit.geometry(), pier: pier.geometry(), impost: impost.geometry() };
}

/**
 * Arch ribs at the given placements: [{x, z, axis: 'x'|'z', floor}] where axis is the direction the
 * tunnel runs. mats: { face, soffit, pier, impost }. Returns a group of four merged meshes.
 */
export function buildArchRibs(placements, mats, ceiling) {
  const group = new THREE.Group(); group.name = 'l01-trim:arches';
  if (!placements.length) return group;
  const parts = ribParts(ceiling), out = { face: [], soffit: [], pier: [], impost: [] };
  const m = new THREE.Matrix4();
  for (const p of placements) {
    // Local Z runs along the tunnel: for a tunnel running along world x, turn the rib a quarter.
    m.makeRotationY(p.axis === 'x' ? Math.PI / 2 : 0).setPosition(p.x, p.floor ?? 0, p.z);
    for (const k of Object.keys(out)) out[k].push(parts[k].clone().applyMatrix4(m));
  }
  for (const k of Object.keys(out)) {
    const mesh = new THREE.Mesh(mergeGeometries(out[k]), mats[k]);
    mesh.name = `l01-trim:arch-${k}`; mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
