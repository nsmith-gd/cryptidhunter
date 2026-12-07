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
    crack(36 + Math.floor(r() * 24), Math.floor(r() * 10), 24 + Math.floor(r() * 30), 0, 1);
    if (v !== 2) crack(Math.floor(r() * w), Math.floor(r() * 20), 18 + Math.floor(r() * 20), 0, 1);
    for (let c = 0; c < 3; c++) crack(Math.floor(r() * 40), 10 + Math.floor(r() * 44), 14 + Math.floor(r() * 22), 1, 0);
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
 * Returns a group (one merged mesh per material) and the tiers.
 */
export function buildGraniteFaces(blocks, { seed = 366 } = {}) {
  const { byMat, tiers } = graniteFaceGeometry(blocks, { seed }), mats = graniteFaceMaterials();
  const group = new THREE.Group(); group.name = 'oro-cliffs';
  for (const [k, list] of Object.entries(byMat)) {
    if (!list.length) continue;
    const geo = mergeGeometries(list.map((g) => { for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n); g.computeVertexNormals(); return g; }));
    const mesh = new THREE.Mesh(geo, mats[k]);
    mesh.name = `cliff-${k}`; mesh.castShadow = k !== 'moss' && k !== 'lichen'; mesh.receiveShadow = true;
    group.add(mesh);
  }
  return { group, tiers };
}

/** The faces' geometry by material (world space, non-indexed, with uv), and each tier { c, y0, y1, f, b, geo }. */
export function graniteFaceGeometry(blocks, { seed = 366 } = {}) {
  const r = rng(seed);
  const byMat = { face0: [], face1: [], step: [], moss: [], lichen: [] };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const tiers = [];
  for (const c of blocks) {
    m4.compose(new THREE.Vector3(c.x, c.foot, c.z), q.setFromAxisAngle(up, -c.ang), new THREE.Vector3(1, 1, 1));
    const L = c.len, t = c.thick, H = c.h;
    // Tier splits follow bedding lines that run the length of the band at fixed heights (wandering a little), so the
    // ledges continue from block to block like real sheeting joints instead of stacking per block. Steps are one block.
    const along = c.x * Math.cos(c.ang) + c.z * Math.sin(c.ang);
    let splits = [0, 1];
    if (!c.step) {
      const ys = [];
      for (let k = -8; k < 30; k++) {
        const y = k * 3.1 + 0.9 * Math.sin(along / 17 + k) + 0.5 * Math.sin(along / 6.3 + 2 * k);
        if (y > c.foot + 4.3 && y < c.foot + H - 1.4) ys.push((y - c.foot) / H);
      }
      splits = [0, ...ys, 1];
    }
    const shade = r() < 0.4, overhang = !c.step && r() < 0.28 ? (r() < 0.5 ? 1 : -1) : 0;
    let front = 0, back = 0;
    for (let i = 0; i < splits.length - 1; i++) {
      const y0 = splits[i] * H, y1 = splits[i + 1] * H, top = i === splits.length - 2;
      if (i > 0) { front += 0.2 + 0.25 * (1 + Math.sin(along / 9 + i * 1.7)) + r() * 0.12; back += 0.2 + 0.25 * (1 + Math.sin(along / 11 - i * 2.1)) + r() * 0.12; }
      let f = c.step ? 0 : i === 0 ? r() * 0.1 : front, b = c.step ? 0 : i === 0 ? r() * 0.1 : back;
      if (top && overhang) { if (overhang > 0) f = -(0.3 + r() * 0.3); else b = -(0.3 + r() * 0.3); }   // the top juts out over the face below
      f = Math.min(f, t * 0.35); b = Math.min(b, t * 0.35);
      const g = tierGeometry(L + (c.step ? 0 : (r() - 0.3) * 0.5), t, f, b, y1 - y0, c.step ? 0.05 : 0.08 + r() * 0.12, r);
      g.translate((r() - 0.5) * 0.25 * (c.step ? 0 : 1), y0, 0);
      g.applyMatrix4(m4);
      // Crest and ledge tops: lift and drop the top cap's corners by a world-space wave (neighbours agree), so the
      // skyline is jagged and the ledges slope (the steps keep their flat, collider-true tops).
      if (!c.step) {
        const p = g.attributes.position, yTop = c.foot + y1 - 0.02, amp = top ? 1.1 : 0.35;
        for (let k = 0; k < p.count; k++) {
          if (p.getY(k) < yTop - 0.08) continue;
          const wx = p.getX(k), wz = p.getZ(k);
          p.setY(k, p.getY(k) + amp * (0.55 * Math.sin(wx / 4.1 + wz / 6.7) + 0.45 * Math.sin(wz / 2.9 - wx / 5.3)));
        }
      }
      wallUV(g);
      byMat[c.step ? 'step' : shade ? 'face1' : 'face0'].push(g);
      // Moss on the top and on the ledges that show (where the tier above steps back); lichen on bare tops.
      const cap = topFaces(g, 0.75, 1);
      (top || c.step ? (r() < 0.65 ? byMat.moss : byMat.lichen) : byMat.moss).push(cap);
      tiers.push({ c, y0, y1, f, b, geo: g });
    }
  }
  return { byMat, tiers };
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
