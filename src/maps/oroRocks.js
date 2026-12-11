import { distToPolyline } from './forest.js';
import { polylineLength, pointAtArc } from '../clues/leadSigns.js';
import { ROCK_HEIGHT } from '../art/oroRockKit.js';

// #350 Oro-Medonte becomes rocky hiking paths through deep woods (the director: "rocky forested hiking paths", "not a
// lot to navigate because of the rocks", the chase "a series of paths up and down rocky terrain through the deep
// woods"). Laid with the Saguenay kit (#349) on the #346 layout, which doesn't move:
//   1 The trail: a 2.4-3.8 m path of stone slabs and packed dirt, small rocks along both edges. Where it climbs (grade
//     over 0.14) it goes up in rock steps about 0.3 m high, under the player's 0.36 m step, so you walk up them.
//   2 Both sides mostly closed: mossy rock banks, boulder clusters and rooted boulders 3.4-4.4 m out, dense trees and
//     understory behind. An opening every 40-80 m on each side: a game path, a dry gully or a low rock spot you can
//     step over, so leaving the trail is a choice. The first 125 m from the car stay open woods (the #343 lead signs
//     sit there, and its route has to reach them).
//   3 Off the trail: boulder fields and rock outcrops where a slow noise is high, rock walls where it is higher, short
//     1.5-3 m rock steps across steep slopes, and boulder stairs up the steepest ground: the walkable ground becomes
//     winding corridors, not one open plane.
//   4 The lake overlook on the shore fork: open rocks above the water, reeds and marshy pools at the shore below.
// Everything rock is solid (its colliders follow its shape, #349) and marks the ground-type mask (rock).

export const ORO_ROCKS = {
  slabEvery: 1.3,
  halfWidth: [0.3, 0.8],          // trail half width: #379 0.6-1.6 m wide, a worn footpath (was 2.4-3.8 m)
  edgeEvery: [1.6, 3.0],
  stepGrade: 0.14, stepRise: 0.3, stepMaxRise: 0.34, laneMaxDiff: 0.3,
  wall: { offset: [2.4, 3.8], piece: 3.4, open: [40, 80], openWidth: 5.5, carClear: 125, forkClear: 14, trees: 2.6 },
  field: { step: 7, scale: 70, carClear: 45, threshold: -0.03, wallThreshold: 0.12, trailClear: 13, stepGrade: 0.22, stairsGrade: 0.3 },
  collider: { cell: 1.6, band: 0.8, inset: 0.08 },   // by the trail: coarser than the kit's lookdev slicing
  fieldCollider: { cell: 2.6, band: 1.3, inset: 0.12 },   // off the trail: coarser still (tens of thousands of rocks)
  stepCollider: { cell: 0.7, band: 50, inset: 0.02 },
};

/** #379 The trail's half width s metres along trail ti: wide and narrow by turns, never in an even rhythm. */
export function trailHalfWidth(ti, s, cfg = ORO_ROCKS) {
  const k = 0.5 + 0.3 * Math.sin(s / 23 + ti * 2) + 0.14 * Math.sin(s / 8.3 + ti * 5) + 0.06 * Math.sin(s / 3.1 + ti);
  return cfg.halfWidth[0] + (cfg.halfWidth[1] - cfg.halfWidth[0]) * Math.max(0, Math.min(1, k));
}

/** Ground type mask, 1 m cells: 0 nothing marked, 1 rock (a rock's footprint), 2 trail stone (slabs, steps), 3 held: the
 *  footprint of a rock #383 left out (nothing there, but later placement still steers round it, so the map doesn't move). */
export const MASK_HELD = 3;
export class GroundMask {
  constructor(half, cell = 1) { this.half = half; this.cell = cell; this.n = Math.ceil((half * 2) / cell); this.a = new Uint8Array(this.n * this.n); }
  idx(x, z) { const i = Math.floor((x + this.half) / this.cell), j = Math.floor((z + this.half) / this.cell); return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i; }
  at(x, z) { const k = this.idx(x, z); return k < 0 ? 0 : this.a[k]; }
  box(b, v = 1) {
    for (let z = b.min.z; z <= b.max.z; z += this.cell) for (let x = b.min.x; x <= b.max.x; x += this.cell) { const k = this.idx(x, z); if (k >= 0) this.a[k] = Math.max(this.a[k], v); }
  }
  disc(x0, z0, r, v) {
    for (let z = z0 - r; z <= z0 + r; z += this.cell) for (let x = x0 - r; x <= x0 + r; x += this.cell) if (Math.hypot(x - x0, z - z0) <= r) { const k = this.idx(x, z); if (k >= 0) this.a[k] = Math.max(this.a[k], v); }
  }
}

// Smooth value noise, 0..1, for where the rock fields lie.
function hash(i, j, seed) { let h = (i * 374761393 + j * 668265263 + seed * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z, seed) {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, s = (t) => t * t * (3 - 2 * t);
  const a = hash(i, j, seed), b = hash(i + 1, j, seed), c = hash(i, j + 1, seed), d = hash(i + 1, j + 1, seed);
  return (a + (b - a) * s(u)) * (1 - s(v)) + (c + (d - c) * s(u)) * s(v);
}
/**
 * #391 Bed a rounded rock into the ground: tilted to follow the local slope (most of the way), and sunk 20-40% of its
 * height (more on a slope, so its downhill side never floats). Returns { y, slope }; tiltFor(rot, slope) gives the tilt.
 */
export function groundRock(key, x, z, s, heightAt, { dy = 0 } = {}) {
  const H = (ROCK_HEIGHT[key] ?? 1) * (Array.isArray(s) ? s[1] : s), e = Math.max(0.6, H * 0.6);
  const sx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), sz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e), slope = Math.hypot(sx, sz);
  const sink = (0.2 + 0.2 * hash(Math.round(x * 7), Math.round(z * 7), 3912)) * H + Math.min(0.6, slope * 0.5) * H * 0.5;
  return { y: heightAt(x, z) + Math.min(dy, -sink), slope: [sx, sz] };   // slope: world [d/dx, d/dz] (see tiltFor)
}
/** The kit tilt (Euler x, z after yaw rot, order YXZ) that lays a rock's base along world slopes [sx, sz]. */
export function tiltFor(rot, [sx, sz], follow = 0.8) {
  const c = Math.cos(rot), sn = Math.sin(rot);
  const along = sx * sn + sz * c, across = sx * c - sz * sn;   // slope along the rock's local z and local x
  return { x: -Math.atan(along) * follow, z: Math.atan(across) * follow };
}
const ROUNDED = /^(boulder|erratic|rockBank|edgeRock|outcropShelf|ledgeBoulder|rootedBoulder)/;

export const rockNoise = (x, z, scale = ORO_ROCKS.field.scale) => 0.65 * vnoise(x / scale, z / scale, 350) + 0.35 * vnoise(x / (scale * 0.45), z / (scale * 0.45), 351) - 0.5;

/**
 * Lay the rocks. kit: a SaguenayKit; heightAt(x, z); trails: [TRAIL, FORK] (the first from the car); keepOut(x, z, pad):
 * true where nothing may go (campsites, car park, meadow, lake, stream, cliffs, the bank, the den, the camera post);
 * addTree(x, z): a dense tree beside the trail; overlook: { x, z, look: {x, z} }; rand: seeded 0..1.
 * Returns { colliders, mask, openings, steps, overlook, stats }.
 */
export function layOroRocks({ kit, heightAt, trails, keepOut, addTree, overlook, rand, half, cfg = ORO_ROCKS, noBirch = null }) {
  const colliders = [], mask = new GroundMask(half), openings = [], steps = [];
  const stats = { slabs: 0, edge: 0, steps: 0, wall: 0, field: 0, rockSteps: 0, stairs: 0, overlook: 0 };
  const onAnyTrail = (x, z, w) => trails.some((t) => distToPolyline(x, z, t) < w);
  const R = (a, b) => a + rand() * (b - a);
  const grow = (b, gy) => { if (b.min.y < gy + 0.5) b.min.y = Math.min(0, b.min.y) - 1; };   // down to the nav grid's floor (as trees)
  // Place a solid piece: queue it, take its colliders, mark the mask.
  let ccfg = cfg.collider;
  const rock = (key, x, z, rot = rand() * 6.283, s = 1, { dy = 0, tilt = null, solid = true, v = 1, skip = false } = {}) => {
    // #383 a rock left out: its rand draws are made and its footprint still marks the mask (not built, not solid), so
    // everything laid after it (the field rocks, the trees) lands exactly where it did before
    if (skip) {
      if (solid) for (const b of kit.collidersFor(key, x, heightAt(x, z) + dy, z, rot, s, tilt, ccfg)) { grow(b, heightAt((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2)); mask.box(b, MASK_HELD); }
      return [];
    }
    if (key === 'rootedBoulder:0' && noBirch?.(x, z)) { key = 'boulder:1'; s *= 1.2; }   // #359 (a map can keep birches for its landmarks)
    let y = heightAt(x, z) + dy;
    if (ROUNDED.test(key)) {   // #391 sunk 20-40% and laid along the slope (the birch on a rooted boulder stays upright)
      const gr = groundRock(key, x, z, s, heightAt, { dy });
      y = gr.y;
      if (!tilt && key !== 'rootedBoulder:0') tilt = tiltFor(rot, gr.slope);
    }
    kit.add(key, x, y, z, rot, s, tilt);
    if (!solid) return [];
    const boxes = kit.collidersFor(key, x, y, z, rot, s, tilt, ccfg);
    for (const b of boxes) { grow(b, heightAt((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2)); mask.box(b, v); colliders.push(b); }
    return boxes;
  };
  const plant = (key, x, z, s = R(0.8, 1.3)) => kit.add(key, x, heightAt(x, z), z, rand() * 6.283, s);
  // #391 lone boulders and pairs kept well apart (none of the old piles and fields)
  const kept = [], apart = (x, z, d) => kept.every((k) => Math.hypot(k.x - x, k.z - z) >= d);
  const shelves = [];

  // ---- 1 the trail: steps on the climbs, slabs and packed dirt elsewhere, edge rocks --------------------------------
  trails.forEach((trail, ti) => {
    const len = polylineLength(trail), stepArcs = [];
    const hwAt = (s) => trailHalfWidth(ti, s, cfg);
    const gradeAt = (s) => { const a = pointAtArc(trail, Math.max(0, s - 1.5)), b = pointAtArc(trail, Math.min(len, s + 1.5)); return (heightAt(b.x, b.z) - heightAt(a.x, a.z)) / 3; };
    // Steps: walk the trail; on each climb lay blocks d long so each rises about stepRise. #357 A run is planned first and
    // laid when it ends, after a backward pass so neighbours differ by at most stepMaxRise either way.
    // #mmxf2j8y6 (director: "a bit buried is fine but this looks low quality") Each step is 2-3 stones across the trail, each
    // set to the ground under its own lane, so a side slope no longer buries one whole side of a full-width slab (the thin
    // wedges you saw). Lanes are staggered a little and split by a narrow gap; neighbouring lanes differ by at most
    // laneMaxDiff so you can still walk across them. Per lane, the same rules as before: risers capped at stepMaxRise.
    let s = 4, prev = null, run = [];
    const layRun = () => {
      for (let i = run.length - 2; i >= 0; i--) run[i].lanes.forEach((ln, j) => { ln.top = Math.min(ln.top, run[i + 1].lanes[j].top + cfg.stepMaxRise); });
      for (const st of run) {
        for (const ln of st.lanes) {
          const thick = ln.top - ln.low + 0.3, dims = [ln.w, thick, st.d * 0.98];
          // #383 seen as a ragged outcrop rock, turned off square and a little oversized; walked as the step stone below
          const hh = (k) => hash(Math.round(ln.x * 10), Math.round(ln.z * 10), 383 + k);
          if (kit.protos?.has?.('outcropStep:0')) kit.add(`outcropStep:${Math.floor(hh(5) * 4)}`, ln.x, ln.top - thick, ln.z, st.rot + (hh(3) - 0.5) * 0.7, [dims[0] * (1 + 0.15 * hh(1)), thick, dims[2] * (1 + 0.2 * hh(4))]);
          else kit.add('stepStone:0', ln.x, ln.top - thick, ln.z, st.rot, dims);
          const boxes = kit.collidersFor('stepStone:0', ln.x, ln.top - thick, ln.z, st.rot, dims, null, cfg.stepCollider);
          for (const b of boxes) { b.step = true; mask.box(b, 2); colliders.push(b); }   // step: walkable (the nav grid ignores it)
        }
        const top = Math.max(...st.lanes.map((l) => l.top));
        steps.push({ trail: ti, s: st.s + st.d / 2, x: st.c.x, z: st.c.z, top, d: st.d, grade: st.g, lanes: st.lanes.length });
        stepArcs.push([st.s, st.s + st.d]);
        stats.steps++;
      }
      run = [];
    };
    while (s < len - 2) {
      const p = pointAtArc(trail, s), g = gradeAt(s);
      if (Math.abs(g) < cfg.stepGrade || keepOut(p.x, p.z, 2)) { s += 0.5; prev = null; layRun(); continue; }
      const d = Math.max(0.8, Math.min(2.2, cfg.stepRise / Math.abs(g))), hw = hwAt(s) + 0.2;
      const c = pointAtArc(trail, s + d / 2);
      const n = prev ? prev.length : (hw * 2 > 2.8 ? 3 : 2), lw = (hw * 2) / n, gap = 0.08;
      const lanes = [];
      for (let j = 0; j < n; j++) {
        const w0 = -hw + j * lw, w1 = w0 + lw, wc = (w0 + w1) / 2;
        let top = -Infinity, low = Infinity, near = Infinity, far = Infinity;
        for (const t of [0, 0.5, 1]) for (const w of [w0 + 0.1, wc, w1 - 0.1]) {
          const q = pointAtArc(trail, s + d * t), x = q.x - q.dz * w, z = q.z + q.dx * w, h = heightAt(x, z);
          top = Math.max(top, h); low = Math.min(low, h);
          if (t === 0) near = Math.min(near, h); if (t === 1) far = Math.min(far, h);
        }
        top += 0.04;
        if (prev) top = Math.max(prev[j].top - cfg.stepMaxRise, Math.min(prev[j].top + cfg.stepMaxRise, top));
        top = Math.min(top, (g > 0 ? near : far) + cfg.stepMaxRise);
        const along = 0.06 * Math.sin(s * 7.3 + j * 2.1);   // a little stagger between the stones of one step (no rand(): keeps the map seed stream)
        lanes.push({ x: c.x - c.dz * wc + c.dx * along, z: c.z + c.dx * wc + c.dz * along, w: lw - gap, top, low });
      }
      // neighbouring stones of one step: no more than laneMaxDiff apart (lower the higher one; it beds a little deeper)
      for (let k = 0; k < 2; k++) for (let j = 1; j < n; j++) {
        const a = lanes[j - 1], b = lanes[j];
        if (a.top - b.top > cfg.laneMaxDiff) a.top = b.top + cfg.laneMaxDiff; else if (b.top - a.top > cfg.laneMaxDiff) b.top = a.top + cfg.laneMaxDiff;
      }
      run.push({ s, d, hw, c, lanes, g, rot: Math.atan2(c.dx, c.dz) });
      prev = lanes; s += d;
    }
    layRun();
    const inSteps = (s0) => stepArcs.some(([a, b]) => s0 > a - 0.6 && s0 < b + 0.6);
    // Slabs: every ~1.3 m, sometimes two abreast, sometimes a gap of packed dirt; tilted to the trail's grade.
    for (let s0 = 3; s0 < len - 1; s0 += cfg.slabEvery * R(0.85, 1.2)) {
      if (inSteps(s0) || rand() < 0.22) continue;
      const p = pointAtArc(trail, s0);
      if (keepOut(p.x, p.z, 1)) continue;
      const g = gradeAt(s0), rot = Math.atan2(p.dx, p.dz), tilt = { x: -Math.atan(g), z: 0 };
      const hw0 = hwAt(s0), lat = R(-0.4, 0.4) * hw0, x = p.x - p.dz * lat, z = p.z + p.dx * lat;   // #379 within the narrow tread
      // #383 a worn dirt line, not paving: about one slab in seven stays, at any angle and sunk deeper (rock showing
      // through). The rand draws are all still made, so the rest of the map doesn't move.
      const keep = hash(Math.round(x * 10), Math.round(z * 10), 3831) < 0.15;
      rock(`slab:${Math.floor(rand() * 3)}`, x, z, rot + R(-0.3, 0.3) + (keep ? hash(Math.round(x), Math.round(z), 7) * 3 : 0), R(0.5, 0.75) + hw0 * 0.35, { dy: -0.12, tilt, solid: false, skip: !keep });   // #379 sized to the tread
      mask.disc(x, z, 0.6, keep ? 2 : MASK_HELD); if (keep) stats.slabs++;
      if (rand() < 0.3 && hw0 > 0.65) { const l2 = lat + (lat > 0 ? -1.1 : 1.1); const x2 = p.x - p.dz * l2, z2 = p.z + p.dx * l2; rock(`slab:${Math.floor(rand() * 3)}`, x2, z2, rot + R(-0.4, 0.4), R(0.75, 1), { dy: -0.07, tilt, solid: false, skip: true }); mask.disc(x2, z2, 0.5, MASK_HELD); }
    }
    // Edge rocks along both sides. #379 clear of the narrow tread's line, and of any bend that brings the trail back past one.
    for (const side of [-1, 1]) for (let s0 = 2; s0 < len - 1; s0 += R(...cfg.edgeEvery)) {
      const p = pointAtArc(trail, s0), o = hwAt(s0) + 0.85 + R(0, 0.3), x = p.x - p.dz * o * side, z = p.z + p.dx * o * side;
      if (keepOut(x, z, 0.5) || trails.some((t, k) => distToPolyline(x, z, t) < hwAt(s0) + (k === ti ? 0.8 : 0.9))) continue;
      // #383 no rows of edging stones: about a third stay, pushed out 0-1.6 m further at random, so they read as rocks
      // lying in the woods beside a worn line (the rand draws are still made: the rest of the map doesn't move)
      const ek = Math.floor(rand() * 3), es = R(0.9, 1.7), er = rand() * 6.283, hk = hash(Math.round(x * 10), Math.round(z * 10), 3832);
      rock(`edgeRock:${ek}`, x, z, er, es, { dy: -0.04, skip: true });   // the old spot's footprint (see rock())
      if (hk > 0.36) continue;
      const out = hk * 4.4, x2 = x - p.dz * out * side, z2 = z + p.dx * out * side;
      if (keepOut(x2, z2, 0.5) || trails.some((t) => distToPolyline(x2, z2, t) < hwAt(s0) + 0.9)) continue;
      rock(`edgeRock:${ek}`, x2, z2, er, es, { dy: -0.04 - hk * 0.1, v: 0 }); stats.edge++;
    }

    // ---- 2 walls both sides, with openings ------------------------------------------------------------------------
    const W = cfg.wall, from = ti === 0 ? W.carClear : W.forkClear;
    for (const side of [-1, 1]) {
      const opens = [];
      for (let o = from + R(15, 35); o < len - 10; o += R(...W.open)) opens.push(o);
      const types = ['path', 'gully', 'hop'];
      const opened = new Set();
      for (let s0 = from; s0 < len - 6; s0 += W.piece * R(0.9, 1.05)) {
        const k = opens.findIndex((o) => Math.abs(o - s0) < W.openWidth / 2 + W.piece / 2);
        const p = pointAtArc(trail, s0), nx = -p.dz * side, nz = p.dx * side;
        if (k >= 0) {
          if (opened.has(k)) continue;
          opened.add(k);
          const q = pointAtArc(trail, opens[k]), qx = -q.dz * side, qz = q.dx * side, type = types[(k + (side > 0 ? 1 : 0) + ti) % 3];
          const ox = q.x + qx * 4, oz = q.z + qz * 4;
          if (keepOut(ox, oz, 2)) continue;
          openings.push({ trail: ti, side, s: opens[k], x: ox, z: oz, type });
          if (type === 'gully') {   // a dry gully: a channel of rocks running away from the trail
            for (let d = 2.5; d < 14; d += 1.6) for (const w of [-1.4, 1.4]) { const x = q.x + qx * d + q.dx * w, z = q.z + qz * d + q.dz * w; if (!keepOut(x, z, 0.5)) rock(`edgeRock:${Math.floor(rand() * 3)}`, x, z, undefined, R(1.2, 1.9), { dy: -0.05, skip: hash(Math.round(x * 3), Math.round(z * 3), 3915) < 0.45 }); }   // #391 a stony bed, not a lined channel
          } else if (type === 'hop') {   // a low rock spot: knee-high rocks across the gap, under a step's height to cross
            for (let w = -2; w <= 2; w += 1) { const x = q.x + qx * 3.8 + q.dx * w, z = q.z + qz * 3.8 + q.dz * w; rock(`edgeRock:${Math.floor(rand() * 3)}`, x, z, undefined, 0.75, { dy: -0.05, skip: w % 2 === 0 }); }   // #391 two, not a row of five
          } else {                       // a game path: a trodden line of litter, ferns pushed to its sides
            for (let d = 2.5; d < 10; d += 2.5) for (const w of [-1.6, 1.6]) plant(rand() < 0.5 ? 'fernClump:0' : 'broadLeaf:0', q.x + qx * d + q.dx * w, q.z + qz * d + q.dz * w, R(0.6, 0.9));
          }
          continue;
        }
        const off = R(...W.offset), x = p.x + nx * off, z = p.z + nz * off;
        if (keepOut(x, z, 2.5) || onAnyTrail(x, z, 3.0)) continue;
        const g = gradeAt(s0), along = Math.atan2(-p.dz, p.dx), pick = rand();
        // #391 no more walls of piled boulders: now and then a lone boulder (or a pair) well clear of the last one kept;
        // the rest are left out (their rand draws still made, their footprints held, so the trees stay where they were)
        const keep = hash(Math.round(x), Math.round(z), 3913) < 0.14 && apart(x, z, 26), pair = keep && hash(Math.round(x), Math.round(z), 3914) < 0.4;
        if (pick < 0.5) rock(`rockBank:${rand() < 0.5 ? 0 : 1}`, x, z, along, R(0.9, 1.1), { dy: -0.35, tilt: { x: 0, z: Math.atan(g) }, skip: true });
        else if (pick < 0.75) { rock('boulder:2', x + nx * 0.6, z + nz * 0.6, undefined, R(0.85, 1.1), { dy: -0.2, skip: !keep }); rock('boulder:1', x + p.dx * 2.6, z + p.dz * 2.6, undefined, R(0.9, 1.2), { dy: -0.1, skip: !pair }); }
        else if (pick < 0.88) rock('rootedBoulder:0', x + nx * 1.0, z + nz * 1.0, rand() * 6.283, R(0.85, 1), { dy: -0.2, skip: !keep });
        else { rock('boulder:1', x - p.dx * 0.8, z - p.dz * 0.8, undefined, R(1, 1.25), { dy: -0.1, skip: !keep }); rock('boulder:1', x + p.dx * 1.0, z + p.dz * 1.0, undefined, R(1, 1.25), { dy: -0.1, skip: true }); rock('boulder:0', x - nx * 0.9, z - nz * 0.9, undefined, R(1, 1.3), { skip: true }); }
        if (keep && pick >= 0.5) { kept.push({ x, z }); stats.wall++; }
        // understory in front, dense trees behind
        if (rand() < 0.6) plant(rand() < 0.5 ? 'fernClump:0' : `broadLeaf:${rand() < 0.5 ? 0 : 1}`, p.x + nx * (off - 1.6), p.z + nz * (off - 1.6), R(0.6, 1));
        for (let t = 0; t < W.piece; t += W.trees) { const d = R(6.5, 9), tx = p.x + nx * d + p.dx * t, tz = p.z + nz * d + p.dz * t; if (!keepOut(tx, tz, 1) && !onAnyTrail(tx, tz, 4) && !mask.at(tx, tz)) addTree(tx, tz); }
      }
    }
  });

  // ---- 3 off the trail: boulder fields, rock walls, rock steps across the slopes, boulder stairs ---------------------
  const F = cfg.field;
  ccfg = cfg.fieldCollider;
  // The walk in from the car stays open woods well to both sides: the Gouger's #343 route wanders 24-34 m off the trail
  // between its lead crossings there, and you follow it.
  const carStretch = [];
  for (let s0 = 0; s0 <= cfg.wall.carClear + 10; s0 += 5) carStretch.push(pointAtArc(trails[0], s0));
  const grad = (x, z) => [(heightAt(x + 1, z) - heightAt(x - 1, z)) / 2, (heightAt(x, z + 1) - heightAt(x, z - 1)) / 2];
  for (let gx = -half + 8; gx < half - 8; gx += F.step) for (let gz = -half + 8; gz < half - 8; gz += F.step) {
    const x = gx + R(-0.4, 0.4) * F.step, z = gz + R(-0.4, 0.4) * F.step;
    if (keepOut(x, z, 4) || onAnyTrail(x, z, F.trailClear) || mask.at(x, z) || distToPolyline(x, z, carStretch) < F.carClear) continue;
    const n = rockNoise(x, z), [gxx, gzz] = grad(x, z), slope = Math.hypot(gxx, gzz);
    const contour = Math.atan2(-gxx, gzz);   // the kit's +x along the contour (perpendicular to the gradient)
    if (slope > F.stairsGrade && n > F.threshold - 0.15 && rand() < 0.25) {
      // Boulder stairs: a line of boulders straight up the slope, gaps between them, each a bit higher.
      const ux = -gxx / slope, uz = -gzz / slope;   // uphill
      for (let k = 0; k < 6; k++) { const bx = x - ux * 6 + ux * k * 2.4 + R(-0.4, 0.4), bz = z - uz * 6 + uz * k * 2.4 + R(-0.4, 0.4); if (!keepOut(bx, bz, 1) && !onAnyTrail(bx, bz, F.trailClear - 3)) rock(k % 2 ? 'boulder:1' : 'boulder:0', bx, bz, undefined, R(0.8, 1.1), { dy: -0.1, skip: true }); }   // #391 gone
      continue;
    }
    if (n < F.threshold) continue;
    if (slope > F.stepGrade && rand() < 0.55) {
      // A rock step across the slope: the bank's top near the uphill ground, a 1.5-3 m face downhill.
      // #391 now and then (well apart) a low granite outcrop shelf breaking through the slope, its plucked face downhill
      const v = rand() < 0.5 ? 0 : 1, sc = R(1, 1.25), shelf = shelves.length < 8 && hash(Math.round(x), Math.round(z), 3916) < 0.3 && shelves.every((q) => Math.hypot(q.x - x, q.z - z) > 90) && apart(x, z, 30);
      rock(shelf ? `outcropShelf:${v ? 1 : 0}` : `rockBank:${v}`, x, z, shelf ? Math.atan2(-gxx, -gzz) : contour, shelf ? sc * 0.8 : sc, { dy: -0.6 + slope * 1.2, skip: !shelf });
      rock(`rockBank:${rand() < 0.5 ? 0 : 1}`, x + Math.cos(contour) * 3.6, z - Math.sin(contour) * 3.6, contour, R(0.9, 1.15), { dy: -0.6 + slope * 1.2, skip: true });
      if (shelf) { shelves.push({ x, z }); kept.push({ x, z }); stats.rockSteps++; }
    } else if (n > F.wallThreshold) {
      // a rock wall: big banks along the contour, so the fields' cores are solid rock you go round
      rock(`rockBank:${rand() < 0.5 ? 0 : 1}`, x, z, contour + R(-0.25, 0.25), R(1.5, 1.9), { dy: -0.5, skip: true });   // #391 gone
    } else {
      // #391 the boulder fields thin to lone erratics and the odd pair, at least 30 m apart
      const pick = rand(), keep = hash(Math.round(x), Math.round(z), 3917) < 0.12 && apart(x, z, 30);
      if (pick < 0.45) rock('boulder:2', x, z, undefined, R(0.75, 1.05), { dy: -0.35, skip: !keep });   // #359 not giant (was 1.2-1.6: 4-5.6 m)
      else if (pick < 0.75) { rock('boulder:1', x, z, undefined, R(0.9, 1.3), { dy: -0.1, skip: !keep }); rock('boulder:1', x + R(2.5, 3.5), z + R(-2, 2), undefined, R(0.8, 1.1), { dy: -0.1, skip: !keep }); }
      else if (pick < 0.88) rock('rootedBoulder:0', x, z, undefined, R(0.8, 1), { dy: -0.2, skip: !keep });
      else rock('rockBank:0', x, z, contour, R(0.9, 1.1), { dy: -0.3, skip: true });
      if (rand() < 0.5) plant(rand() < 0.5 ? 'fernClump:0' : 'broadLeaf:1', x + R(-3, 3), z + R(-3, 3));
      if (keep && pick < 0.88) { kept.push({ x, z }); stats.field++; }
    }
  }

  // ---- 4 the lake overlook: open rocks above the water, reeds and marshy pools below --------------------------------
  ccfg = cfg.collider;
  let look = null;
  if (overlook) {
    const { x, z } = overlook, lx = overlook.look.x - x, lz = overlook.look.z - z, ll = Math.hypot(lx, lz), ux = lx / ll, uz = lz / ll;
    // The shelf: three flat-topped low rocks you step up onto (0.3 m each), backed by a boulder and a rooted boulder.
    const shelf = [[0, 0, 1.25], [-1.6, 1.2, 1.1], [1.7, 0.9, 1.15]];
    for (const [a, b, sc] of shelf) rock(`slab:${Math.floor(rand() * 3)}`, x + ux * b - uz * a, z + uz * b + ux * a, undefined, [sc * 1.6, 1.6, sc * 1.6], { dy: -0.05 });
    rock('boulder:2', x - ux * 4 - uz * 3, z - uz * 4 + ux * 3, undefined, 1.1, { dy: -0.3 });
    rock('rootedBoulder:0', x - ux * 3.5 + uz * 4.5, z - uz * 3.5 - ux * 4.5, undefined, 0.95, { dy: -0.2 });
    for (let k = 0; k < 9; k++) { const a = R(-5, 5), b = R(-2.5, 2.5); rock(`edgeRock:${k % 3}`, x + ux * b - uz * a, z + uz * b + ux * a, undefined, R(1, 1.8), { dy: -0.04 }); }
    mask.disc(x, z, 5, 1);
    look = { x, z, y: heightAt(x, z) + 0.3, look: overlook.look };
    stats.overlook = 1;
  }
  return { colliders, mask, openings, steps, overlook: look, stats };
}
