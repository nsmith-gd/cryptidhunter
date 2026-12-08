// #359 Rough stone: a flat-topped block of rock with broken sides, in place of a plain box. The sides lean in a little
// and are knocked in by a seeded amount at each vertex (never out, so the shape stays inside its collider box), the top
// edges are chamfered and the top stays flat (you stand on it). Returned centred like BoxGeometry(w, h, d).
//   roughStoneGeometry(w, h, d, { seed, rough, taper, keepFace }) -> BufferGeometry (non-indexed, for flat shading)
//   uv: planar UVs per metre (0: leave the box's)
//   keepFace: [nx, nz] a side kept near-flat (the marked climbing face of a scramble rock, so its notches sit on it)
import * as THREE from 'three';
import { boxUV } from '../art/forestKit.js';

const hash = (x, y, z, seed) => {
  let h = Math.imul(Math.round(x * 37) | 0, 73856093) ^ Math.imul(Math.round(y * 37) | 0, 19349663) ^ Math.imul(Math.round(z * 37) | 0, 83492791) ^ Math.imul(seed | 0, 2654435761);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export function roughStoneGeometry(w, h, d, { seed = 1, rough = 0.07, taper = 0.12, keepFace = null, uv = 1 } = {}) {
  const seg = (v) => Math.max(1, Math.min(8, Math.round(v / 0.9)));
  const box = new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d));
  const p = box.attributes.position, amp = Math.min(0.35, rough * Math.min(w, d)), cham = Math.min(0.3, 0.09 * Math.min(w, d, h * 2));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = hash(x, y, z, seed), t = (y + h / 2) / h;   // 0 at the bottom, 1 at the top
    const onX = Math.abs(Math.abs(x) - w / 2) < 1e-4, onZ = Math.abs(Math.abs(z) - d / 2) < 1e-4;
    const keep = (sx, sz) => keepFace && ((keepFace[0] && sx && Math.sign(x) === keepFace[0]) || (keepFace[1] && sz && Math.sign(z) === keepFace[1]));
    let k = 1 - taper * t;                                 // the sides lean in towards the top
    let ix = 0, iz = 0;
    if (onX) ix = amp * (0.25 + 0.75 * n) * (keep(true, false) ? 0.15 : 1);
    if (onZ) iz = amp * (0.25 + 0.75 * hash(z, x, y, seed + 7)) * (keep(false, true) ? 0.15 : 1);
    if (t > 0.999) { if (onX) ix += cham; if (onZ) iz += cham; }   // chamfered top edge
    let nx = x * k - Math.sign(x) * ix, nz = z * k - Math.sign(z) * iz;
    if (keepFace?.[0] && Math.sign(x) === keepFace[0] && onX) nx = x - Math.sign(x) * ix;   // the kept face stands upright
    if (keepFace?.[1] && Math.sign(z) === keepFace[1] && onZ) nz = z - Math.sign(z) * iz;
    const ny = t > 0.999 || t < 0.001 ? y : y + (n - 0.5) * Math.min(0.25, h * 0.08);   // flat top and bottom
    p.setXYZ(i, nx, ny, nz);
  }
  const geo = box.toNonIndexed();
  box.dispose();
  geo.computeVertexNormals();
  if (uv) boxUV(geo, uv);   // metre UVs (the kit's 32 px granite tile = 1 m)
  geo.name = 'rough-stone';
  return geo;
}
