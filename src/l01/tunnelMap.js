import { dressSewersR3 } from './sewerDressR3.js';
import * as THREE from 'three';
import { pixelTexture, pixelMaterial, metalTexture } from '../art/pixelTex.js';
import { CELL, W, H, CEILING, PLACES, SIGNS, SIGN_Y, DOORWAYS, cellToWorld, worldToCell } from './tunnelLayout.js';
import { sewerBrickTexture, sewerFloorTexture, sewerVaultTexture, sewerMuralTexture, sewerMuralTextureR9, dressSewers } from './sewerArt.js';
import { makeRng } from '../core/rng.js';
import { dressSewersR8 } from './sewerR8.js';
import * as TM from './tunnelMaterials.js';
import { buildKerb, buildWaterline, buildArchRibs } from './tunnelTrim.js';
import { buildCollapse, buildLunch, buildExitGrate, ladderBrackets } from './heroProps.js';
import { buildDrainGrate, dressProps } from './propArt.js';   // #229 props and dressing

// Materials (#206): the tunnel material set (tunnelMaterials.js, 64 texels/m) with trim (tunnelTrim.js)
// is 'after'; the round-1 set (#216, 32 texels/m, no trim) is kept as 'before' so the two compare from
// the same camera: tunnel.html?materials=before, or map.setMaterials('before'|'after') at runtime.
// Builds the L01 Cabbagetown tunnels (greybox+, L1 functional) from the authored grid:
// brick walls, a concrete floor and vault, flooded culvert water, the three landmarks, the warm
// alcove, the exit ladder shaft, signs, and the props you interact with. Walls, floor and ceiling
// are each one merged mesh (three draws). Every wall face is also a collider box.

const FLOOR = { 1: 0, 2: -0.3, 3: -0.6 };          // floor height per cell kind (water cells are lower)
const WATER_Y = -0.02;                              // flooded culvert surface

// ---- textures --------------------------------------------------------------------------------
export function brickTexture() {
  return pixelTexture('l01-brick', 32, 32, (g, px, r, w, h) => {
    const mortar = '#3a3530', pal = ['#7a4030', '#874a36', '#6a3a2c', '#95563d', '#553226'];
    g.fillStyle = mortar; g.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) {
      const off = row % 2 ? 4 : 0;
      for (let b = -1; b < 4; b++) {
        const x0 = b * 8 + off, y0 = row * 4, c = pal[Math.floor(r() * pal.length)];
        for (let y = 0; y < 3; y++) for (let x = 0; x < 7; x++) px(x0 + x, y0 + y, c);
        px(x0, y0, '#a8664a');                                         // lit top-left corner
        if (r() < 0.3) px(x0 + 1 + Math.floor(r() * 5), y0 + 1, pal[4]);   // chips
      }
    }
    // Damp: dark seepage running down from the top, white salt bloom at its edges.
    for (let i = 0; i < 4; i++) {
      const x = Math.floor(r() * w), len = 8 + Math.floor(r() * 20);
      for (let y = 0; y < len; y++) { px(x, y, '#2b1a16'); if (r() < 0.5) px(x + 1, y, '#2b1a16'); if (r() < 0.12) px(x - 1, y, '#9a9488'); }
    }
  }, { seed: 102 });
}
function concreteTexture(name, seed, base) {
  return pixelTexture(name, 32, 32, (g, px, r, w, h) => {
    const pal = base;
    g.fillStyle = pal[1]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) px(Math.floor(r() * w), Math.floor(r() * h), pal[Math.floor(r() * 3)]);
    for (let i = 0; i < 3; i++) {                                     // cracks
      let x = Math.floor(r() * w), y = Math.floor(r() * h);
      for (let k = 0; k < 10; k++) { px(x, y, pal[3]); x += Math.round(r() * 2 - 1); y += 1; }
    }
    for (let i = 0; i < 2; i++) {                                     // wet patches (darker, a glint)
      const cx = Math.floor(r() * w), cy = Math.floor(r() * h);
      for (let y = -3; y <= 3; y++) for (let x = -5; x <= 5; x++) if (x * x / 25 + y * y / 9 < 1 && r() < 0.8) px(cx + x, cy + y, pal[3]);
      px(cx - 1, cy - 1, pal[4]);
    }
  }, { seed });
}
export const floorTexture = () => concreteTexture('l01-floor', 7, ['#55524c', '#5f5c55', '#6a665e', '#34322d', '#9c988c']);
export const vaultTexture = () => concreteTexture('l01-vault', 9, ['#403e3a', '#4a4743', '#55514c', '#2a2826', '#7a4c2c']);

function oldSignTexture(text) {
  const c = document.createElement('canvas');
  c.width = 96; c.height = 16;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 96, 16);
  g.font = 'bold 12px monospace';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#d8d0b4';
  g.fillText(text, 48, 8.5);
  // Wear: knock pixels out of the stencil paint.
  const d = g.getImageData(0, 0, 96, 16);
  for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3] > 0 && Math.random() < 0.12) d.data[i + 3] = 0;
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- geometry helpers --------------------------------------------------------------------------
class Batch {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; }
  /** A quad from 4 corners (counter-clockwise seen from the front), with a normal and UVs. */
  quad(a, b, c, d, n, uvs) {
    // Wind the triangles to face n: a face wound the other way is a back face, and on a DoubleSide
    // material three.js flips its normal away from the light (#206: half the walls took no torchlight).
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const fx = e1[1] * e2[2] - e1[2] * e2[1], fy = e1[2] * e2[0] - e1[0] * e2[2], fz = e1[0] * e2[1] - e1[1] * e2[0];
    if (fx * n[0] + fy * n[1] + fz * n[2] < 0) { [b, d] = [d, b]; uvs = [uvs[0], uvs[3], uvs[2], uvs[1]]; }
    for (const [p, t] of [[a, uvs[0]], [b, uvs[1]], [c, uvs[2]], [a, uvs[0]], [c, uvs[2]], [d, uvs[3]]]) {
      this.pos.push(...p); this.nrm.push(...n); this.uv.push(...t);
    }
  }
  /** #300 A wall quad (a, b along the floor, c, d above them) with a doorway cut out of it: hole { u0, u1 }
   *  along a->b (0..1) and { y0, y1 } in world height. Emits the pieces round the hole. */
  cutQuad(a, b, c, d, n, uvs, hole) {
    if (!hole) return this.quad(a, b, c, d, n, uvs);
    const lo = a[1], hi = d[1], cl = (v) => Math.max(0, Math.min(1, v));
    const v0 = cl((hole.y0 - lo) / (hi - lo)), v1 = cl((hole.y1 - lo) / (hi - lo)), u0 = cl(hole.u0), u1 = cl(hole.u1);
    if (v1 <= v0 || u1 <= u0) return this.quad(a, b, c, d, n, uvs);
    const L = (p, q, t) => p.map((x, i) => x + (q[i] - x) * t);
    const at = (s, t) => [L(L(a, b, s), L(d, c, s), t), L(L(uvs[0], uvs[1], s), L(uvs[3], uvs[2], s), t)];
    for (const [s0, s1, t0, t1] of [[0, u0, 0, 1], [u1, 1, 0, 1], [u0, u1, 0, v0], [u0, u1, v1, 1]]) {
      if (s1 - s0 < 1e-4 || t1 - t0 < 1e-4) continue;
      const q = [at(s0, t0), at(s1, t0), at(s1, t1), at(s0, t1)];
      this.quad(q[0][0], q[1][0], q[2][0], q[3][0], n, q.map((x) => x[1]));
    }
  }
  mesh(material, name) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const m = new THREE.Mesh(g, material);
    m.name = name; m.receiveShadow = true;
    return m;
  }
}

/**
 * layout: tunnelLayout.layoutFor(rand). opts: { collapsed } (the entrance stair is rubble).
 * Returns the map interface the L01 page uses.
 */
/** #233: albedo multipliers for the #206 surfaces in Level 1 (1 = as painted). */
// #236: brick and vault are repainted on the critic's darker ramp (#3a2a1a -> #6a2a1a -> #8a4030), so they're held
// less (0.8 / 1.0) or the vault and the culvert walls fall back to a void; the floor and trim keep #233's hold.
// #248 (look critic: the lit brick went saturated #c03018-ish over a third of the frame, louder than the creature's
// eyes and rim): the walls are held as an RGB multiplier that pulls the red down and keeps some green, so the
// brick lands on #6a2a1a lit and #3a1a1a in shadow.
// #270 (critic r7: the culvert's mid brick went olive, #4a4024): the green lift is gone; red is held a little
// so lit brick stays rust (#6a2a1a / #8a3a22), not #c03018. The floor and the kerb are held less (0.6 -> 0.85,
// 0.55 -> 0.8) so the repainted flags and the kerb's lit chamfer read: the bottom of the frame gets its form back.
const BRICK_HOLD = [0.82, 0.98, 1.0];
export const TUNNEL_DARK = { wallLow: BRICK_HOLD, wallLowB: BRICK_HOLD, wallHigh: BRICK_HOLD, wallHighB: BRICK_HOLD, wallHighC: BRICK_HOLD, wetStone: 1.0, floor: 0.85, vault: 1.0, kerb: 0.8, archFace: 0.5, archSoffit: 0.5 };
function darkened(set, mul) {
  const out = { ...set };
  for (const [k, v] of Object.entries(mul)) if (set[k]?.isMaterial) { out[k] = set[k].clone(); if (Array.isArray(v)) out[k].color.multiply(new THREE.Color().setRGB(...v)); else out[k].color.multiplyScalar(v); }
  return out;
}

export function buildTunnelMap(scene, layout, { collapsed = true, materials = 'after' } = {}) {
  const g = layout.grid, colliders = [], props = {}, root = new THREE.Group();
  root.name = 'l01-tunnels';
  scene.add(root);
  const kind = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : g[y * W + x]);
  const x0 = (cx) => (cx - W / 2) * CELL, z0 = (cy) => (cy - H / 2) * CELL;
  const floorOf = (cx, cy) => FLOOR[kind(cx, cy)] ?? 0;
  const special = new Set([`${PLACES.grate.x},${PLACES.grate.y}`, `${PLACES.exit.x},${PLACES.exit.y}`, `${PLACES.entrance.x},${PLACES.entrance.y}`]);

  const walls = new Batch(), floors = new Batch(), vault = new Batch();
  // 'after' walls (#206): two bands so the brick keeps 64 texels/m and its bond runs on unbroken:
  // the lower 1.25 m (damp, tide line, grime; wet stone where the cell is flooded) and the rest above.
  const LOW = 1.25, wetLow = new Batch();
  // #270: brick variants laid by a hash of the wall's position (2 lower, 3 upper), so runs don't repeat.
  const lowB = [new Batch(), new Batch()], highB = [new Batch(), new Batch(), new Batch()];
  const vh = (x, z, n) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1 * n | 0;
  const wallSegs = [], floorCells = [];   // for the set dressing (#216)
  const T = 2;                                                  // texture tile size (m)
  for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) {
    const k = kind(cx, cy);
    if (!k) continue;
    const ax = x0(cx), az = z0(cy), bx = ax + CELL, bz = az + CELL, fy = floorOf(cx, cy);
    floors.quad([ax, fy, bz], [bx, fy, bz], [bx, fy, az], [ax, fy, az], [0, 1, 0], [[ax / T, bz / T], [bx / T, bz / T], [bx / T, az / T], [ax / T, az / T]]);
    floorCells.push({ x: ax + CELL / 2, z: az + CELL / 2, y: fy, kind: k });
    if (!special.has(`${cx},${cy}`)) {
      vault.quad([ax, CEILING, az], [bx, CEILING, az], [bx, CEILING, bz], [ax, CEILING, bz], [0, -1, 0], [[ax / T, az / T], [bx / T, az / T], [bx / T, bz / T], [ax / T, bz / T]]);
    }
    // Walls toward rock; steps toward a lower neighbour's floor.
    const sides = [
      { dx: 0, dy: -1, a: [bx, az], b: [ax, az], n: [0, 0, 1] },    // north wall, faces +z (south)
      { dx: 0, dy: 1, a: [ax, bz], b: [bx, bz], n: [0, 0, -1] },
      { dx: -1, dy: 0, a: [ax, az], b: [ax, bz], n: [1, 0, 0] },
      { dx: 1, dy: 0, a: [bx, bz], b: [bx, az], n: [-1, 0, 0] },
    ];
    for (const s of sides) {
      const nk = kind(cx + s.dx, cy + s.dy);
      const ua = (s.n[0] ? s.a[1] : s.a[0]) / T, ub = (s.n[0] ? s.b[1] : s.b[0]) / T;
      if (!nk) {
        const lo = fy;
        // #300 A doorway in this wall (the service door): its opening, along the wall and up from the floor.
        const dw = DOORWAYS.find((d) => d.cell.x === cx && d.cell.y === cy && { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }[d.face].join() === `${s.dx},${s.dy}`);
        const hole = dw ? (() => { const L2 = CELL, mid = 0.5, hw = dw.w / 2 / L2; return { u0: mid - hw, u1: mid + hw, y0: lo - 1, y1: lo + dw.h }; })() : null;
        // The wall texture spans floor to vault (#216: plinth, tide line and grime sit low, as the bible asks).
        walls.cutQuad([s.a[0], lo, s.a[1]], [s.b[0], lo, s.b[1]], [s.b[0], CEILING, s.b[1]], [s.a[0], CEILING, s.a[1]], s.n,
          [[ua, 0], [ub, 0], [ub, 1], [ua, 1]], hole);
        wallSegs.push({ a: s.a, b: s.b, n: s.n, floor: lo });
        const vLo = 1 - (LOW - lo) / LOW;                                 // below 0 in flooded cells (wraps, under water)
        (lo < 0 ? wetLow : lowB[vh(s.a[0], s.a[1], 2)]).cutQuad([s.a[0], lo, s.a[1]], [s.b[0], lo, s.b[1]], [s.b[0], LOW, s.b[1]], [s.a[0], LOW, s.a[1]], s.n,
          [[ua, vLo], [ub, vLo], [ub, 1], [ua, 1]], hole);
        const vHi = (CEILING - LOW) / 2;
        highB[vh(s.b[0] + 0.5, s.b[1] - 0.5, 3)].cutQuad([s.a[0], LOW, s.a[1]], [s.b[0], LOW, s.b[1]], [s.b[0], CEILING, s.b[1]], [s.a[0], CEILING, s.a[1]], s.n,
          [[ua, 0], [ub, 0], [ub, vHi], [ua, vHi]], hole);
        // Collider: a slab just behind the wall face.
        const t = 0.5, box = new THREE.Box3();
        if (s.n[2]) box.set(new THREE.Vector3(ax, -2, s.a[1] - (s.n[2] > 0 ? t : 0)), new THREE.Vector3(bx, CEILING + 2, s.a[1] + (s.n[2] > 0 ? 0 : t)));
        else box.set(new THREE.Vector3(s.a[0] - (s.n[0] > 0 ? t : 0), -2, az), new THREE.Vector3(s.a[0] + (s.n[0] > 0 ? 0 : t), CEILING + 2, bz));
        if (hole) {   // #300 two slabs either side of the doorway
          const ax2 = s.n[2] ? 'x' : 'z', lo2 = box.min[ax2], hi2 = box.max[ax2], mid2 = (lo2 + hi2) / 2, hw2 = dw.w / 2;
          const A = box.clone(), B = box.clone(); A.max[ax2] = mid2 - hw2; B.min[ax2] = mid2 + hw2;
          colliders.push(A, B);
        } else colliders.push(box);
      } else {
        const nf = floorOf(cx + s.dx, cy + s.dy);
        if (nf < fy) {
          walls.quad([s.a[0], nf, s.a[1]], [s.b[0], nf, s.b[1]], [s.b[0], fy, s.b[1]], [s.a[0], fy, s.a[1]], s.n.map((v) => -v),
            [[ua, 0], [ub, 0], [ub, (fy - nf) / CEILING], [ua, (fy - nf) / CEILING]]);
          wetLow.quad([s.a[0], nf, s.a[1]], [s.b[0], nf, s.b[1]], [s.b[0], fy, s.b[1]], [s.a[0], fy, s.a[1]], s.n.map((v) => -v),
            [[ua, 1 - (LOW - nf) / LOW], [ub, 1 - (LOW - nf) / LOW], [ub, 1 - (LOW - fy) / LOW], [ua, 1 - (LOW - fy) / LOW]]);
        }
      }
    }
  }
  // Round 1 sewer art (#216): bible-ramp pixel textures at 32 texels/m, rough, non-metallic.
  const brick = pixelMaterial(sewerBrickTexture(), { roughness: 0.92 }), floorMat = pixelMaterial(sewerFloorTexture(), { roughness: 0.85 }), vaultMat = pixelMaterial(sewerVaultTexture(), { roughness: 0.95 });
  brick.side = THREE.DoubleSide;   // step faces are seen from both sides
  // #233 (director: "keep the tunnel feeling dark"): Level 1 wears the #206 set with its surfaces held darker,
  // closer to round 3's dark brick, so the 64 texels/m detail reads inside the light pools and the torch while
  // the walls between them still fall back into the dark. Clones, so the look-dev subject keeps the raw set.
  const M = darkened(TM.tunnelMaterials(), TUNNEL_DARK);
  // Two sets of surfaces: 'before' (#216) and 'after' (#206). Hidden meshes cost no draws.
  const before = new THREE.Group(), after = new THREE.Group();
  before.name = 'l01-materials:before'; after.name = 'l01-materials:after';
  before.add(walls.mesh(brick, 'l01-walls'), floors.mesh(floorMat, 'l01-floor'), vault.mesh(vaultMat, 'l01-vault'));
  after.add(lowB[0].mesh(M.wallLow, 'l01-walls-low'), lowB[1].mesh(M.wallLowB, 'l01-walls-low-b'), wetLow.mesh(M.wetStone, 'l01-walls-wet'),
    highB[0].mesh(M.wallHigh, 'l01-walls-high'), highB[1].mesh(M.wallHighB, 'l01-walls-high-b'), highB[2].mesh(M.wallHighC, 'l01-walls-high-c'),
    floors.mesh(M.floor, 'l01-floor'), vault.mesh(M.vault, 'l01-vault'));
  // Trim (#206): a kerb along dry walls, a waterline band in the culvert, brick arch ribs over straight corridors.
  after.add(buildKerb(wallSegs.filter((w) => w.floor === 0), M.kerb));
  after.add(buildWaterline(wallSegs.filter((w) => w.floor < 0), M.waterline, WATER_Y));
  {
    const signCells = new Set(SIGNS.map((s) => `${s.x},${s.y}`)); signCells.add('33,10');   // keep ribs off signs and the mural
    const straight = (cx, cy, axis) => kind(cx, cy) === 1 && !special.has(`${cx},${cy}`) && !signCells.has(`${cx},${cy}`) &&
      (axis === 'z' ? !kind(cx - 1, cy) && !kind(cx + 1, cy) && kind(cx, cy - 1) && kind(cx, cy + 1)
        : !kind(cx, cy - 1) && !kind(cx, cy + 1) && kind(cx - 1, cy) && kind(cx + 1, cy));
    const ribs = [];
    // A rib on the boundary between two straight cells of the same run, every other boundary.
    for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) {
      if ((cy % 2 === 0) && straight(cx, cy, 'z') && straight(cx, cy + 1, 'z')) ribs.push({ x: x0(cx) + CELL / 2, z: z0(cy + 1), axis: 'z', floor: 0 });
      if ((cx % 2 === 0) && straight(cx, cy, 'x') && straight(cx + 1, cy, 'x')) ribs.push({ x: x0(cx + 1), z: z0(cy) + CELL / 2, axis: 'x', floor: 0 });
    }
    after.add(buildArchRibs(ribs, { face: M.archFace, soffit: M.archSoffit, pier: M.wallHigh, impost: M.kerb }, CEILING));
    props.archRibs = ribs.length;
  }
  root.add(before, after);
  // Props that change material with the set: [mesh, before material, after material].
  const swaps = [];
  const swap = (mesh, b, a) => { swaps.push([mesh, b, a]); return mesh; };
  // Set dressing (#216): conduit, junction boxes, puddles, litter. Visual only, its own seed (never the game's streams).
  // #244 (critic r5): nothing hangs across the heron mural (pipes, tray, conduit, junction box read as streaks on it).
  const muralAt = (() => { const p = cellToWorld({ x: 33, y: 10 }); return { x: p.x + 2, z: p.z + CELL / 2 }; })();   // the mural's wall point (see Landmark 1 below)
  const offMural = (w) => Math.hypot((w.a[0] + w.b[0]) / 2 - muralAt.x, (w.a[1] + w.b[1]) / 2 - muralAt.z) > 4.2;
  dressSewers(root, { walls: wallSegs.filter((w) => w.floor === 0 && offMural(w)), floors: floorCells, rand: makeRng(216) });
  dressSewersR3(root, { walls: wallSegs.filter(offMural), rand: makeRng(220), cell: CELL, ceiling: CEILING });
  // #270 (critic r7): cold moon shafts through street manholes in the junction, culvert and grate views, the exit
  // lamp's cone and warm pool, focal decals on the walls, hanging cables and roots, litter and a waterline debris line.
  {
    const cw = (x, y) => cellToWorld({ x, y }), exit = cw(58, 43.3);
    dressSewersR8(root, {
      walls: wallSegs.filter(offMural), floors: floorCells, ceiling: CEILING, waterY: WATER_Y,
      shafts: [{ ...cw(33.9, 10.15), floor: 0 }, { ...cw(23.6, 36.3), floor: WATER_Y }, { ...cw(56.3, 20.3), floor: 0 }],
      exitLamp: { x: exit.x + 0.55, z: exit.z, y: CEILING - 0.12, wallZ: (44 - H / 2) * CELL, sideX: [x0(58), x0(59)] },
      // #276 (critic: the grate's gameplay pool was a pinkish beige with no cone): sodium rings where its streetlight lands.
      warmPools: [{ ...cellToWorld(PLACES.grate), dx: -0.3, dz: 0.2 },
        // #279 (critic r10: the culvert pool was small and muddy): a clear 4-ring sodium ellipse on the water, with cold glints.
        { ...cw(21, 36), y: WATER_Y, scale: 1.25, scaleZ: 0.8, alphas: [0.42, 0.34, 0.26, 0.2], glints: 14 },
        // #319 the flood lamp's pool on the water at the edge of the flooded stretch (beatLights 'flood:lamp').
        { ...cw(13.85, 14.1), y: WATER_Y, scale: 0.85, scaleZ: 1.1, alphas: [0.38, 0.3, 0.22, 0.16], glints: 10 }],
    });
  }   // #220: haunches, pipe bundles, trays, signs, valves, rust

  // ---- flooded culvert water ----
  const wShallow = new Batch(), wDeep = new Batch();
  for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) {
    const k = kind(cx, cy);
    if (k < 2) continue;
    const ax = x0(cx), az = z0(cy), bx = ax + CELL, bz = az + CELL, b = k === 3 ? wDeep : wShallow;
    b.quad([ax, WATER_Y, bz], [bx, WATER_Y, bz], [bx, WATER_Y, az], [ax, WATER_Y, az], [0, 1, 0], [[ax / 3, bz / 3], [bx / 3, bz / 3], [bx / 3, az / 3], [ax / 3, az / 3]]);
  }
  const waterMat = (deep) => { const t = TM.culvertWaterTexture(deep); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.12, metalness: 0.25, transparent: true, opacity: deep ? 0.92 : 0.8, depthWrite: false, emissiveMap: t, emissive: TM.coldFill('water'), emissiveIntensity: 1 }); };   // #280 cold fill
  root.add(wShallow.mesh(waterMat(false), 'l01-water'), wDeep.mesh(waterMat(true), 'l01-water-deep'));

  // ---- props helpers ----
  const at = (c, y = 0) => { const p = cellToWorld(c); return new THREE.Vector3(p.x, y, p.z); };
  const wallPoint = (c, face, y, inset = 0.03) => {
    const p = at(c, y), h = CELL / 2 - inset;
    const d = { N: [0, -h], S: [0, h], W: [-h, 0], E: [h, 0] }[face];
    p.x += d[0]; p.z += d[1];
    return { p, rotY: { N: 0, S: Math.PI, W: Math.PI / 2, E: -Math.PI / 2 }[face] };
  };
  const rockSide = (c, prefer) => {
    const off = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] };
    if (!kind(c.x + off[prefer][0], c.y + off[prefer][1])) return prefer;
    return ['N', 'S', 'W', 'E'].find((f) => !kind(c.x + off[f][0], c.y + off[f][1])) ?? prefer;
  };
  // Shaft linings: box faces are UV 0..1, so the 'after' brick is repeated to keep 64 texels/m.
  const shaftMat = (h, isAfter) => {
    if (!isAfter) return new THREE.MeshStandardMaterial({ map: brickTexture(), side: THREE.BackSide, roughness: 1 });
    const t = TM.wallHighTexture().clone(); t.repeat.set(CELL / 2, h / 2); t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, side: THREE.BackSide, roughness: 0.92 });
  };
  const rustBefore = pixelMaterial(metalTexture(), { color: 0x8a5a3a, roughness: 0.8 }), rust = M.rust;
  // Every mesh made with `rust` below swaps back to the old metal for 'before' (collected at the end).

  // Signs (old maintenance stencils).
  for (const s of SIGNS) {
    const face = rockSide(s, s.face), { p, rotY } = wallPoint(s, face, 2.1);
    const old = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.6), new THREE.MeshStandardMaterial({ map: oldSignTexture(s.text), transparent: true, roughness: 1 }));
    old.position.copy(p); old.rotation.y = rotY; old.name = `sign:${s.text}`;
    before.add(old);
    // #206: painted straight onto the brick at the set's texel density, sized to its lettering.
    const sz = TM.signSize(s.text), m = new THREE.Mesh(new THREE.PlaneGeometry(sz.w, sz.h), M.sign(s.text));
    m.position.copy(p); m.position.y = SIGN_Y; m.rotation.y = rotY; m.name = `sign:${s.text}`;   // #261: lower, two-line signs stay under the cables and the haunch
    after.add(m);
  }

  // Landmark 1: the painted junction (a faded heron mural on the wall you face as you arrive).
  {
    const c = { x: 33, y: 10 }, { p, rotY } = wallPoint(c, rockSide(c, 'S'), 1.5);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshBasicMaterial({ map: sewerMuralTextureR9(), alphaTest: 0.5, toneMapped: false })   /* #276: painted in its lit state, drawn unlit (sewerArt.js) */);
    m.position.copy(p); m.position.x += 2; m.rotation.y = rotY; m.name = 'landmark:mural';
    root.add(m);
  }
  // Landmark 2: the pump room (a huge rusted pump wheel on the west wall, the pump body in a corner).
  {
    const c = PLACES.pumpRoom, { p } = wallPoint({ x: c.x - 1, y: c.y }, 'W', 1.6, 0.35);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.12, 6, 14), rust);
    wheel.position.copy(p); wheel.rotation.y = Math.PI / 2; wheel.name = 'landmark:pump-wheel';
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.3, 0.08), rust);
      spoke.rotation.z = i * Math.PI / 4; wheel.add(spoke);
    }
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 2.4, 10), rust);
    body.position.copy(at({ x: c.x + 1, y: c.y + 1 }, 1.2)); body.castShadow = true; body.name = 'landmark:pump';
    root.add(wheel, body);
    colliders.push(new THREE.Box3().setFromObject(body));
  }
  // Landmark 3: the grate (a shaft up to an iron street grate; amber streetlight falls through it).
  {
    const c = PLACES.grate, p = at(c), shaftH = 9;
    const shaft = swap(new THREE.Mesh(new THREE.BoxGeometry(CELL, shaftH, CELL), shaftMat(shaftH, false)), shaftMat(shaftH, false), shaftMat(shaftH, true));
    shaft.position.set(p.x, CEILING + shaftH / 2, p.z); shaft.name = 'landmark:grate-shaft';
    const grate = new THREE.Group(); grate.name = 'landmark:grate';
    for (let i = -4; i <= 4; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 3.6), rust); bar.position.set(i * 0.4, 0, 0); grate.add(bar);
    }
    grate.position.set(p.x, CEILING + shaftH - 0.2, p.z);
    const lamp = new THREE.SpotLight(0xffb066, 9, 22, 0.42, 0.6, 1.2);
    lamp.position.set(p.x + 0.5, CEILING + shaftH + 1, p.z); lamp.target.position.set(p.x - 0.3, 0, p.z + 0.2);
    lamp.castShadow = true; lamp.shadow.mapSize.set(256, 256); lamp.name = 'landmark:grate-lamp';
    // #238: the lamp and the walls never move, so its shadow map is drawn once; main.js redraws it only
    // while the creature is inside its reach (the one thing that moves and casts a shadow there).
    lamp.shadow.autoUpdate = false; lamp.shadow.needsUpdate = true;
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.5, CEILING + shaftH, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb066, transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    beam.position.set(p.x, (CEILING + shaftH) / 2, p.z); beam.name = 'landmark:grate-beam';
    root.add(shaft, grate, lamp, lamp.target, beam);
  }

  // The warm alcove: an old steam main along the walls still gives off heat (and a dull glow).
  const heat = [];
  {
    const c = PLACES.alcove, p = at(c);
    // Two lagged steam mains run along the alcove's back (north) wall, at knee and chest height.
    for (const [y, r] of [[0.55, 0.3], [1.35, 0.22]]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(r, r, CELL * 3, 10), rust);
      pipe.rotation.z = Math.PI / 2; pipe.position.set(p.x, y, p.z - CELL * 1.5 + 0.45); pipe.name = 'alcove:steam-main';
      root.add(pipe);
    }
    const glow = new THREE.PointLight(0xff7a2e, 7, 11, 1.4);
    glow.position.set(p.x, 1.2, p.z); glow.name = 'alcove:glow';
    root.add(glow);
    props.alcoveGlow = glow;
    heat.push({ x: p.x, z: p.z, r: CELL * 1.6, name: 'the warm steam main' });
  }

  // The exit: a ladder up a maintenance shaft to a street hatch (cold blue light from above).
  {
    const c = PLACES.exit, p = at(c), shaftH = 8, face = 'S';
    const { p: wp, rotY } = wallPoint(c, face, 0, 0.25);
    const ladder = new THREE.Group(); ladder.name = 'exit:ladder';
    for (const sx of [-0.35, 0.35]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, CEILING + shaftH, 0.06), rust); rail.position.set(sx, (CEILING + shaftH) / 2, 0); ladder.add(rail); }
    for (let y = 0.3; y < CEILING + shaftH; y += 0.35) { const rung = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 0.04), rust); rung.position.set(0, y, 0); ladder.add(rung); }
    ladder.add(ladderBrackets(CEILING + shaftH, rust));   // #207: fixed to the wall, a bracket every 1.5 m
    ladder.position.copy(wp); ladder.rotation.y = rotY;
    const shaft = swap(new THREE.Mesh(new THREE.BoxGeometry(CELL, shaftH, CELL), shaftMat(shaftH, false)), shaftMat(shaftH, false), shaftMat(shaftH, true));
    shaft.position.set(p.x, CEILING + shaftH / 2, p.z);
    const sky = new THREE.SpotLight(0x9fb8ff, 8, 18, 0.5, 0.7, 1.3);
    sky.position.set(p.x, CEILING + shaftH, p.z); sky.target.position.set(p.x, 0, p.z - 1);
    // #207: an iron grate at the top with daylight beyond it, the light spilling down the shaft.
    const hatch = buildExitGrate({ top: CEILING + shaftH, floor: 0 });
    hatch.position.set(p.x, 0, p.z);
    root.add(ladder, shaft, sky, sky.target, hatch);
    props.exit = { position: at(c, 0), name: 'the maintenance ladder' };
  }

  // The entrance stair (north), with the rubble of the collapse when it has fallen in.
  {
    const c = PLACES.entrance, p = at(c);
    const stair = new THREE.Group(); stair.name = 'entrance:stair';
    const stepBefore = new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 1 });
    const stepTex = TM.kerbTexture().clone(); stepTex.repeat.set(CELL, 1); stepTex.needsUpdate = true;
    const stepAfter = new THREE.MeshStandardMaterial({ map: stepTex, roughness: 0.92 });   // concrete treads with a lit nosing
    for (let i = 0; i < 10; i++) {
      const s = swap(new THREE.Mesh(new THREE.BoxGeometry(CELL, 0.25, 0.4), stepAfter), stepBefore, stepAfter);
      s.position.set(p.x, 0.12 + i * 0.25, p.z + CELL / 2 - 0.2 - i * 0.4); stair.add(s);
    }
    const daylight = new THREE.PointLight(0x9fb0d0, collapsed ? 0 : 3, 9, 1.5);
    daylight.position.set(p.x, CEILING - 0.3, p.z - 1);
    root.add(stair, daylight);
    props.entrance = { position: at(c, 0), daylight, stair };
    // #207: the cave-in: a heap of brick and vault chunks to the vault, broken shoring timbers, a dust shaft of daylight.
    const rubble = buildCollapse({ cell: CELL, ceiling: CEILING });
    rubble.position.set(p.x, 0, p.z);
    rubble.visible = collapsed;
    root.add(rubble);
    props.rubble = rubble;
    props.rubbleCollider = new THREE.Box3(new THREE.Vector3(p.x - CELL / 2, -1, p.z - CELL / 2), new THREE.Vector3(p.x + CELL / 2, CEILING + 1, p.z + CELL / 2 + 0.6));
    if (collapsed) colliders.push(props.rubbleCollider);
  }

  // Your packed lunch (dropped in the scramble) and the drain grate in the cold wet detour.
  {
    const p = at(layout.lunch);
    const bag = buildLunch();   // #207: a paper lunch bag, top rolled over, an apple beside it
    bag.position.set(p.x + 0.6, 0, p.z - 0.4); bag.rotation.y = 0.7;
    root.add(bag);
    props.lunch = bag;
  }
  {
    const c = layout.trace, face = rockSide(c, 'S'), { p, rotY } = wallPoint(c, face, 0.35, 0.12);
    // #229: a rusted drain grate over a black hole, one bar bent out. (#289: the fur tuft that was snagged on it
    // is now on the main route, on a floor grate by the heron junction: clueTrail.js. main.js sets props.fur.)
    const grate = buildDrainGrate(rust); grate.position.copy(p); grate.rotation.y = rotY;
    root.add(grate);
    props.fur = null;
  }

  // #229 dressing: the creature's nest in its pump-passage den, crates, the rat-bait sign, a sealed door.
  dressProps(root, { colliders, cellToWorld, rust });

  // Everything built with the rusted-iron material swaps too.
  root.traverse((o) => { if (o.isMesh && o.material === rust) swaps.push([o, rustBefore, rust]); });
  let materialSet = null;
  /** Show the 'before' (#216) or 'after' (#206) tunnel materials. */
  function setMaterials(mode) {
    materialSet = mode === 'before' ? 'before' : 'after';
    before.visible = materialSet === 'before'; after.visible = !before.visible;
    for (const [mesh, b, a] of swaps) mesh.material = before.visible ? b : a;
    return materialSet;
  }
  setMaterials(materials);

  // ---- queries the systems read ----
  const cellAt = (x, z) => worldToCell(x, z);
  const surfaceAt = (x, z) => { const c = cellAt(x, z), k = kind(c.x, c.y); return k === 3 ? 'deep' : k === 2 ? 'shallow' : 'dry'; };
  const heightAt = (x, z) => { const c = cellAt(x, z); return floorOf(c.x, c.y); };
  // Pace: ballast and puddles underfoot in the dark (careful walking), wading slower still.
  const speedAt = (x, z) => ({ dry: 0.62, shallow: 0.45, deep: 0.32 })[surfaceAt(x, z)];

  return {
    root, colliders, props, heat, surfaceAt, heightAt, speedAt, cellAt, setMaterials, get materials() { return materialSet; },
    // #220/#233: the lamp rhythm shades both sets; the 'after' #206 set (the default) at a lower ring strength.
    art: { wallSegs, floorCells, materials: { brick, floor: floorMat, vault: vaultMat }, materialsAfter: Object.fromEntries(Object.entries(M).filter(([, m]) => m?.isMeshStandardMaterial)) },
    playerStart: { ...at(PLACES.start), yaw: Math.PI },       // facing south, down the tunnel
    environment: { background: 0x020203, fog: { color: 0x020203, near: 3, far: 26 }, airTemp: 8 },
    /** Make the entrance collapse now (the first-attempt event). */
    collapse() { props.rubble.visible = true; props.entrance.daylight.intensity = 0; if (!colliders.includes(props.rubbleCollider)) colliders.push(props.rubbleCollider); },
  };
}
