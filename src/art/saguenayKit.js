import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, pixelMaterial, reedTexture } from './pixelTex.js';
import { ForestKit, prep, scaleUV, boxUV, topFaces } from './forestKit.js';
import { graniteTexture, mossCapTexture, birchBarkTexture, rootTexture, canopyTexture, broadLeafCard, leafLitterTexture } from './saguenayTex.js';

// #349 Saguenay rock-and-woods kit for Oro-Medonte, from the director's Saguenay National Forest renders: grey
// faceted granite boulders with bright moss on their tops, a birch rooted on a boulder with its roots draped over
// the rock into the soil, flat stone slabs for a stepped hiking path, small edge rocks, mossy rock banks that tile
// along a slope, ferns and broad-leaf understory, pale birch trunks, and red-brown leaf-litter ground.
//
// Built on ForestKit (same prototype registry, instancing and pixel materials), at L0: rough chunky shapes,
// readable silhouettes, the look bible's palette. Pieces are built at real size in metres (instance scale ~1).
//
// Every rock piece is solid: place(key, ...) queues the instance AND returns colliders that follow its shape
// (collidersFor). The shape is sliced into columns about 1.2 m across and bands 0.6 m tall (taller than the
// player's 0.36 m step, so a boulder can't be walked up band by band), and each cell gets the box of the rock
// surface inside it. The player's world is axis-aligned boxes (player.js), so a boulder becomes a stack of
// boxes that hugs its silhouette from any side and tops out at its real height: stand on it, hop onto it, walk
// around it. Flat path slabs come out as one low box you step onto.
//
//   boulder:0 1 m, boulder:1 2 m, boulder:2 3.5 m      faceted granite, moss caps
//   rootedBoulder:0                                    3 m boulder, birch growing out of it, roots over the rock
//   slab:0..2                                          flat path slabs (rounded, long, wedge), 0.2 m thick, bevelled
//   edgeRock:0..2                                      small rocks 0.25-0.45 m that line a path
//   rockBank:0..1                                      4 m mossy outcrop pieces, ends taper so they overlap in a row
//   fernClump:0, broadLeaf:0..1                        understory
//   birch:0..1                                         pale birch trunks with a leafy crown (12 m, 9 m)
//   leafLitterTexture() / litterGroundMaterial()       the red-brown ground

const TAU = Math.PI * 2;
export const COLLIDER = { cell: 1.2, band: 0.6, inset: 0.05 };
const SOLID = new Set(['granite0', 'granite1', 'granite2']);

export class SaguenayKit extends ForestKit {
  constructor(seed = 349) {
    super(seed);
    this.colliders = [];   // world boxes of everything placed with place()
  }

  buildMaterials() {
    const m = super.buildMaterials();
    const leaf = (tex, extra = {}) => new THREE.MeshLambertMaterial({ map: tex, ...(tex.userData.alpha ? { alphaTest: 0.5 } : {}), ...extra });
    Object.assign(m, {
      granite0: pixelMaterial(graniteTexture(0), { flatShading: true }),
      granite1: pixelMaterial(graniteTexture(1), { flatShading: true }),
      granite2: pixelMaterial(graniteTexture(2), { flatShading: true }),
      stoneWet: pixelMaterial(graniteTexture(1), { flatShading: true, roughness: 0.5, color: 0x9a98a8 }),   // #366 wet river stone: darker, a hard glint
      mossCap0: leaf(mossCapTexture(0), { flatShading: true }),
      mossCap1: leaf(mossCapTexture(1), { flatShading: true }),
      birchBark: pixelMaterial(birchBarkTexture(), { flatShading: true }),
      root: pixelMaterial(rootTexture(), { flatShading: true }),
      canopy0: leaf(canopyTexture(0), { flatShading: true }),
      canopy1: leaf(canopyTexture(1), { flatShading: true }),
      broad0: leaf(broadLeafCard(0), { side: THREE.DoubleSide }),
      broad1: leaf(broadLeafCard(1), { side: THREE.DoubleSide }),
      reed0: leaf(reedTexture(0), { side: THREE.DoubleSide }),
      reed1: leaf(reedTexture(1), { side: THREE.DoubleSide }),
    });
    return m;
  }

  define(key, partsByMat, opts = {}) {
    super.define(key, partsByMat, opts);
    const solid = Object.entries(partsByMat).filter(([mat, geos]) => SOLID.has(mat) && geos.length).flatMap(([, geos]) => geos);
    if (solid.length) this.protos.get(key).solid = mergeGeometries(solid.map((g) => prep(g.clone()))).attributes.position.array;
  }

  buildPrototypes() {
    super.buildPrototypes();
    const r = rng(34901);
    [1, 2, 3.5].forEach((size, v) => this.define(`boulder:${v}`, this.boulder(size, r, { aspect: [1.15, 0.8, 1][v] })));
    this.define('rootedBoulder:0', this.rootedBoulder(r));
    for (let v = 0; v < 3; v++) this.define(`slab:${v}`, this.slab(v, r));
    for (let v = 0; v < 3; v++) this.define(`edgeRock:${v}`, this.edgeRock(v, r));
    for (let v = 0; v < 2; v++) this.define(`rockBank:${v}`, this.rockBank(v, r));
    this.define('fernClump:0', this.fernClump(r), { cast: false });
    for (let v = 0; v < 2; v++) this.define(`broadLeaf:${v}`, this.broadLeaf(v, r), { cast: false });
    this.define('birch:0', this.birch(12, r));
    this.define('birch:1', this.birch(9, r, { lean: 0.06 }));
    // #350 a rock step on the trail (unit box: instance scale = [width, thickness, depth along the trail]) and reeds
    this.define('stepStone:0', this.stepStone(r));
    { let a = 383; const r383 = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };   // #383 own stream: the kit's other pieces keep their shapes
      for (let v = 0; v < 4; v++) this.define(`outcropStep:${v}`, this.outcropStep(r383)); }
    for (let v = 0; v < 2; v++) this.define(`reeds:${v}`, this.reeds(v, r), { cast: false });
    // #366 loose rocks: glacial erratics (big, rounded-angular, lichen-capped), cobbles, and smooth river stones
    for (let v = 0; v < 2; v++) this.define(`erratic:${v}`, this.erratic(v, r));
    for (let v = 0; v < 3; v++) this.define(`cobble:${v}`, { granite0: [this.lump([0.16, 0.22, 0.3][v], r, { aspect: 1.1 + v * 0.1, height: 0.6, detail: 0, cuts: 2, rough: 0.12 })] }, { cast: false });
    for (let v = 0; v < 2; v++) this.define(`riverStone:${v}`, this.riverStone(v, r), { cast: false });
  }

  /** Unit step stone: a slightly irregular slab block 1 x 1 x 1 (base at y 0), top flat, front edge chamfered. */
  stepStone(r) {
    const shape = new THREE.Shape();
    const c = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, y]) => [x * (0.92 + r() * 0.08), y * (0.94 + r() * 0.06)]);
    shape.moveTo(...c[0]); for (const p of c.slice(1)) shape.lineTo(...p); shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 1 });
    g.rotateX(-Math.PI / 2);   // extrusion up: y 0 .. 1
    g.translate(0, 0.05, 0);
    g.computeVertexNormals();
    boxUV(g, 1);
    return { granite2: [g] };
  }

  /** #383 An outcrop step: the step stone's footprint as a ragged 7-9 sided rock (corners knocked off, edges bowed in
   *  and out), so a run of them reads as rock breaking through the trail, not a laid stair. Same unit box as stepStone
   *  (x, z -0.5..0.5 give or take 0.08, y 0..1), so it can stand in for it over the same colliders. */
  outcropStep(r) {
    const n = 7 + Math.floor(r() * 3), shape = new THREE.Shape();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.5, c = Math.cos(a), sn = Math.sin(a);
      const k = 0.5 / Math.max(Math.abs(c), Math.abs(sn));   // on the unit square...
      const rad = k * (0.78 + r() * 0.3);                    // ...pulled in or pushed out
      const x = c * rad, y = sn * rad;
      i ? shape.lineTo(x, y) : shape.moveTo(x, y);
    }
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 1 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0.05, 0);
    g.computeVertexNormals();
    boxUV(g, 1);
    return { granite2: [g] };
  }

  /** A reed clump: crossed cards about 1.3 m tall. */
  reeds(v, r) {
    const cards = [];
    for (let i = 0; i < 4; i++) {
      const wd = 0.9 + r() * 0.5, ht = 1.1 + r() * 0.5;
      const c = new THREE.PlaneGeometry(wd, ht); c.translate((r() - 0.5) * 0.4, ht / 2 - 0.05, 0); c.rotateY((i / 4) * Math.PI + r() * 0.3);
      cards.push(c);
    }
    return { [`reed${v}`]: cards };
  }

  // --- pieces ------------------------------------------------------------------------------

  /** Faceted granite lump `size` metres across: a jittered icosahedron with flat cuts, sat on y = 0 (sunk 8%). */
  lump(size, r, { aspect = 1, height = 0.75, detail = 1, cuts = 7, rough = 0.16 } = {}) {
    const g = new THREE.IcosahedronGeometry(0.5, detail);
    const pos = g.attributes.position, seen = new Map();
    for (let k = 0; k < pos.count; k++) {   // shared-vertex jitter keeps the facets closed
      const key = `${pos.getX(k).toFixed(3)},${pos.getY(k).toFixed(3)},${pos.getZ(k).toFixed(3)}`;
      if (!seen.has(key)) seen.set(key, 1 + (r() - 0.5) * 2 * rough);
      const d = seen.get(key);
      pos.setXYZ(k, pos.getX(k) * d, pos.getY(k) * d, pos.getZ(k) * d);
    }
    // Flat cuts: push everything past a random plane back onto it, so the lump reads as split granite.
    const v = new THREE.Vector3();
    for (let c = 0; c < cuts; c++) {
      const n = new THREE.Vector3(r() - 0.5, c === 0 ? 1.4 : r() * 1.2 - 0.3, r() - 0.5).normalize();   // the first cut flattens the top
      const k = 0.36 + r() * 0.08;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const over = v.dot(n) - k;
        if (over > 0) { v.addScaledVector(n, -over); pos.setXYZ(i, v.x, v.y, v.z); }
      }
    }
    g.scale(size * aspect, size * height, size / aspect);
    let minY = Infinity;
    for (let i = 0; i < pos.count; i++) minY = Math.min(minY, pos.getY(i));
    g.translate(0, -minY - size * height * 0.08, 0);
    g.computeVertexNormals();
    boxUV(g, 1);   // 32 px tile = 1 m: 32 texels/m
    return g;
  }

  boulder(size, r, opts = {}) {
    const g = this.lump(size, r, { ...opts, detail: size < 1.5 ? 0 : 1, cuts: size < 1.5 ? 4 : 8 });
    return { granite0: [g], [`mossCap${size > 2 ? 0 : 1}`]: [topFaces(g, size > 2 ? 0.55 : 0.7, 1.012)] };
  }

  rootedBoulder(r) {
    const rock = this.lump(3.4, r, { aspect: 1.3, height: 0.62, cuts: 9 });
    const top = surfaceY(rock, 0.25, 0.1) ?? 1.8;
    const parts = { granite0: [rock], mossCap0: [topFaces(rock, 0.6, 1.012)], birchBark: [], root: [], canopy1: [] };
    // The birch: trunk out of the rock's top, a little off-centre and leaning.
    const base = new THREE.Vector3(0.25, top - 0.15, 0.1);
    this.birchInto(parts, base, 7.5, r, { lean: 0.08, radius: 0.16 });
    // Roots: 6 thick roots from the trunk foot, over the rock's surface and down into the soil beyond it.
    // Each root hugs the rock: it runs out over the top, then down the rock's outline on its side (a horizontal ray
    // in toward the trunk at each height finds the face, undercut or not), and on into the soil beyond the foot.
    // Uneven: most roots spill down the front and one side, one short root stops halfway, like a tree that seeded on
    // the rock and sent its roots down wherever the soil was nearest.
    const AZ = [0.2, 0.9, 1.6, 2.6, 4.4, 5.3];
    for (let i = 0; i < AZ.length; i++) {
      const az = AZ[i] + (r() - 0.5) * 0.35, dx = Math.cos(az), dz = Math.sin(az), stop = i === 3 ? 7 : 14;
      const pts = [base.clone().add(new THREE.Vector3(0, 0.3, 0))];
      for (let k = 1; k <= stop; k++) {
        const y = base.y - (k / 14) * (base.y + 0.1);
        const d = faceDist(rock, base, dx, dz, y);
        if (d === null) continue;
        pts.push(new THREE.Vector3(base.x + dx * (d + 0.06), y, base.z + dz * (d + 0.06)));
      }
      const last = pts[pts.length - 1];
      if (stop === 14) pts.push(new THREE.Vector3(last.x + dx * 0.6, -0.12, last.z + dz * 0.6));
      parts.root.push(taperedTube(pts, (stop === 14 ? 0.2 : 0.13) + r() * 0.06, 0.05, 6));
    }
    return parts;
  }

  /** A birch: pale tapered trunk with dark stubs and a crown of faceted leaf clumps on the top third. */
  birchInto(parts, base, h, r, { lean = 0.03, radius = 0.17 } = {}) {
    const dir = r() * TAU, tip = new THREE.Vector3(base.x + Math.cos(dir) * lean * h, base.y + h, base.z + Math.sin(dir) * lean * h);
    const trunk = new THREE.CylinderGeometry(radius * 0.35, radius, h, 7, 6, true);
    trunk.translate(0, h / 2, 0);
    const p = trunk.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) / h; p.setX(i, p.getX(i) + (tip.x - base.x) * t * t + base.x); p.setZ(i, p.getZ(i) + (tip.z - base.z) * t * t + base.z); p.setY(i, p.getY(i) + base.y); }
    trunk.computeVertexNormals();
    scaleUV(trunk, 2 * radius * Math.PI, h);   // 16 x 32 tile ~ 0.5 m x 1 m
    parts.birchBark.push(trunk);
    // Crown: 5-7 lumpy clumps on short limbs around the top third, so the canopy is layered, not one ball.
    const n = 8 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const t = 0.6 + r() * 0.4, az = r() * TAU, out = 0.4 + r() * 1.1;
      const at = new THREE.Vector3(base.x + (tip.x - base.x) * t * t + Math.cos(az) * out, base.y + h * t, base.z + (tip.z - base.z) * t * t + Math.sin(az) * out);
      const s = 0.9 + r() * 0.7;
      const c = new THREE.IcosahedronGeometry(1, 1);
      const cp = c.attributes.position;
      const sx = s * (0.9 + r() * 0.3), sz = s * (0.9 + r() * 0.3);
      for (let k = 0; k < cp.count; k++) cp.setXYZ(k, cp.getX(k) * sx, cp.getY(k) * s * 0.8, cp.getZ(k) * sz);
      c.translate(at.x, at.y, at.z); c.computeVertexNormals(); boxUV(c, 0.5);
      parts.canopy1.push(c);
      const limb = new THREE.CylinderGeometry(0.03, 0.06, out, 4, 1, true);
      limb.translate(0, out / 2, 0); limb.rotateZ(-Math.PI / 2 + 0.4); limb.rotateY(-az);
      limb.translate(base.x + (tip.x - base.x) * t * t, base.y + h * t - 0.3, base.z + (tip.z - base.z) * t * t);
      parts.birchBark.push(limb);
    }
    // Dead lower stubs: dark, short.
    for (let i = 0; i < 4; i++) {
      const y = base.y + h * (0.25 + r() * 0.3), len = 0.3 + r() * 0.3;
      const s = new THREE.CylinderGeometry(0.015, 0.04, len, 4, 1, true);
      s.translate(0, len / 2, 0); s.rotateZ(-(1.0 + r() * 0.5)); s.rotateY(r() * TAU); s.translate(base.x, y, base.z);
      parts.root.push(s);
    }
  }

  birch(h, r, { lean = 0.03 } = {}) {
    const parts = { birchBark: [], root: [], canopy1: [] };
    this.birchInto(parts, new THREE.Vector3(0, -0.1, 0), h, r, { lean, radius: 0.15 + h * 0.006 });
    return parts;
  }

  /** Flat path slab: an irregular 6-8 sided stone, 0.2 m proud of the ground, top flat, edges chamfered. */
  slab(v, r) {
    const [rx, rz, sides] = [[0.6, 0.5, 7], [0.85, 0.42, 6], [0.62, 0.55, 5]][v];
    const shape = new THREE.Shape();
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU + (r() - 0.5) * 0.4;
      let rad = 0.82 + r() * 0.2;
      if (v === 2 && i === 0) rad = 1.15;   // the wedge's point
      const x = Math.cos(a) * rx * rad, y = Math.sin(a) * rz * rad;
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
    g.rotateX(-Math.PI / 2);   // shape plane -> ground, extrusion -> up
    g.translate(0, 0.0, 0);
    let minY = Infinity; const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) minY = Math.min(minY, p.getY(i));
    g.translate(0, -minY - 0.06, 0);   // 0.2 m proud of the soil, the rest sunk
    // A slight tilt so a row of slabs reads hand-laid.
    g.rotateZ((r() - 0.5) * 0.05); g.rotateX((r() - 0.5) * 0.05);
    g.computeVertexNormals();
    boxUV(g, 1);
    return { granite2: [g] };
  }

  /** #366 A glacial erratic: a lone big rounded-angular boulder (3-4.5 m), worn smooth on top, lichen and moss capped. */
  erratic(v, r) {
    const size = [3, 4.4][v];
    const g = this.lump(size, r, { aspect: [1.25, 1.1][v], height: [0.72, 0.62][v], detail: 1, cuts: 5, rough: 0.1 });
    return { granite1: [g], [`mossCap${v}`]: [topFaces(g, 0.6, 1.01)] };
  }

  /** #366 A river stone: a smooth, flattened pebble 0.3-0.5 m across (dark wet granite), for creek beds and banks. */
  riverStone(v, r) {
    const g = new THREE.IcosahedronGeometry(0.5, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.95 + r() * 0.1), p.getY(i), p.getZ(i) * (0.95 + r() * 0.1));
    g.scale([0.42, 0.5][v], [0.16, 0.2][v], [0.3, 0.34][v]);
    g.translate(0, 0.03, 0);
    g.computeVertexNormals();
    boxUV(g, 1);
    return { stoneWet: [g] };
  }

  edgeRock(v, r) {
    const size = [0.28, 0.38, 0.45][v];
    const g = this.lump(size, r, { aspect: 1 + v * 0.15, height: 0.7 + 0.1 * v, detail: 0, cuts: 3, rough: 0.2 });
    return { granite0: [g] };
  }

  /** Mossy outcrop, 4 m along x: three granite lumps stepping up, ends low so pieces overlap in a row along a slope. */
  rockBank(v, r) {
    const rocks = [];
    const spec = v === 0
      ? [[-1.5, 1.6, 0.55], [0, 2.4, 0.7], [1.5, 1.8, 0.6]]
      : [[-1.4, 2.0, 0.8], [0.1, 2.6, 0.95], [1.5, 1.5, 0.55]];   // v1 taller: a 2.3 m face with a ledge
    for (const [x, size, ht] of spec) {
      const g = this.lump(size, r, { aspect: 1.25, height: ht, cuts: 7 });
      g.translate(x, 0, (r() - 0.5) * 0.4);
      rocks.push(g);
    }
    const mat = v ? 'granite1' : 'granite0';
    return { [mat]: rocks, mossCap0: rocks.map((g) => topFaces(g, 0.5, 1.008)) };
  }

  fernClump(r) {
    const crowns = [];
    for (let c = 0; c < 3; c++) {
      const { fern0 } = this.fern(c === 2 ? 1 : 0);
      const ox = (r() - 0.5) * 0.9, oz = (r() - 0.5) * 0.9, s = 0.7 + r() * 0.4;
      for (const g of fern0 ?? []) { g.scale(s, s, s); g.translate(ox, 0, oz); crowns.push(g); }
    }
    return { fern0: crowns };
  }

  /** Broad-leaf understory: 5 leaf cards in a fan, tilted out, about 0.7 m tall. */
  broadLeaf(v, r) {
    const cards = [];
    for (let i = 0; i < 5; i++) {
      const h = 0.6 + r() * 0.25, c = new THREE.PlaneGeometry(h, h);
      c.translate(0, h / 2, 0);
      c.rotateX(-0.25 - r() * 0.35);
      c.rotateY((i / 5) * TAU + r() * 0.4);
      cards.push(c);
    }
    return { [`broad${v}`]: cards };
  }

  // --- placement and colliders ------------------------------------------------------------

  /** Queue an instance (like add) and, for rock pieces, keep its colliders in this.colliders. Returns the boxes. */
  place(key, x, y, z, rotY = 0, s = 1, tilt = null) {
    this.add(key, x, y, z, rotY, s, tilt);
    const boxes = this.collidersFor(key, x, y, z, rotY, s, tilt);
    this.colliders.push(...boxes);
    return boxes;
  }

  /** World collider boxes for one placement of `key` (empty for plants). See the header for the slicing. */
  collidersFor(key, x, y, z, rotY = 0, s = 1, tilt = null, cfg = COLLIDER) {
    const proto = this.protos.get(key);
    if (!proto?.solid) return [];
    const sc = Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt?.x ?? 0, rotY, tilt?.z ?? 0, 'YXZ')), sc);
    return sliceColliders(proto.solid, m, cfg);
  }
}

/** Leaf-litter ground material (tiles 1 m per repeat; set texture repeat to the plane's size in metres). */
export function litterGroundMaterial(size = 1) {
  const t = leafLitterTexture().clone();
  t.repeat.set(size, size); t.needsUpdate = true;
  return pixelMaterial(t, { roughness: 1 });
}

// --- helpers -------------------------------------------------------------------------------

/** Highest point of `g`'s surface straight below (x, z), or null off the rock. */
export function surfaceY(g, x, z) {
  const pos = g.attributes.position, ray = new THREE.Ray(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), hit = new THREE.Vector3();
  let best = null;
  const idx = g.index;
  const n = idx ? idx.count : pos.count;
  for (let i = 0; i < n; i += 3) {
    const [ia, ib, ic] = idx ? [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] : [i, i + 1, i + 2];
    a.fromBufferAttribute(pos, ia); b.fromBufferAttribute(pos, ib); c.fromBufferAttribute(pos, ic);
    if (ray.intersectTriangle(a, b, c, false, hit) && (best === null || hit.y > best)) best = hit.y;
  }
  return best;
}

/** Distance out from (base.x, base.z) along (dx, dz) to the rock's outer face at height y (null if none). */
function faceDist(g, base, dx, dz, y) {
  const pos = g.attributes.position, far = 20;
  const ray = new THREE.Ray(new THREE.Vector3(base.x + dx * far, y, base.z + dz * far), new THREE.Vector3(-dx, 0, -dz));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), hit = new THREE.Vector3();
  let best = null;
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
    if (ray.intersectTriangle(a, b, c, false, hit)) { const d = far - hit.distanceTo(ray.origin); if (best === null || d > best) best = d; }
  }
  return best;
}

/** A tube along pts whose radius tapers from r0 to r1, `sides` facets round. */
function taperedTube(pts, r0, r1, sides) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const segs = pts.length * 2;
  const g = new THREE.TubeGeometry(curve, segs, 1, sides, false);
  const p = g.attributes.position, frames = curve.computeFrenetFrames(segs, false);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, rad = r0 + (r1 - r0) * t, c = curve.getPointAt(t);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      p.setXYZ(k, c.x + (p.getX(k) - c.x) * rad, c.y + (p.getY(k) - c.y) * rad, c.z + (p.getZ(k) - c.z) * rad);
    }
  }
  void frames;
  g.computeVertexNormals();
  scaleUV(g, 4, 1);
  return g;
}

const PLANES = [['x', 1], ['x', -1], ['y', 1], ['y', -1], ['z', 1], ['z', -1]];
function clipPoly(poly, axis, sign, k) {   // keep the side where sign * (p[axis] - k) >= 0
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const da = sign * (a[axis] - k), db = sign * (b[axis] - k);
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }); }
  }
  return out;
}

/**
 * Slice the world-space surface (triangle soup `pos` under matrix m) into columns of ~cfg.cell metres and bands of
 * cfg.band metres; each cell's box is the exact bounds of the surface inside it (Sutherland-Hodgman clip). Bands a
 * column's surface skips (inside the rock) take the bounds of the band above or below, so columns are solid from
 * the rock's foot to its top. Boxes are inset by cfg.inset on x and z; same-footprint boxes in a column merge.
 */
export function sliceColliders(pos, m, cfg = COLLIDER) {
  const v = new THREE.Vector3(), W = [];
  const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (let i = 0; i < pos.length; i += 3) { v.set(pos[i], pos[i + 1], pos[i + 2]).applyMatrix4(m); W.push({ x: v.x, y: v.y, z: v.z }); lo.min(v); hi.max(v); }
  const nx = Math.max(1, Math.round((hi.x - lo.x) / cfg.cell)), nz = Math.max(1, Math.round((hi.z - lo.z) / cfg.cell));
  const nb = Math.max(1, Math.floor((hi.y - lo.y) / cfg.band));
  const cx = (hi.x - lo.x) / nx, cz = (hi.z - lo.z) / nz, cb = (hi.y - lo.y) / nb;
  const cells = new Map();   // "i,j,b" -> {min,max}
  for (let t = 0; t < W.length; t += 3) {
    const tri = [W[t], W[t + 1], W[t + 2]];
    const ix0 = Math.max(0, Math.floor((Math.min(tri[0].x, tri[1].x, tri[2].x) - lo.x) / cx)), ix1 = Math.min(nx - 1, Math.floor((Math.max(tri[0].x, tri[1].x, tri[2].x) - lo.x) / cx));
    const iz0 = Math.max(0, Math.floor((Math.min(tri[0].z, tri[1].z, tri[2].z) - lo.z) / cz)), iz1 = Math.min(nz - 1, Math.floor((Math.max(tri[0].z, tri[1].z, tri[2].z) - lo.z) / cz));
    const ib0 = Math.max(0, Math.floor((Math.min(tri[0].y, tri[1].y, tri[2].y) - lo.y) / cb)), ib1 = Math.min(nb - 1, Math.floor((Math.max(tri[0].y, tri[1].y, tri[2].y) - lo.y) / cb));
    for (let i = ix0; i <= ix1; i++) for (let j = iz0; j <= iz1; j++) for (let b = ib0; b <= ib1; b++) {
      const bounds = { x: [lo.x + i * cx, lo.x + (i + 1) * cx], y: [lo.y + b * cb, lo.y + (b + 1) * cb], z: [lo.z + j * cz, lo.z + (j + 1) * cz] };
      let poly = tri;
      for (const [axis, sign] of PLANES) { poly = clipPoly(poly, axis, sign, bounds[axis][sign > 0 ? 0 : 1]); if (!poly.length) break; }
      if (poly.length < 3) continue;
      const key = `${i},${j},${b}`;
      let c = cells.get(key);
      if (!c) cells.set(key, (c = { min: new THREE.Vector3(Infinity, Infinity, Infinity), max: new THREE.Vector3(-Infinity, -Infinity, -Infinity) }));
      for (const p of poly) { c.min.min(v.set(p.x, p.y, p.z)); c.max.max(v); }
    }
  }
  const boxes = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const col = [];
    for (let b = 0; b < nb; b++) col.push(cells.get(`${i},${j},${b}`) ?? null);
    const filled = col.map((c, b) => (c ? b : -1)).filter((b) => b >= 0);
    if (!filled.length) continue;
    const bTop = filled[filled.length - 1], bBot = filled[0];
    const colMinY = col[bBot].min.y, colMaxY = col[bTop].max.y;
    if (colMaxY - colMinY < 0.05) continue;   // a sliver
    let run = null;
    for (let b = bBot; b <= bTop; b++) {
      // An empty band inside the column takes the footprint of its nearest filled neighbours (union).
      let c = col[b];
      if (!c) {
        const up = col.slice(b + 1).find(Boolean), dn = col.slice(0, b).reverse().find(Boolean);
        c = { min: up.min.clone().min(dn.min), max: up.max.clone().max(dn.max) };
      }
      // Inset only the faces on the rock's outside; a face on a cell boundary meets the next column with no seam.
      const x0 = lo.x + i * cx, x1 = x0 + cx, z0 = lo.z + j * cz, z1 = z0 + cz, e = 1e-6;
      const box = new THREE.Box3(
        new THREE.Vector3(c.min.x + (c.min.x > x0 + e ? cfg.inset : 0), b === bBot ? colMinY : lo.y + b * cb, c.min.z + (c.min.z > z0 + e ? cfg.inset : 0)),
        new THREE.Vector3(c.max.x - (c.max.x < x1 - e ? cfg.inset : 0), b === bTop ? colMaxY : lo.y + (b + 1) * cb, c.max.z - (c.max.z < z1 - e ? cfg.inset : 0)));
      if (box.max.x <= box.min.x || box.max.z <= box.min.z) continue;
      if (run && Math.abs(run.min.x - box.min.x) < 0.1 && Math.abs(run.max.x - box.max.x) < 0.1 && Math.abs(run.min.z - box.min.z) < 0.1 && Math.abs(run.max.z - box.max.z) < 0.1) {
        run.max.y = box.max.y;   // same footprint: grow the box below instead of stacking a new one
        run.min.x = Math.max(run.min.x, box.min.x); run.max.x = Math.min(run.max.x, box.max.x);
        run.min.z = Math.max(run.min.z, box.min.z); run.max.z = Math.min(run.max.z, box.max.z);
        continue;
      }
      run = box; boxes.push(box);
    }
  }
  return boxes;
}

/** World boxes as one wireframe (the lookdev and gym collider toggle). */
export function boxLines(boxes, color = 0xf0b040) {
  const pts = [];
  for (const b of boxes) {
    const [x0, y0, z0, x1, y1, z1] = [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z];
    const c = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4];
      pts.push(ax, y0, az, bx, y0, bz, ax, y1, az, bx, y1, bz, ax, y0, az, ax, y1, az);
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, fog: false, toneMapped: false, depthTest: false, transparent: true }));
  lines.name = 'colliders'; lines.renderOrder = 11;
  return lines;
}
