import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pixelTexture, pixelMaterial, rng } from './pixelTex.js';
import { GRANITE } from './saguenayTex.js';
import { mossCapTexture } from './saguenayTex.js';
import { topFaces } from './forestKit.js';

// #366 Granite face kit: the Oro-Medonte cliff bands as stepped Canadian Shield granite instead of grey boxes.
// Each cliff block (the same blocks, at the same places, that carry the colliders) is drawn as 1-4 stacked tiers:
// bevelled, faceted slabs whose faces step back as they rise (ledges, with moss and lichen on every ledge and top),
// now and then an overhanging top tier, the faces battered (leaning back a little) and painted with joint cracks,
// bedding cracks, lichen rosettes and dark water streaks. The climbable steps keep the lighter, worn rock.
// Visual only: the colliders are built elsewhere from the same blocks and never change. The lowest tier sits within
// 0.12 m of the collider's face, so you walk up to the rock you see; insets and overhangs grow higher up.

const TEX_U = 0.5, TEX_V = 0.5;   // a face tile is 2 m x 2 m (64 x 64 texels): 32 texels a metre

/** Cliff face, 64 x 64 texels (2 m x 2 m). v 0 grey face, 1 shaded face (darker), 2 the climbable step (lighter, worn). */
export function cliffFaceTexture(v = 0) {
  return pixelTexture(`cliffFace${v}`, 64, 64, (g, px, r, w, h) => {
    const base = v === 1 ? 2 : v === 2 ? 4 : 3;
    // Broad value blotches in 3 bands, stretched along the bedding (granite sheets lie roughly flat).
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = Math.sin(x * 0.22 + y * 0.05 + v) + Math.sin(y * 0.19 - x * 0.07 + 2 * v) * 0.8 + Math.sin(y * 0.6 + x * 0.02) * 0.25;
      px(x, y, GRANITE[base + (n > 0.95 ? 1 : n < -0.85 ? -1 : 0)]);
    }
    for (let i = 0; i < 520; i++) px(Math.floor(r() * w), Math.floor(r() * h), r() < 0.55 ? GRANITE[base - 2] : GRANITE[Math.min(6, base + 2)]);   // grain
    // Water streaks: dark 1-2 texel stains running down from the top edge (where the ledge above drips).
    for (let s = 0; s < (v === 2 ? 1 : 4); s++) {
      const x0 = Math.floor(r() * w), len = 14 + Math.floor(r() * 30), wd = 1 + Math.floor(r() * 2);
      for (let y = 0; y < len; y++) for (let k = 0; k < wd; k++) if (r() < 0.85 - y / len * 0.4) px(x0 + k + (y > len * 0.6 && r() < 0.2 ? 1 : 0), y, GRANITE[Math.max(0, base - 1 - (y < len / 3 ? 1 : 0))]);
    }
    // Joint cracks: a near-vertical one-texel darkest line, its lit lip on the right; bedding cracks run across.
    const crack = (x, y, steps, dx, dy) => {
      for (let k = 0; k < steps; k++) {
        px(x, y, GRANITE[0]); px(x + (dy ? 1 : 0), y + (dx ? -1 : 0), GRANITE[Math.min(6, base + 2)]);
        if (dy) { y += 1; if (r() < 0.3) x += r() < 0.5 ? -1 : 1; } else { x += 1; if (r() < 0.3) y += r() < 0.5 ? -1 : 1; }
      }
    };
    crack(4 + Math.floor(r() * 24), 0, 30 + Math.floor(r() * 34), 0, 1);
    
    crack(Math.floor(r() * 40), 10 + Math.floor(r() * 44), 10 + Math.floor(r() * 14), 1, 0);
    // Lichen: pale grey-green rosettes and a rust-orange one (the focal detail).
    for (let l = 0; l < (v === 2 ? 1 : 2); l++) {
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h), rad = 2 + Math.floor(r() * 2), orange = l === 0 && v !== 2;
      for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) {
        const d = x * x + y * y;
        if (d <= rad * rad && r() < 0.8) px(cx + x, cy + y, orange ? (d <= 1 ? '#c8a868' : '#a07a48') : d <= 1 ? '#a3a878' : '#7a8a5e');
      }
    }
    // Grime at the foot of the tile: blocky 2-5 texel patches.
    for (let i = 0; i < 14; i++) {
      const x0 = Math.floor(r() * w), y0 = h - 2 - Math.floor(r() * 12), bw = 2 + Math.floor(r() * 4), bh = 2 + Math.floor(r() * 2);
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) px(x0 + x, y0 + y, GRANITE[base - 1]);
    }
  }, { seed: 3660 + v });
}

let MATS = null;
export function graniteFaceMaterials() {
  if (MATS) return MATS;
  const face = (v) => pixelMaterial(cliffFaceTexture(v), { flatShading: true });
  MATS = {
    face0: face(0), face1: face(1), step: face(2),
    moss: new THREE.MeshLambertMaterial({ map: mossCapTexture(0), alphaTest: 0.5, flatShading: true }),
    lichen: new THREE.MeshLambertMaterial({ map: mossCapTexture(1), alphaTest: 0.5, flatShading: true, color: 0xc8c8b0 }),
  };
  return MATS;
}

/** World-space UVs: walls (u along the wall's horizontal, v up at TEX_V), tops (x, z). Non-indexed geometry. */
export function wallUV(g) {
  const pos = g.attributes.position, uv = new Float32Array(pos.count * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let k = 0; k < pos.count; k += 3) {
    a.fromBufferAttribute(pos, k); b.fromBufferAttribute(pos, k + 1); c.fromBufferAttribute(pos, k + 2);
    n.subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b)).normalize();
    const top = Math.abs(n.y) > 0.6, alongX = Math.abs(n.z) >= Math.abs(n.x);
    for (let j = 0; j < 3; j++) {
      const x = pos.getX(k + j), y = pos.getY(k + j), z = pos.getZ(k + j);
      uv[(k + j) * 2] = (top ? x : alongX ? x : z) * TEX_U;
      uv[(k + j) * 2 + 1] = (top ? z : y) * TEX_V;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/**
 * One tier in the block's frame (x along the band, y up from 0, z across): a bevelled extrusion of an irregular plan
 * running x -L/2..L/2 and z -(t/2 - back)..(t/2 - front), `ht` tall, its faces leaning back by `batter` over the height.
 */
function tierGeometry(L, t, front, back, ht, batter, r) {
  const bev = Math.min(0.06, ht / 6), ch = 0.18;   // bevel (catches a 1-texel highlight) and corner chamfer
  const zf = t / 2 - front - bev, zb = -(t / 2 - back - bev), x0 = -L / 2 + bev, x1 = L / 2 - bev;
  // Plan: corners chamfered, the long edges broken into 4-6 facets that wander inward by up to 0.2 m.
  const pts = [];
  const edge = (xa, xb, z, sgn) => {
    const n = 4 + Math.floor(r() * 3);
    for (let i = 1; i < n; i++) pts.push([xa + (xb - xa) * (i / n) + (r() - 0.5) * 0.25, z - sgn * r() * 0.2]);   // facets only wander inward: the rock never pokes out past the collider
  };
  pts.push([x0 + ch, zb]); edge(x0 + ch, x1 - ch, zb, -1); pts.push([x1 - ch, zb], [x1, zb + ch], [x1, zf - ch], [x1 - ch, zf]);
  edge(x1 - ch, x0 + ch, zf, 1); pts.push([x0 + ch, zf], [x0, zf - ch], [x0, zb + ch]);
  const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));   // shape y = -z (rotateX(-90°) maps it back)
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.05, ht - 2 * bev), bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1, curveSegments: 1 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bev, 0);
  // Batter: faces lean back as they rise (the top is narrower across by `batter` each side).
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = Math.max(0, Math.min(1, y / ht)); p.setZ(i, p.getZ(i) * (1 - (2 * batter * k) / t)); }
  return g.index ? g.toNonIndexed() : g;
}

/**
 * Build the cliff bands' granite. blocks: cliffBlocks() entries { x, z, len, ang, foot, h, thick, step, ledge, sides }.
 * Returns a group (one merged mesh per material) and the runs.
 */
export function buildGraniteFaces(blocks, { seed = 366, heightAt = null } = {}) {
  const { byMat, runs } = graniteFaceGeometry(blocks, { seed, heightAt }), mats = graniteFaceMaterials();
  const group = new THREE.Group(); group.name = 'oro-cliffs';
  for (const [k, list] of Object.entries(byMat)) {
    if (!list.length) continue;
    const geo = mergeGeometries(list.map((g) => { for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n); g.computeVertexNormals(); return g; }));
    const mesh = new THREE.Mesh(geo, mats[k]);
    mesh.name = `cliff-${k}`; mesh.castShadow = k !== 'moss' && k !== 'lichen'; mesh.receiveShadow = true;
    group.add(mesh);
  }
  return { group, runs };
}

/**
 * The faces' geometry by material (world space, non-indexed, with uv) and `runs` (for tests).
 * A run is an unbroken stretch of a band's blocks (gaps and climbable steps end it). Each run is one continuous mesh:
 * columns every ~1.15 m along it; at each column, both faces are a profile of tiers that step back at bedding lines
 * (fixed heights that wander gently along the run, so ledges continue like sheeting joints), with an overhanging top
 * here and there, a jagged crest, and the ends closed where the band stops at a gap. Insets only start 2.6 m above the
 * ground on that side (heightAt), so at walking height the face you see is the collider's face.
 */
export function graniteFaceGeometry(blocks, { seed = 366, heightAt = null } = {}) {
  const r = rng(seed);
  const byMat = { face0: [], face1: [], step: [], moss: [], lichen: [] };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const runs = [];
  let cur = null;
  for (const c of blocks) {
    if (c.step) {   // the climbable step: one honest bevelled block, lighter rock, flat top level with its collider
      cur = null;
      m4.compose(new THREE.Vector3(c.x, c.foot, c.z), q.setFromAxisAngle(up, -c.ang), new THREE.Vector3(1, 1, 1));
      const g = tierGeometry(c.len, c.thick, 0, 0, c.h, 0.05, r);
      g.applyMatrix4(m4); wallUV(g);
      byMat.step.push(g); byMat.moss.push(topFaces(g, 0.75, 1));
      continue;
    }
    const ux = Math.cos(c.ang), uz = Math.sin(c.ang), hl = (c.len - 0.6) / 2;
    const a = { x: c.x - ux * hl, z: c.z - uz * hl }, b = { x: c.x + ux * hl, z: c.z + uz * hl };
    if (cur && Math.hypot(cur.at(-1).b.x - a.x, cur.at(-1).b.z - a.z) < 0.05) cur.push({ c, a, b }); else runs.push(cur = [{ c, a, b }]);
  }
  runs.forEach((run, ri) => faceRun(run, ri));

  function faceRun(run, ri) {
    // Columns: 4 per block, plus the run's far end; ends pushed 0.3 m out to the collider ends.
    const cols = [];
    let s = ri * 977;   // arc length along the run (offset per run so runs don't repeat)
    run.forEach(({ c, a, b }, i) => {
      const prev = run[i - 1]?.c, next = run[i + 1]?.c;
      const half = c.thick / 2, top = c.foot + c.h;
      for (const t of i === run.length - 1 ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.25, 0.5, 0.75]) {
        let x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
        if (i === 0 && t === 0) { x -= Math.cos(c.ang) * 0.3; z -= Math.sin(c.ang) * 0.3; }
        if (i === run.length - 1 && t === 1) { x += Math.cos(c.ang) * 0.3; z += Math.sin(c.ang) * 0.3; }
        // joints take the bigger thickness (the colliders' union) and the lower foot; tops blend smoothly between blocks
        const hJ = t === 0 && prev ? Math.max(half, prev.thick / 2) : t === 1 && next ? Math.max(half, next.thick / 2) : half;
        const footJ = t === 0 && prev ? Math.min(c.foot, prev.foot) : t === 1 && next ? Math.min(c.foot, next.foot) : c.foot;
        const tp = t < 0.5 ? (prev ? (prev.foot + prev.h + top) / 2 : top) + ((top - (prev ? (prev.foot + prev.h + top) / 2 : top)) * t * 2)
          : top + (((next ? (next.foot + next.h + top) / 2 : top) - top) * (t - 0.5) * 2);
        cols.push({ x, z, nx: -Math.sin(c.ang), nz: Math.cos(c.ang), half: hJ, foot: footJ, top: tp, s: s + (c.len - 0.6) * t });
      }
      s += c.len - 0.6;
    });
    // The bedding levels shared by the whole run.
    const yMin = Math.min(...cols.map((k) => k.foot)), yMax = Math.max(...cols.map((k) => k.top));
    const K = []; for (let k = Math.floor(yMin / 3.1) - 1; k <= Math.ceil(yMax / 3.1) + 1; k++) K.push(k);
    const crest = (x, z) => 1.0 * (0.55 * Math.sin(x / 4.1 + z / 6.7) + 0.45 * Math.sin(z / 2.9 - x / 5.3));
    const wob = (x, y, z, sgn) => 0.26 * Math.sin(x / 1.7 + y / 2.3 + sgn) + 0.18 * Math.sin(z / 1.3 - y / 1.9 + 2 * sgn) + 0.14 * Math.sin((x + z) / 0.9 + y * 1.3);
    // Per side, per column: the rows [y, inset].
    const side = (sgn) => cols.map((k) => {
      const ground = heightAt ? heightAt(k.x + k.nx * sgn * (k.half + 0.6), k.z + k.nz * sgn * (k.half + 0.6)) : k.foot + 1.5;
      const free = ground + 2.6;   // insets only above reach
      const rows = [];
      let inset = 0.03 + 0.03 * (1 + Math.sin(k.s / 3.1 + sgn)), active = 0;
      rows.push([k.foot, inset]);
      for (const kk of K) {
        const Y = kk * 3.1 + 0.9 * Math.sin(k.s / 17 + kk + sgn) + 0.5 * Math.sin(k.s / 6.3 + 2 * kk);
        const on = Y > Math.max(free, k.foot + 4.3) && Y < k.top - 1.4;
        const y = Math.max(k.foot, Math.min(k.top, Y));
        rows.push([y, inset]);
        if (on) { inset += 0.25 + 0.22 * (1 + Math.sin(k.s / 9 + 1.7 * kk + sgn)) + 0.1 * Math.sin(k.s / 2.3 + kk); active++; }
        rows.push([y, inset]);
      }
      // an overhanging top tier (only where it is tall enough to read as a block, not a lip): it leans out past the face below
      const lastY = rows[rows.length - 1][0];
      const over = active && k.top - lastY > 2.2 && Math.sin(k.s / 13 + sgn * 2) > 0.55 ? 0.3 + 0.2 * (1 + Math.sin(k.s / 5)) : 0;
      rows.push([lastY + 0.5, inset - over * 0.6], [k.top - 0.4, inset - over], [k.top, inset - over + 0.25]);
      // subdivide every span into 4 (the same count in every column, so the grid stays regular; flat spans collapse)
      // so the faces break into facets that the wobble shapes
      for (let i = rows.length - 1; i > 0; i--) {
        const [y0, i0] = rows[i - 1], [y1, i1] = rows[i], n = 3;
        for (let m = n; m >= 1; m--) rows.splice(i, 0, [y0 + ((y1 - y0) * m) / (n + 1), i0 + ((i1 - i0) * m) / (n + 1)]);
      }
      return rows.map(([y, ins], ri2) => {
        const inn = Math.min(ins, k.half * 0.7);
        const w = y > free ? wob(k.x, y, k.z, sgn) * Math.min(1, (y - free) / 1.2) : 0;
        const d = (k.half - inn - w) * sgn;
        const last = ri2 === rows.length - 1;
        return new THREE.Vector3(k.x + k.nx * d, last ? y + crest(k.x, k.z) : y, k.z + k.nz * d);
      });
    });
    const F = side(1), Bk = side(-1), pos = [];
    const tri = (p0, p1, p2, ref) => {
      const n = new THREE.Vector3().subVectors(p1, p0).cross(new THREE.Vector3().subVectors(p2, p0));
      if (n.lengthSq() < 1e-8) return;   // collapsed (an inactive ledge)
      if (n.dot(ref) < 0) pos.push(p0.x, p0.y, p0.z, p2.x, p2.y, p2.z, p1.x, p1.y, p1.z); else pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    };
    const quad = (p0, p1, p2, p3, ref) => { tri(p0, p1, p2, ref); tri(p0, p2, p3, ref); };
    for (const [P, sgn] of [[F, 1], [Bk, -1]]) {
      for (let j = 0; j < cols.length - 1; j++) {
        const ref = new THREE.Vector3(cols[j].nx * sgn, 0.3, cols[j].nz * sgn);
        for (let i = 0; i < P[j].length - 1; i++) quad(P[j][i], P[j + 1][i], P[j + 1][i + 1], P[j][i + 1], ref);
      }
    }
    const R = F[0].length - 1, upRef = new THREE.Vector3(0, 1, 0);
    for (let j = 0; j < cols.length - 1; j++) quad(F[j][R], F[j + 1][R], Bk[j + 1][R], Bk[j][R], upRef);   // the crest
    for (const [j, dir] of [[0, -1], [cols.length - 1, 1]]) {   // the ends at the gaps
      const u = new THREE.Vector3(cols[j].nz * dir, 0, -cols[j].nx * dir);
      for (let i = 0; i < R; i++) quad(F[j][i], F[j][i + 1], Bk[j][i + 1], Bk[j][i], u);
      quad(F[j][R], Bk[j][R], Bk[j][0], F[j][0], u);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    wallUV(g);
    byMat[ri % 3 === 1 ? 'face1' : 'face0'].push(g);
    byMat[ri % 2 ? 'lichen' : 'moss'].push(topFaces(g, 0.8, 1));
    run.geo = g;
  }
  return { byMat, runs };
}

/**
 * Scree and boulders at the cliff feet, laid with a SaguenayKit (kit.add: no colliders). Small rocks scatter on the
 * slope out to 3 m from each face; a bigger boulder now and then sits half into the face, so it never sticks out
 * more than ~0.3 m past the collider. Skips the climbable steps' faces (keep the climb clear) and anything keepOut
 * refuses (the trail, the gaps).
 */
export function layCliffScree(kit, blocks, heightAt, { seed = 3661, keepOut = () => false } = {}) {
  const r = rng(seed);
  let n = 0;
  for (const c of blocks) {
    if (c.step) continue;
    const ux = Math.cos(c.ang), uz = Math.sin(c.ang), nx = -uz, nz = ux;
    for (const sd of [1, -1]) {
      const fx = c.x + nx * sd * c.thick / 2, fz = c.z + nz * sd * c.thick / 2;
      for (let i = 0; i < 4 + Math.floor(r() * 5); i++) {
        const a = (r() - 0.5) * c.len, o = 0.2 + r() * r() * 3, x = fx + ux * a + nx * sd * o, z = fz + uz * a + nz * sd * o;
        if (keepOut(x, z)) continue;
        const v = Math.floor(r() * 3);
        kit.add(r() < 0.35 ? `cobble:${v}` : `edgeRock:${v}`, x, heightAt(x, z) - 0.05, z, r() * 6.3, 0.8 + r() * 0.8);
        n++;
      }
      if (r() < 0.45) {
        const a = (r() - 0.5) * c.len * 0.8, x = fx + ux * a - nx * sd * 0.25, z = fz + uz * a - nz * sd * 0.25;
        if (!keepOut(x, z)) { kit.add('boulder:0', x, heightAt(x, z) - 0.2, z, r() * 6.3, 0.9 + r() * 0.5); n++; }
      }
    }
  }
  return n;
}
