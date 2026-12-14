import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pixelTexture, pixelMaterial, rng } from './pixelTex.js';
// #401 the Oro cliffs, ledges and boulders in warm pink-grey Shield granite (was the Saguenay's blue-lavender ramp)
import { SHIELD as GRANITE } from './oroTerrainTex.js';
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
    // (no lichen rosettes on the faces: on a 2 m tile any focal spot repeats in a grid; lichen and moss sit on the
    // ledges and crest instead, as caps)
    // Grime at the foot of the tile: blocky 2-5 texel patches.
    for (let i = 0; i < 14; i++) {
      const x0 = Math.floor(r() * w), y0 = h - 2 - Math.floor(r() * 12), bw = 2 + Math.floor(r() * 4), bh = 2 + Math.floor(r() * 2);
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) px(x0 + x, y0 + y, GRANITE[base - 1]);
    }
  }, { seed: 3660 + v });
}

// #399 dull olive-brown (ex5), topping out at the look's swamp moss #8a8a40: was a yellow-green ramp up to lime
const MOSS_D = ['#28221a', '#383020', '#484026', '#58542c', '#666434', '#74743c'];
const LICHEN = ['#2c3128', '#454d3b', '#5e6749', '#757e58', '#8c9266', '#a3a479'];   // grey-green crust, a step under the moss
/** #382 Thick moss (v 0) or lichen crust (v 1) for ledge tops and the crest, 32 x 32: dense cushions, few holes. */
export function cliffMossTexture(v = 0) {
  return rockMossTexture(v ? 2 : 0);
}
/**
 * #399 Moss on rock, 32 x 32 with alpha: broken patches, not a blanket. A few cushions of uneven size with ragged
 * edges and single tufts between them; about half the tile is hole, so the granite shows through. v 0 cliff moss,
 * v 1 a thinner variant for small rocks, v 2 lichen crust (grey-green, flatter).
 */
export function rockMossTexture(v = 0) {
  const P = v === 2 ? LICHEN : MOSS_D, n = v === 1 ? 7 : v === 2 ? 9 : 10;
  return pixelTexture(`rockMoss${v}`, 32, 32, (g, px, r, w, h) => {
    for (let i = 0; i < n; i++) {
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h), rx = 2 + Math.floor(r() * 5), ry = 2 + Math.floor(r() * 3);
      for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
        const d = Math.hypot(x / rx, y / ry) + (r() - 0.5) * 0.35;   // ragged rim
        if (d > 1) continue;
        const k = d > 0.8 ? 1 : y < -ry * 0.35 ? (v === 2 ? 4 : 5) : y < ry * 0.3 ? (r() < 0.25 ? 2 : 4) : 3;
        px((cx + x + w) % w, (cy + y + h) % h, P[k]);
      }
    }
    for (let i = 0; i < 26; i++) { const x = Math.floor(r() * w), y = Math.floor(r() * h); px(x, y, P[2]); if (r() < 0.5) px(x, y - 1, P[4]); }   // stray tufts
  }, { seed: 3990 + v, alpha: true });
}
/**
 * #382 Moss (v 0) or lichen (v 1) hanging over a ledge's lip, 32 x 16: solid along the top row (v = 1 in uv), ragged
 * tongues hanging down, a dark rim where it lifts off the rock. Readable from the foot of the cliff.
 */
export function mossDrapeTexture(v = 0) {
  const P = v ? LICHEN : MOSS_D;
  return pixelTexture(`cliffDrape${v}`, 32, 16, (g, px, r, w, h) => {
    let len = 6;
    for (let x = 0; x < w; x++) {
      len = Math.max(3, Math.min(h, len + Math.floor(r() * 5) - 2 + (r() < 0.08 ? 6 : 0) - (len > 11 ? 3 : 0)));
      for (let y = 0; y < len; y++) px(x, y, P[y === len - 1 ? 1 : y < 2 ? 5 : y < len * 0.5 ? (r() < 0.7 ? 4 : 3) : (r() < 0.6 ? 3 : 2)]);
    }
  }, { seed: 3830 + v, alpha: true });
}

let MATS = null;
export function graniteFaceMaterials() {
  if (MATS) return MATS;
  // #382 the run faces carry vertex colours: warm pink-grey or cool grey stretch by stretch, darker in the clefts
  const face = (v, vc = true) => pixelMaterial(cliffFaceTexture(v), { flatShading: true, vertexColors: vc });
  const onRock = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };   // never z-fights the rock under it
  MATS = {
    face0: face(0), face1: face(1), step: face(2, false),
    moss: new THREE.MeshLambertMaterial({ map: cliffMossTexture(0), alphaTest: 0.5, flatShading: true, ...onRock }),
    lichen: new THREE.MeshLambertMaterial({ map: cliffMossTexture(1), alphaTest: 0.5, flatShading: true, ...onRock }),
    drape: new THREE.MeshLambertMaterial({ map: mossDrapeTexture(0), alphaTest: 0.5, ...onRock }),
    drapeL: new THREE.MeshLambertMaterial({ map: mossDrapeTexture(1), alphaTest: 0.5, ...onRock }),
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
    const keep = k === 'face0' || k === 'face1' ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal', 'uv'];
    const geo = mergeGeometries(list.map((g) => { for (const n of Object.keys(g.attributes)) if (!keep.includes(n)) g.deleteAttribute(n); g.computeVertexNormals(); return g; }));
    const mesh = new THREE.Mesh(geo, mats[k]);
    mesh.name = `cliff-${k}`; mesh.castShadow = !['moss', 'lichen', 'drape', 'drapeL'].includes(k); mesh.receiveShadow = true;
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
  const byMat = { face0: [], face1: [], step: [], moss: [], lichen: [], drape: [], drapeL: [] };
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
    // Columns: 8 per block (#382, was 4: clefts need the resolution), plus the run's far end; ends pushed 0.3 m out
    // to the collider ends.
    const cols = [];
    let s = ri * 977;   // arc length along the run (offset per run so runs don't repeat)
    const TS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];
    run.forEach(({ c, a, b }, i) => {
      const prev = run[i - 1]?.c, next = run[i + 1]?.c;
      const half = c.thick / 2, top = c.foot + c.h;
      for (const t of i === run.length - 1 ? [...TS, 1] : TS) {
        let x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
        if (i === 0 && t === 0) { x -= Math.cos(c.ang) * 0.3; z -= Math.sin(c.ang) * 0.3; }
        if (i === run.length - 1 && t === 1) { x += Math.cos(c.ang) * 0.3; z += Math.sin(c.ang) * 0.3; }
        // joints take the bigger thickness (the colliders' union) and the lower foot; tops blend smoothly between blocks
        const hJ = t === 0 && prev ? Math.max(half, prev.thick / 2) : t === 1 && next ? Math.max(half, next.thick / 2) : half;
        const footJ = t === 0 && prev ? Math.min(c.foot, prev.foot) : t === 1 && next ? Math.min(c.foot, next.foot) : c.foot;
        const tp = t < 0.5 ? (prev ? (prev.foot + prev.h + top) / 2 : top) + ((top - (prev ? (prev.foot + prev.h + top) / 2 : top)) * t * 2)
          : top + (((next ? (next.foot + next.h + top) / 2 : top) - top) * (t - 0.5) * 2);
        const nx = -Math.sin(c.ang), nz = Math.cos(c.ang);
        // #382 the high side (the ledge's top) is +1 or -1 along (nx, nz); 0 when the block doesn't say (look-dev)
        const high = c.sides ? Math.sign(c.sides.nx * nx + c.sides.nz * nz) : 0;
        cols.push({ x, z, nx, nz, half: hJ, foot: footJ, top: tp, high, s: s + (c.len - 0.6) * t });
      }
      s += c.len - 0.6;
    });
    // #382 The crest follows the ground on the ledge's top (no slab standing proud of the plateau or the ramp at a gap):
    // the high side's face ends just under the turf, the low side's lip just above it, so the crest dives into the
    // ground behind the lip. Without the ground (look-dev) both faces keep the block's top.
    for (const k of cols) {
      if (!heightAt || !k.high) { k.topF = k.topB = k.top; continue; }
      const back = heightAt(k.x + k.nx * k.high * (k.half + 0.4), k.z + k.nz * k.high * (k.half + 0.4));
      // #391 (director: a "too high to climb" seam at the cliff tops) the low side's crest is flush with the top you
      // stand on (the collider's top, at most the turf behind it), no rim standing proud of it; the face rolls over
      // into it (below) and the high side dives under the turf
      const lip = Math.min(k.top, back);
      k.topLow = lip - 0.02;
      k.topHigh = lip - 0.35;
    }
    const topOf = (k, sgn) => (k.topLow === undefined ? k.top : sgn === k.high ? k.topHigh : k.topLow);
    const isLow = (k, sgn) => !k.high || sgn !== k.high;
    // The bedding levels shared by the whole run.
    const yMin = Math.min(...cols.map((k) => k.foot)), yMax = Math.max(...cols.map((k) => k.top));
    const K = []; for (let k = Math.floor(yMin / 3.1) - 1; k <= Math.ceil(yMax / 3.1) + 1; k++) K.push(k);
    const crest = (x, z) => 1.0 * (0.55 * Math.sin(x / 4.1 + z / 6.7) + 0.45 * Math.sin(z / 2.9 - x / 5.3));
    const wob = (x, y, z, sgn) => 0.26 * Math.sin(x / 1.7 + y / 2.3 + sgn) + 0.18 * Math.sin(z / 1.3 - y / 1.9 + 2 * sgn) + 0.14 * Math.sin((x + z) / 0.9 + y * 1.3);
    // #382 Deep vertical clefts: every 5-10 m along the run a joint opens into a V cut 0.7-1.4 m deep from above head
    // height up through the crest (0.14 m at walking height, so the face you touch stays on the collider).
    const hash = (n) => { const v = Math.sin(n * 127.1 + ri * 311.7) * 43758.5453; return v - Math.floor(v); };
    const cleft = (sv, sgn) => {
      let f = 0, d = 0;
      for (let ci = Math.floor(sv / 7.5) - 1; ci <= Math.floor(sv / 7.5) + 1; ci++) {
        if (hash(ci * 3 + sgn) > 0.8) continue;
        const cx = ci * 7.5 + 1.5 + 4.5 * hash(ci * 7 + 1 + sgn), g = Math.max(0, 1 - Math.abs(sv - cx) / 0.95);
        if (g > f) { f = g; d = 0.7 + 0.7 * hash(ci * 11 + 2 + sgn); }
      }
      return [f, d];
    };
    // Per side, per column: the rows [y, inset].
    const side = (sgn) => cols.map((k, jj) => {
      // #382 the run's ends (at a gap or a step) round off into a buttress nose above reach, not a flat slab end
      const nose = Math.max(0, 1 - Math.min(jj, cols.length - 1 - jj) / 3);
      const ground = heightAt ? heightAt(k.x + k.nx * sgn * (k.half + 0.6), k.z + k.nz * sgn * (k.half + 0.6)) : k.foot + 1.5;
      const free = ground + 2.6;   // insets only above reach
      // #382 clefts and pillows only start above reach from the ground just inside the face too (it can rise there)
      const free2 = Math.max(free, (heightAt ? heightAt(k.x + k.nx * sgn * (k.half - 1.9), k.z + k.nz * sgn * (k.half - 1.9)) : k.foot + 1.5) + 2.6);
      const ktop0 = topOf(k, sgn), low = isLow(k, sgn);
      const ktop = ktop0 - (ktop0 - free2 > 1 ? 0.5 * nose : 0);
      const rows = [];
      let inset = 0.03 + 0.03 * (1 + Math.sin(k.s / 3.1 + sgn)), active = 0;
      rows.push([k.foot, inset]);
      for (const kk of K) {
        const Y = kk * 3.1 + 0.9 * Math.sin(k.s / 17 + kk + sgn) + 0.5 * Math.sin(k.s / 6.3 + 2 * kk);
        const on = Y > Math.max(free, k.foot + 4.3) && Y < ktop - 1.4;
        const y = Math.max(k.foot, Math.min(ktop, Y));
        rows.push([y, inset]);
        if (on) { inset += 0.25 + 0.22 * (1 + Math.sin(k.s / 9 + 1.7 * kk + sgn)) + 0.1 * Math.sin(k.s / 2.3 + kk); active++; }
        rows.push([y, inset]);
      }
      // an overhanging top tier (only where it is tall enough to read as a block, not a lip): it leans out past the face below
      // #391 no overhanging top tier: the face's top rolls back over a rounded shoulder into the crest (a worn edge
      // that meets the ground on top, not a lip): four rows over the last 0.9 m, stepping in 0.05 -> 0.85 m
      const lastY = rows[rows.length - 1][0];
      const y1 = Math.max(lastY, Math.min(lastY + 0.5, ktop - 0.9)), y2 = Math.max(y1, ktop - 0.45), y3 = Math.max(y2, ktop - 0.15);
      const roll = low && k.topLow !== undefined ? 1 : 0.4;
      const reach = Math.max(ground, heightAt ? heightAt(k.x + k.nx * sgn * (k.half - 0.9), k.z + k.nz * sgn * (k.half - 0.9)) : -Infinity) + 1.8;
      const rr = (y, d) => inset + Math.min(d * roll, y < reach ? 0.12 : Infinity);   // within reach it stays on the collider's face
      rows.push([y1, rr(y1, 0.05)], [y2, rr(y2, 0.22)], [y3, rr(y3, 0.5)], [ktop, rr(ktop, 0.85)]);
      // subdivide every span into 4 (the same count in every column, so the grid stays regular; flat spans collapse)
      // so the faces break into facets that the wobble shapes. #382 Spans above reach swell into rounded pillows
      // (the granite's exfoliation bulges), each casting a shadow line onto the ledge under it.
      for (let i = rows.length - 1; i > 0; i--) {
        const [y0, i0] = rows[i - 1], [y1, i1] = rows[i], n = 3;
        const bulge = y0 > free2 && y1 - y0 > 0.6 ? 0.34 * (0.5 + 0.5 * Math.sin(k.s / 3.3 + y0 * 0.7 + sgn)) * Math.min(1, (y1 - y0) / 1.5) : 0;
        for (let m = n; m >= 1; m--) rows.splice(i, 0, [y0 + ((y1 - y0) * m) / (n + 1), i0 + ((i1 - i0) * m) / (n + 1) - bulge * Math.sin((Math.PI * m) / (n + 1)), bulge * Math.sin((Math.PI * m) / (n + 1))]);
      }
      const [cf, cd] = low ? cleft(k.s, sgn) : [0, 0];
      return rows.map(([y, ins, bl = 0], ri2) => {
        const last = ri2 === rows.length - 1;
        const cut = cf * (y > free2 ? cd * Math.min(1, (y - free2) / 1.2) : 0.14) + (y > free2 ? 0.9 * nose * Math.min(1, (y - free2) / 1.5) : 0);
        const inn = Math.min(ins + cut, k.half * 0.85);
        const w = y > free ? wob(k.x, y, k.z, sgn) * Math.min(1, (y - free) / 1.2) : 0;
        const d = (k.half - inn - w) * sgn;
        const v = new THREE.Vector3(k.x + k.nx * d, last ? y + (k.topLow === undefined ? crest(k.x, k.z) : 0) : y, k.z + k.nz * d);
        v.shade = 1 - 0.5 * Math.min(1, cut / 0.9) + 0.35 * bl;   // dark in the clefts, lit on the pillows
        return v;
      });
    });
    const F = side(1), Bk = side(-1), pos = [], col = [];
    // #382 warm pink-grey or cool grey from stretch to stretch, with a broad mottle that breaks the 2 m texture repeat
    const tint = (p) => {
      const w = 0.5 + 0.5 * Math.sin(p.x / 29 + p.z / 23 + ri * 1.9) * Math.cos(p.x / 17 - p.z / 37 + ri);
      const m = 1 + 0.1 * Math.sin(p.x / 3.7 + p.y / 2.9 + p.z / 5.3) * Math.sin(p.z / 4.1 - p.y / 3.3 + p.x / 6.1);
      const sh = (p.shade ?? 1) * m;
      return [(0.86 + 0.34 * w) * sh, (0.95 + 0.06 * w) * sh, (1.07 - 0.2 * w) * sh];
    };
    const tri = (p0, p1, p2, ref) => {
      const n = new THREE.Vector3().subVectors(p1, p0).cross(new THREE.Vector3().subVectors(p2, p0));
      if (n.lengthSq() < 1e-8) return;   // collapsed (an inactive ledge)
      const vs = n.dot(ref) < 0 ? [p0, p2, p1] : [p0, p1, p2];
      for (const v of vs) { pos.push(v.x, v.y, v.z); col.push(...tint(v)); }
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
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    wallUV(g);
    byMat[ri % 3 === 1 ? 'face1' : 'face0'].push(g);
    byMat[ri % 2 ? 'lichen' : 'moss'].push(topFaces(g, 0.8, 1));
    // #382 Moss and lichen hanging over each ledge's lip and the crest, on the faces you see from below: a strip that
    // follows the face's own rows down 0.45-1.2 m, 3.5 cm out from the rock (and drawn on top of it).
    const dp = [], du = [];
    const drop = (P, j, i0, len, sgn) => {   // the points down the face from row i0 of column j, len metres (row-following)
      const pts = [{ p: P[j][i0], f: 0 }];
      let acc = 0;
      for (let i = i0; i > 0 && acc < len; i--) {
        const a = P[j][i], b = P[j][i - 1], dy = a.y - b.y;
        if (dy < 1e-4) continue;
        const t = Math.min(1, (len - acc) / dy);
        acc += dy * t;
        pts.push({ p: a.clone().lerp(b, t), f: acc / len });
      }
      while (pts.length < 4) pts.push(pts[pts.length - 1]);
      return pts.slice(0, 4).map(({ p, f }) => ({ p: p.clone().add(new THREE.Vector3(cols[j].nx * sgn * 0.035, 0, cols[j].nz * sgn * 0.035)), f }));
    };
    const strip = (P, j, i0, len, sgn) => {
      const A = drop(P, j, i0, len, sgn), B = drop(P, j + 1, i0, len, sgn);
      for (let q = 0; q < 3; q++) {
        const a0 = A[q], a1 = A[q + 1], b0 = B[q], b1 = B[q + 1];
        if (a0.p.distanceToSquared(a1.p) < 1e-8 && b0.p.distanceToSquared(b1.p) < 1e-8) continue;
        const ua = cols[j].s / 1.6, ub = cols[j + 1].s / 1.6;
        const T = [[a0, ua], [b0, ub], [b1, ub], [a0, ua], [b1, ub], [a1, ua]];
        // wind it to face out from the rock
        const n = new THREE.Vector3().subVectors(b0.p, a0.p).cross(new THREE.Vector3().subVectors(b1.p, a0.p));
        const out = new THREE.Vector3(cols[j].nx * sgn, 0, cols[j].nz * sgn);
        const order = n.dot(out) < 0 ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5];
        for (const o of order) { const [v, u] = T[o]; dp.push(v.p.x, v.p.y, v.p.z); du.push(u, 1 - v.f); }
      }
    };
    for (const [P, sgn] of [[F, 1], [Bk, -1]]) {
      if (!isLow(cols[0], sgn) && !isLow(cols[cols.length - 1], sgn)) continue;   // the high side is under the ground
      for (let j = 0; j < cols.length - 1; j++) {
        strip(P, j, R, 0.6 + 0.6 * hash(j * 5 + sgn), sgn);   // over the crest
        for (let i = 2; i < R - 1; i++) {   // over each ledge's outer lip (row i - 1 -> i: a flat step inward)
          const ledge = (Q) => Math.abs(Q[i].y - Q[i - 1].y) < 1e-4 && Q[i - 1].distanceTo(Q[i]) > 0.12;
          if (ledge(P[j]) || ledge(P[j + 1])) strip(P, j, i - 1, 0.45 + 0.5 * hash(j * 13 + i), sgn);
        }
      }
    }
    if (dp.length) {
      const d = new THREE.BufferGeometry();
      d.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3));
      d.setAttribute('uv', new THREE.Float32BufferAttribute(du, 2));
      byMat[ri % 2 ? 'drapeL' : 'drape'].push(d);
    }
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
  // #382 Talus and fallen pine at the feet (their own random stream, so the scree above stays where it was): bigger
  // angular blocks heaped against the face you walk along, and now and then a dead pine lying along the foot,
  // thin enough to step over. Only on the low side where the block says which that is (the other is under the ledge).
  const r2 = rng(seed + 382), logs = kit.instances?.has?.('fallenLog:1');
  for (const c of blocks) {
    if (c.step) continue;
    const ux = Math.cos(c.ang), uz = Math.sin(c.ang);
    for (const [nx, nz] of c.sides ? [[-c.sides.nx, -c.sides.nz]] : [[-uz, ux], [uz, -ux]]) {
      const fx = c.x + nx * c.thick / 2, fz = c.z + nz * c.thick / 2;
      for (let i = 0, m = 2 + Math.floor(r2() * 4); i < m; i++) {
        const a = (r2() - 0.5) * c.len, o = 0.1 + r2() * r2() * 2.2, x = fx + ux * a + nx * o, z = fz + uz * a + nz * o;
        if (keepOut(x, z)) continue;
        const big = r2() < 0.3;
        kit.add(big ? `boulder:${Math.floor(r2() * 2)}` : `edgeRock:${Math.floor(r2() * 3)}`, x, heightAt(x, z) - (big ? 0.25 : 0.08), z, r2() * 6.3,
          big ? 0.55 + r2() * 0.35 : 1.1 + r2() * 0.9, { x: (r2() - 0.5) * 0.4, z: (r2() - 0.5) * 0.4 });
        n++;
      }
      if (logs && r2() < 0.22) {
        const a = (r2() - 0.5) * c.len * 0.5, o = 1.1 + r2() * 0.9, x = fx + ux * a + nx * o, z = fz + uz * a + nz * o, sk = 0.7 + r2() * 0.15;
        const half = 3.5 * sk, ok = [-1, 0, 1].every((k) => !keepOut(x + ux * half * k, z + uz * half * k));
        if (ok) {
          const y0 = heightAt(x - ux * half, z - uz * half), y1 = heightAt(x + ux * half, z + uz * half), turn = r2() < 0.5 ? 0 : Math.PI;
          kit.add('fallenLog:1', x, Math.min(y0, y1, heightAt(x, z)) - 0.06, z, -c.ang + turn + (r2() - 0.5) * 0.3, [sk, 0.7, 0.7], { x: 0, z: Math.atan2((y1 - y0) * (turn ? -1 : 1), 2 * half) });
          n++;
        }
      }
    }
  }
  return n;
}
