import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pixelTexture } from '../art/pixelTex.js';
import { tunnelMaterials, paintBrick, BRICK_RAMP, TUNNEL_PALETTE as P } from './tunnelMaterials.js';
import { timberTexture } from './heroProps.js';

// The rubble kit (#240): one believable collapse, built from what the tunnel is made of. Low-poly pieces with
// pixel textures from the tunnel look kit (32 texels per metre, the wall's brick ramp):
//   vault slab    a curved piece of the fallen brick vault, two rings (23 cm) thick, broken ends; the
//                 vault's own brick on its underside
//   brick clump   broken brickwork still held together by its lime mortar: a chipped block, coursed brick
//                 on every face, mortar smeared over the breaks
//   brick         a loose single brick (23 x 7.5 x 11 cm), or half of one
//   grit          crumbs of brick and mortar, a few centimetres
//   heap          the body of the pile under it all: packed brick rubble and dust, so nothing sees through
//   dust          a pale skirt of brick-and-mortar dust spread round the foot of the pile
//   timber        a square shoring beam with splintered ends (snapped ones in two)
//   pipe          a bent iron pipe torn from its bracket, a flange on the end
// Concrete appears only where the walls are concrete: buildRubblePile({ walls: 'concrete' }) swaps the
// clumps' brick for the kerb's concrete. Brick walls (the entrance stair) get brick only.

const BRICK_DARK = 0.8;   // the walls' TUNNEL_DARK, so fallen brick matches the brick it fell from

/** Brickwork for clumps, 64 x 64 texels (2 m): English bond, spalled, mortar smeared over the breaks. */
export function clumpTexture() {
  return pixelTexture('t240-clump', 64, 64, (g, px, r, w, h) => {
    paintBrick(px, r, w, h, { course0: 6, base: 0.56, spread: 0.2, spall: 5 });
    // Mortar smears: blocky lime patches where the bricks above tore away (the clump's broken faces).
    for (let i = 0; i < 9; i++) {
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h), rw = 2 + Math.floor(r() * 4), rh = 1 + Math.floor(r() * 2);
      for (let dy = -rh; dy <= rh; dy++) for (let dx = -rw; dx <= rw; dx++) if (r() < 0.8) px(cx + dx, cy + dy, dy === -rh ? P.mortar[3] : P.mortar[2]);
    }
    // Brick dust settled in the joints.
    for (let i = 0; i < 40; i++) px(Math.floor(r() * w), Math.floor(r() * h), '#4e4038');
  }, { seed: 2402 });
}

/** One brick's face, 16 x 8 (every face of the box gets it): a lit top edge, a darker end, a chip, mortar crumbs. */
export function looseBrickTexture() {
  return pixelTexture('t240-brick', 16, 8, (g, px, r, w, h) => {
    const B = BRICK_RAMP;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let i = y === 0 ? 5 : y === h - 1 ? 2 : x >= w - 2 ? 2 : 3 + ((x * 7 + y * 3) % 11 === 0 ? 1 : 0);
      px(x, y, i === 5 && x < 3 ? '#a04a30' : B[i]);
    }
    for (const [x, y] of [[w - 1, 0], [w - 2, 0], [w - 1, 1]]) px(x, y, B[1]);       // a chipped corner
    for (let i = 0; i < 6; i++) px(Math.floor(r() * w), h - 1 - Math.floor(r() * 2), r() < 0.5 ? P.mortar[2] : P.mortar[3]);   // old mortar stuck on
    px(5, 4, B[1]); px(6, 4, B[2]);                                                   // a frog dent
  }, { seed: 2403 });
}

/** Brick-and-mortar dust, 64 x 64 with alpha (2 m): dense in the middle, thinning in Bayer steps to nothing. */
export function dustTexture() {
  return pixelTexture('t240-dust', 64, 64, (g, px, r, w, h) => {
    g.clearRect(0, 0, w, h);
    const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const DUST = ['#3a2e2a', '#4e4038', '#5e5048', '#6e6056'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot((x + 0.5 - w / 2) / (w / 2), (y + 0.5 - h / 2) / (h / 2)) + (r() - 0.5) * 0.12;
      const cover = 1 - d;                                                             // 1 at the centre, 0 at the rim
      if ((BAY[(x & 3) + (y & 3) * 4] + 0.5) / 16 > cover * 1.6) continue;
      px(x, y, DUST[Math.min(3, Math.floor((cover + r() * 0.3) * 3))]);
    }
  }, { seed: 2404, alpha: true });
}

// ---- geometry helpers ------------------------------------------------------------------------------
const hash = (x, y, z, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.3) * 43758.5453; return v - Math.floor(v); };

/** World-scale box-projected UVs on flat faces: each triangle takes the two axes its normal is least along.
 *  metres: how many metres one texture tile covers. Returns a non-indexed geometry with flat normals. */
function boxUV(geo, metres) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.subVectors(c, b).cross(a.clone().sub(b)).normalize();
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (let k = 0; k < 3; k++) {
      const v = [a, b, c][k];
      const [u, w] = ay >= ax && ay >= az ? [v.x, v.z] : ax >= az ? [v.z, v.y] : [v.x, v.y];   // brick courses run along y on the sides
      uv[(i + k) * 2] = u / metres; uv[(i + k) * 2 + 1] = w / metres;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Move every distinct corner of a geometry by f(position), the same for all copies of it (keeps it closed). */
function warp(geo, f) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v); p.setXYZ(i, v.x, v.y, v.z); }
  return geo;
}

/** A broken brick clump: a chipped block of brickwork, w x h x d metres. */
export function clumpGeometry(w, h, d, seed = 1) {
  const g = new THREE.BoxGeometry(w, h, d, 2, 1, 2);
  warp(g, (v) => {
    const k = (x) => Math.round(x * 1000);
    const hx = hash(k(v.x), k(v.y), k(v.z), seed), hy = hash(k(v.y), k(v.z), k(v.x), seed + 1), hz = hash(k(v.z), k(v.x), k(v.y), seed + 2);
    const corner = Math.abs(v.x) > w * 0.45 && Math.abs(v.z) > d * 0.45;
    v.x += (hx - 0.5) * w * 0.22; v.y += (hy - 0.5) * h * (v.y > 0 ? 0.5 : 0.15); v.z += (hz - 0.5) * d * 0.22;
    if (corner && v.y > 0 && hx > 0.4) { v.x *= 0.7; v.z *= 0.7; v.y -= h * 0.3; }              // broken-off top corners
  });
  return boxUV(g, 2);
}

/** A piece of the fallen vault: an arc of the barrel `span` radians long, `width` m across, two rings thick. */
export function vaultSlabGeometry(span = 0.5, width = 1.2, seed = 1) {
  const R = 2.9, T = 0.23, seg = 4;
  const g = new THREE.BoxGeometry(1, 1, 1, seg, 1, 2);
  warp(g, (v) => {
    const k = (x) => Math.round(x * 1000);
    const a = v.x * span, rr = R + (v.y + 0.5) * T;
    // Broken ends: the arc's two ends and its two edges are ragged, not sawn.
    const jag = (hash(k(v.x), k(v.z), 3, seed) - 0.5);
    const endJ = Math.abs(v.x) > 0.49 ? jag * 0.16 : 0, edgeJ = Math.abs(v.z) > 0.49 ? jag * 0.22 : 0;
    const aa = a + endJ;
    v.set(Math.sin(aa) * rr, Math.cos(aa) * rr - R - T / 2, v.z * width + edgeJ);
  });
  return boxUV(g, 2);
}

/** A square shoring beam, 15 cm, len m long along y, splinters on its ends (merged in). */
function timberGeometry(len, { snapTop = false, seed = 1 } = {}) {
  const parts = [];
  const beam = new THREE.BoxGeometry(0.15, len, 0.15);
  const uv = beam.attributes.uv;
  // The texture's grain runs along u; the box's long faces map y to v, so turn u and v round.
  for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), vv = uv.getY(i); uv.setXY(i, vv * len / 0.5, u); }
  parts.push(beam.toNonIndexed());
  const tips = snapTop ? [1] : [];
  for (const s of tips) {
    for (let j = 0; j < 3; j++) {                                                     // a snapped end: three splinters
      const c = new THREE.ConeGeometry(0.035 + j * 0.012, 0.16 + hash(j, seed, 1, 2) * 0.14, 3);
      c.translate((j - 1) * 0.045, s * (len / 2) + 0.06, (hash(j, seed, 2, 3) - 0.5) * 0.06);
      parts.push(c.toNonIndexed());
    }
  }
  const g = mergeGeometries(parts.map((p) => { p.deleteAttribute('normal'); if (!p.attributes.uv) p.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.attributes.position.count * 2), 2)); return p; }));
  g.computeVertexNormals();
  return g;
}

/** The bent pipe: a 10 cm iron pipe kinked down hard, torn off at one end, a flange at the other. */
function pipeGeometry() {
  const pts = [[0, 0, 0], [0.55, 0.02, 0], [0.95, 0.0, 0.04], [1.12, -0.2, 0.08], [1.18, -0.6, 0.1], [1.22, -0.95, 0.06]].map((p) => new THREE.Vector3(...p));
  const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.2), 12, 0.05, 6, false);
  const flange = new THREE.CylinderGeometry(0.085, 0.085, 0.03, 8); flange.rotateZ(Math.PI / 2); flange.translate(0.015, 0, 0);
  const t = tube.toNonIndexed(), f = flange.toNonIndexed();
  const uv = t.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.2, uv.getY(i) * 0.3);
  const g = mergeGeometries([t, f].map((p) => { p.deleteAttribute('normal'); return p; }));
  g.computeVertexNormals();
  return g;
}

// ---- materials ---------------------------------------------------------------------------------------
let mats = null;
function kitMaterials() {
  if (mats) return mats;
  const M = tunnelMaterials();
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, flatShading: true, ...o });
  mats = {
    clump: std({ map: clumpTexture() }),
    concrete: std({ map: M.kerb.map, color: '#d0d0d0' }),
    vault: std({ map: M.vault.map }),
    brick: std({ map: looseBrickTexture() }),
    heap: std({ map: M.rubble.map, roughness: 1 }),
    grit: std({ map: M.rubble.map, roughness: 1 }),
    dust: new THREE.MeshStandardMaterial({ map: dustTexture(), roughness: 1, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    timber: std({ map: timberTexture() }),
    pipe: std({ map: M.rust.map, roughness: 0.7 }),
  };
  for (const k of ['clump', 'brick', 'grit']) mats[k].color.multiplyScalar(BRICK_DARK);
  mats.heap.color.multiplyScalar(0.5);   // the packed body sits back, under and between the pieces
  return mats;
}

const shadowed = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

/** Each kit piece on its own (for the kit sheet and lookdev): [{ name, object }]. */
export function rubbleKitPieces() {
  const K = kitMaterials(), mesh = (g, m) => shadowed(new THREE.Mesh(g, m));
  const brick = new THREE.BoxGeometry(0.23, 0.075, 0.11), half = new THREE.BoxGeometry(0.115, 0.075, 0.11);
  const grit = new THREE.Group();
  for (let i = 0; i < 9; i++) { const m = mesh(new THREE.DodecahedronGeometry(0.03 + hash(i, 1, 2, 3) * 0.03, 0), K.grit); m.position.set((i % 3 - 1) * 0.12, 0, (Math.floor(i / 3) - 1) * 0.12); m.rotation.set(i, i * 2, i * 3); grit.add(m); }
  const dust = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), K.dust); dust.rotation.x = -Math.PI / 2;
  const snapped = new THREE.Group();
  const a = mesh(timberGeometry(1.4, { snapTop: true, seed: 3 }), K.timber); a.position.set(-0.12, 0, 0); a.rotation.z = 0.12;
  const b = mesh(timberGeometry(1.0, { snapTop: true, seed: 4 }), K.timber); b.position.set(0.2, -0.2, 0); b.rotation.z = Math.PI - 0.3;
  snapped.add(a, b);
  return [
    { name: 'vault slab (large)', object: mesh(vaultSlabGeometry(0.55, 1.3, 1), K.vault) },
    { name: 'vault slab (small)', object: mesh(vaultSlabGeometry(0.32, 0.8, 2), K.vault) },
    { name: 'brick clump (large)', object: mesh(clumpGeometry(0.7, 0.45, 0.5, 3), K.clump) },
    { name: 'brick clump (medium)', object: mesh(clumpGeometry(0.45, 0.3, 0.35, 4), K.clump) },
    { name: 'brick clump (small)', object: mesh(clumpGeometry(0.28, 0.2, 0.24, 5), K.clump) },
    { name: 'brick', object: mesh(brick, K.brick) },
    { name: 'half brick', object: mesh(half, K.brick) },
    { name: 'grit', object: grit },
    { name: 'dust skirt', object: dust },
    { name: 'shoring timber', object: mesh(timberGeometry(2.2, { seed: 1 }), K.timber) },
    { name: 'snapped timber', object: snapped },
    { name: 'bent pipe', object: mesh(pipeGeometry(), K.pipe) },
  ];
}

/**
 * The collapse as one pile, centred on a cell's floor (local origin), facing +z (the open side). It fills
 * the cell to the vault at the back (-z) and slumps forward at about 40 degrees, spilling `spill` m past the
 * cell's front edge. Big slabs and clumps sit high, smaller clumps lower, loose bricks and grit at the foot.
 */
export function buildRubblePile({ cell = 4, ceiling = 3.2, spill = 0.6, walls = 'brick', seed = 2401 } = {}) {
  const K = kitMaterials(), g = new THREE.Group(); g.name = 'rubble:pile';
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const half = cell / 2, front = half + spill, back = -half, slope = Math.tan(THREE.MathUtils.degToRad(40));
  const crest = back + 0.6;                                                            // where the slope starts down
  /** The pile's surface height at (x, z): full height behind the crest, a 40-degree slump forward, a little
   *  higher in the middle (it fell from the crown), soft at the foot. */
  const surf = (x, z) => {
    const h = Math.min(ceiling - 0.15, (ceiling - 0.15) - Math.max(0, z - crest) * slope);
    const mid = 1 - 0.12 * (x / half) ** 2;
    const toe = Math.max(0, h * mid);
    return toe < 0.25 ? toe * toe / 0.25 * 0.5 + toe * 0.5 : toe;                   // round off the foot
  };
  const toeZ = crest + (ceiling - 0.15) / slope;                                       // where the slope meets the floor

  // 1. The heap body: a lumpy low-poly sheet over the surface, packed rubble texture a step darker, so nothing sees through.
  {
    const geo = new THREE.PlaneGeometry(cell - 0.04, toeZ - back + 0.3, 12, 16);
    geo.rotateX(-Math.PI / 2); geo.translate(0, 0, (back + toeZ + 0.3) / 2);
    warp(geo, (v) => { const n = hash(Math.round(v.x * 100), Math.round(v.z * 100), 1, seed); v.y = Math.max(0.01, surf(v.x, v.z) + (n - 0.5) * 0.34 * Math.min(1, surf(v.x, v.z) * 2)); });
    const body = shadowed(new THREE.Mesh(boxUV(geo, 0.5), K.heap)); body.name = 'rubble:heap';
    g.add(body);
  }

  // Pieces sit on the surface, tipped to its slope, partly buried.
  const q = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
  const normalAt = (x, z) => new THREE.Vector3(surf(x - 0.1, z) - surf(x + 0.1, z), 0.2, surf(x, z - 0.1) - surf(x, z + 0.1)).normalize();
  const placeOn = (x, z, size, { bury = 0.35, tilt = 0.5, spin = true } = {}) => {
    const n = normalAt(x, z);
    q.setFromUnitVectors(up, n);
    const r = new THREE.Quaternion().setFromEuler(e.set((rnd() - 0.5) * tilt, spin ? rnd() * Math.PI * 2 : 0, (rnd() - 0.5) * tilt));
    return { pos: new THREE.Vector3(x, Math.max(size * (0.5 - bury), surf(x, z) + size * (0.5 - bury)), z), quat: q.clone().multiply(r) };
  };
  /** A random spot on the pile at a height fraction between lo and hi (0 the foot, 1 the crest). */
  const spot = (lo, hi) => {
    for (let t = 0; t < 40; t++) {
      const x = (rnd() - 0.5) * (cell - 0.5), z = back + 0.2 + rnd() * (toeZ - back + 0.2), f = surf(x, z) / (ceiling - 0.15);
      if (f >= lo && f <= hi) return { x, z };
    }
    return { x: (rnd() - 0.5) * (cell - 0.5), z: crest + (1 - (lo + hi) / 2) * (toeZ - crest) };
  };

  // 2. Fallen vault: big curved slabs high up, the vault's brick underside showing, edge-on to you.
  {
    const parts = [];
    for (let i = 0; i < 4; i++) {
      const big = i < 2, { x, z } = spot(big ? 0.55 : 0.3, big ? 1 : 0.7);
      const geo = vaultSlabGeometry(big ? 0.45 + rnd() * 0.2 : 0.28 + rnd() * 0.12, big ? 1.1 + rnd() * 0.4 : 0.7 + rnd() * 0.2, i + seed);
      const { pos, quat } = placeOn(x, z, 0.3, { bury: 0.2, tilt: 0.9 });
      if (rnd() < 0.5) quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI));   // some land underside up
      parts.push(geo.applyMatrix4(m4.compose(pos, quat, new THREE.Vector3(1, 1, 1))));
    }
    const slabs = shadowed(new THREE.Mesh(mergeGeometries(parts), K.vault)); slabs.name = 'rubble:vault-slabs';
    g.add(slabs);
  }

  // 3. Brick clumps: big ones high, smaller toward the foot.
  {
    const parts = [];
    const tiers = [[0.6, 1, 6, 0.6, 0.85], [0.3, 0.75, 9, 0.4, 0.55], [0.06, 0.45, 12, 0.24, 0.36]];   // lo, hi, count, min, max size
    let n = 0;
    for (const [lo, hi, count, a, b] of tiers) for (let i = 0; i < count; i++) {
      const sz = a + rnd() * (b - a), { x, z } = spot(lo, hi);
      const geo = clumpGeometry(sz, sz * (0.55 + rnd() * 0.25), sz * (0.65 + rnd() * 0.3), seed + n++);
      const { pos, quat } = placeOn(x, z, sz * 0.6, { bury: 0.12, tilt: 0.8 });
      parts.push(geo.applyMatrix4(m4.compose(pos, quat, new THREE.Vector3(1, 1, 1))));
    }
    const clumps = shadowed(new THREE.Mesh(mergeGeometries(parts), walls === 'concrete' ? K.concrete : K.clump)); clumps.name = 'rubble:clumps';
    g.add(clumps);
  }

  // 4. Loose bricks: a few up the slope, most rolled to the foot and out across the floor.
  {
    const whole = new THREE.InstancedMesh(new THREE.BoxGeometry(0.23, 0.075, 0.11), K.brick, 34);
    const halves = new THREE.InstancedMesh(new THREE.BoxGeometry(0.115, 0.075, 0.11), K.brick, 22);
    let wi = 0, hi = 0;
    const put = (x, z, isHalf) => {
      const lying = surf(x, z) < 0.05;
      const { pos, quat } = lying
        ? { pos: new THREE.Vector3(x, 0.0375, z), quat: new THREE.Quaternion().setFromEuler(e.set(0, rnd() * Math.PI * 2, rnd() < 0.2 ? Math.PI / 2 : 0)) }
        : placeOn(x, z, 0.09, { bury: 0.25, tilt: 1.4 });
      if (lying && Math.abs(quat.x) + Math.abs(quat.z) > 0.1) pos.y = 0.055;
      m4.compose(pos, quat, new THREE.Vector3(1, 1, 1));
      if (isHalf) halves.setMatrixAt(hi++, m4); else whole.setMatrixAt(wi++, m4);
    };
    for (let i = 0; i < 56; i++) {
      const isHalf = i % 5 < 2;
      if ((isHalf ? hi : wi) >= (isHalf ? 22 : 34)) continue;
      if (i < 14) { const { x, z } = spot(0.05, 0.6); put(x, z, isHalf); continue; }
      // the foot and the floor beyond it: denser near the toe, thinning out to a metre past it
      const x = (rnd() - 0.5) * (cell - 0.4), z = toeZ - 0.4 + Math.pow(rnd(), 1.8) * 1.4;
      put(x, z, isHalf);
    }
    whole.count = wi; halves.count = hi;
    for (const im of [whole, halves]) { shadowed(im); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); }
    whole.name = 'rubble:bricks'; halves.name = 'rubble:half-bricks';
    g.add(whole, halves);
  }

  // 5. Grit: crumbs of brick and mortar at the foot.
  {
    const grit = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), K.grit, 70);
    for (let i = 0; i < 70; i++) {
      const x = (rnd() - 0.5) * (cell - 0.3), z = toeZ - 0.6 + Math.pow(rnd(), 1.5) * 1.6, r = 0.025 + rnd() * 0.04;
      m4.compose(new THREE.Vector3(x, Math.max(r * 0.5, surf(x, z) + r * 0.2), z), q.setFromEuler(e.set(rnd() * 6, rnd() * 6, rnd() * 6)), new THREE.Vector3(r, r * 0.7, r));
      grit.setMatrixAt(i, m4);
    }
    grit.receiveShadow = true; grit.name = 'rubble:grit'; grit.computeBoundingSphere();
    g.add(grit);
  }

  // 6. The dust skirt round the foot: pale, spread wider than the bricks.
  {
    const dust = new THREE.Mesh(new THREE.PlaneGeometry(cell - 0.1, 2.6), K.dust);
    dust.rotation.x = -Math.PI / 2; dust.position.set(0, 0.012, toeZ + 0.2); dust.receiveShadow = true; dust.name = 'rubble:dust';
    g.add(dust);
  }

  // 7. Shoring timbers: a raking shore still wedged from the floor into the pile, a header beam lying across
  //    the slope, and one snapped in two with its ends splintered.
  {
    const beams = [
      { len: 2.6, pos: [-1.25, 1.05, toeZ - 1.25], rot: [-0.62, 0.15, 0.22], snap: false },     // raking shore
      { len: 3.0, pos: [0.15, surf(0, crest + 0.8) + 0.05, crest + 0.8], rot: [0, 0, Math.PI / 2 - 0.22], snap: false },   // header across the slope
      { len: 1.4, pos: [1.05, surf(1.05, toeZ - 0.9) + 0.32, toeZ - 0.9], rot: [-0.95, -0.4, -0.15], snap: true },        // snapped: the long half
      { len: 0.9, pos: [1.35, 0.1, toeZ + 0.25], rot: [Math.PI / 2 - 0.05, 0, 0.9], snap: true },                           // and its short half, on the floor
    ];
    const parts = beams.map((b, i) => timberGeometry(b.len, { snapTop: b.snap, seed: i + 1 }).applyMatrix4(m4.compose(new THREE.Vector3(...b.pos), q.setFromEuler(e.set(...b.rot)), new THREE.Vector3(1, 1, 1))));
    const timber = shadowed(new THREE.Mesh(mergeGeometries(parts), K.timber)); timber.name = 'rubble:timber';
    g.add(timber);
  }

  // 8. The bent pipe: torn off the right-hand wall, kinked down over the slope.
  {
    const pipe = shadowed(new THREE.Mesh(pipeGeometry(), K.pipe));
    pipe.position.set(half - 0.25, 2.35, crest + 0.8); pipe.rotation.set(0, -Math.PI / 2 - 0.2, 0);   // runs out of the pile toward you, then kinks down the slope
    pipe.name = 'rubble:pipe';
    g.add(pipe);
  }
  g.userData.toeZ = toeZ; g.userData.surface = surf;
  return g;
}
