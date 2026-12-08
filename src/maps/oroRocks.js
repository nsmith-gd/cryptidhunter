import { distToPolyline } from './forest.js';
import { polylineLength, pointAtArc } from '../clues/leadSigns.js';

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
  halfWidth: [1.2, 1.9],          // trail half width: 2.4-3.8 m wide
  edgeEvery: [1.6, 3.0],
  stepGrade: 0.14, stepRise: 0.3, stepMaxRise: 0.34,
  wall: { offset: [3.6, 4.4], piece: 3.4, open: [40, 80], openWidth: 5.5, carClear: 125, forkClear: 14, trees: 2.6 },
  field: { step: 7, scale: 70, carClear: 45, threshold: -0.03, wallThreshold: 0.12, trailClear: 13, stepGrade: 0.22, stairsGrade: 0.3 },
  collider: { cell: 1.6, band: 0.8, inset: 0.08 },   // by the trail: coarser than the kit's lookdev slicing
  fieldCollider: { cell: 2.6, band: 1.3, inset: 0.12 },   // off the trail: coarser still (tens of thousands of rocks)
  stepCollider: { cell: 0.7, band: 50, inset: 0.02 },
};

/** Ground type mask, 1 m cells: 0 nothing marked, 1 rock (a rock's footprint), 2 trail stone (slabs, steps). */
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
    if (skip) return [];   // #383 (its rand draws already made)
    const y = heightAt(x, z) + dy;
    if (key === 'rootedBoulder:0' && noBirch?.(x, z)) { key = 'boulder:1'; s *= 1.2; }   // #359 (a map can keep birches for its landmarks)
    kit.add(key, x, y, z, rot, s, tilt);
    if (!solid) return [];
    const boxes = kit.collidersFor(key, x, y, z, rot, s, tilt, ccfg);
    for (const b of boxes) { grow(b, heightAt((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2)); mask.box(b, v); colliders.push(b); }
    return boxes;
  };
  const plant = (key, x, z, s = R(0.8, 1.3)) => kit.add(key, x, heightAt(x, z), z, rand() * 6.283, s);

  // ---- 1 the trail: steps on the climbs, slabs and packed dirt elsewhere, edge rocks --------------------------------
  trails.forEach((trail, ti) => {
    const len = polylineLength(trail), stepArcs = [];
    const hwAt = (s) => cfg.halfWidth[0] + (cfg.halfWidth[1] - cfg.halfWidth[0]) * (0.5 + 0.5 * Math.sin(s / 23 + ti * 2));
    const gradeAt = (s) => { const a = pointAtArc(trail, Math.max(0, s - 1.5)), b = pointAtArc(trail, Math.min(len, s + 1.5)); return (heightAt(b.x, b.z) - heightAt(a.x, a.z)) / 3; };
    // Steps: walk the trail; on each climb lay blocks d long so each rises about stepRise. #357 A run is planned first and
    // laid when it ends, after a backward pass so neighbours differ by at most stepMaxRise either way.
    let s = 4, prevTop = null, run = [];
    const layRun = () => {
      for (let i = run.length - 2; i >= 0; i--) run[i].top = Math.min(run[i].top, run[i + 1].top + cfg.stepMaxRise);
      for (const st of run) {
        // #383 outcrop steps, not a stair: each a different width (still over the trail's line), shifted a little
        // sideways, turned off square, some longer so they overlap unevenly. Drawn from a hash: the rand stream (and so
        // the rest of the map) is unchanged.
        const hh = (k) => hash(Math.round(st.c.x * 10), Math.round(st.c.z * 10), 383 + k);
        const wide = st.hw * (0.45 + 0.5 * hh(1)), lat = (hh(2) - 0.5) * Math.min(0.5, st.hw - wide + 0.4);
        const cx = st.c.x - st.c.dz * lat, cz = st.c.z + st.c.dx * lat, rot = st.rot + (hh(3) - 0.5) * 0.8;
        const thick = st.top - st.low + 0.3, dims = [wide * 2, thick, st.d * (1.02 + 0.25 * hh(4))];
        kit.add(kit.protos?.has?.('outcropStep:0') ? `outcropStep:${Math.floor(hh(5) * 4)}` : 'stepStone:0', cx, st.top - thick, cz, rot, dims);   // #383 seen as rock; walked as the step stone
        const boxes = kit.collidersFor('stepStone:0', cx, st.top - thick, cz, rot, dims, null, cfg.stepCollider);
        for (const b of boxes) { b.step = true; mask.box(b, 2); colliders.push(b); }   // step: walkable (the nav grid ignores it)
        steps.push({ trail: ti, s: st.s + st.d / 2, x: st.c.x, z: st.c.z, top: st.top, d: st.d, grade: st.g });
        stepArcs.push([st.s, st.s + st.d]);
        stats.steps++;
      }
      run = [];
    };
    while (s < len - 2) {
      const p = pointAtArc(trail, s), g = gradeAt(s);
      if (Math.abs(g) < cfg.stepGrade || keepOut(p.x, p.z, 2)) { s += 0.5; prevTop = null; layRun(); continue; }
      const d = Math.max(0.8, Math.min(2.2, cfg.stepRise / Math.abs(g))), hw = hwAt(s) + 0.2;
      const c = pointAtArc(trail, s + d / 2);
      let top = -Infinity, low = Infinity, near = Infinity, far = Infinity;
      for (const t of [0, 0.5, 1]) for (const w of [-1, 0, 1]) {
        const q = pointAtArc(trail, s + d * t), x = q.x - q.dz * w * hw, z = q.z + q.dx * w * hw, h = heightAt(x, z);
        top = Math.max(top, h); low = Math.min(low, h);
        if (t === 0) near = Math.min(near, h); if (t === 1) far = Math.min(far, h);
      }
      top += 0.03;
      if (prevTop !== null) top = Math.max(prevTop - cfg.stepMaxRise, Math.min(prevTop + cfg.stepMaxRise, top));
      // #357 Never a riser taller than a step from the ground at its lower edge (a first step, or the downhill side of a
      // step cut across a side slope): the uphill side then sits under the soil, which you walk on anyway.
      top = Math.min(top, (g > 0 ? near : far) + cfg.stepMaxRise);
      run.push({ s, d, hw, c, top, low, g, rot: Math.atan2(c.dx, c.dz) });
      prevTop = top; s += d;
    }
    layRun();
    const inSteps = (s0) => stepArcs.some(([a, b]) => s0 > a - 0.6 && s0 < b + 0.6);
    // Slabs: every ~1.3 m, sometimes two abreast, sometimes a gap of packed dirt; tilted to the trail's grade.
    for (let s0 = 3; s0 < len - 1; s0 += cfg.slabEvery * R(0.85, 1.2)) {
      if (inSteps(s0) || rand() < 0.22) continue;
      const p = pointAtArc(trail, s0);
      if (keepOut(p.x, p.z, 1)) continue;
      const g = gradeAt(s0), rot = Math.atan2(p.dx, p.dz), tilt = { x: -Math.atan(g), z: 0 };
      const lat = R(-0.5, 0.5), x = p.x - p.dz * lat, z = p.z + p.dx * lat;
      // #383 a worn dirt line, not paving: only about one slab in seven stays, at any angle, sunk deeper (an outcrop
      // showing through). The rand draws are kept so the rest of the map doesn't move.
      const keep = hash(Math.round(x * 10), Math.round(z * 10), 3831) < 0.15, sk = { dy: -0.12, tilt, solid: false, skip: !keep };
      rock(`slab:${Math.floor(rand() * 3)}`, x, z, rot + R(-0.3, 0.3) + (keep ? hash(Math.round(x), Math.round(z), 7) * 3 : 0), R(0.9, 1.15), sk);
      if (keep) { mask.disc(x, z, 0.6, 2); stats.slabs++; }
      if (rand() < 0.3) { const l2 = lat + (lat > 0 ? -1.1 : 1.1); const x2 = p.x - p.dz * l2, z2 = p.z + p.dx * l2; rock(`slab:${Math.floor(rand() * 3)}`, x2, z2, rot + R(-0.4, 0.4), R(0.75, 1), { dy: -0.12, tilt, solid: false, skip: true }); }
    }
    // Edge rocks along both sides.
    for (const side of [-1, 1]) for (let s0 = 2; s0 < len - 1; s0 += R(...cfg.edgeEvery)) {
      const p = pointAtArc(trail, s0), o = hwAt(s0) + 0.35 + R(-0.15, 0.2), x = p.x - p.dz * o * side, z = p.z + p.dx * o * side;
      if (keepOut(x, z, 0.5) || trails.some((t, k) => k !== ti && distToPolyline(x, z, t) < hwAt(s0) + 0.3)) continue;
      // #383 no rows of edging stones: about a third stay, pushed out 0-1.6 m further at random, so they read as rocks
      // lying in the woods beside a worn line (rand draws kept: the rest of the map doesn't move)
      const ek = Math.floor(rand() * 3), es = R(0.9, 1.7), er = rand() * 6.283, hk = hash(Math.round(x * 10), Math.round(z * 10), 3832);
      if (hk > 0.36) continue;
      const out = hk * 4.4, x2 = x - p.dz * out * side, z2 = z + p.dx * out * side;
      if (keepOut(x2, z2, 0.5) || trails.some((t) => distToPolyline(x2, z2, t) < hwAt(s0) + 0.3)) continue;
      rock(`edgeRock:${ek}`, x2, z2, er, es, { dy: -0.04 - hk * 0.1 }); stats.edge++;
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
            for (let d = 2.5; d < 14; d += 1.6) for (const w of [-1.4, 1.4]) { const x = q.x + qx * d + q.dx * w, z = q.z + qz * d + q.dz * w; if (!keepOut(x, z, 0.5)) rock(`edgeRock:${Math.floor(rand() * 3)}`, x, z, undefined, R(1.2, 1.9), { dy: -0.05 }); }
          } else if (type === 'hop') {   // a low rock spot: knee-high rocks across the gap, under a step's height to cross
            for (let w = -2; w <= 2; w += 1) { const x = q.x + qx * 3.8 + q.dx * w, z = q.z + qz * 3.8 + q.dz * w; rock(`edgeRock:${Math.floor(rand() * 3)}`, x, z, undefined, 0.75, { dy: -0.05 }); }
          } else {                       // a game path: a trodden line of litter, ferns pushed to its sides
            for (let d = 2.5; d < 10; d += 2.5) for (const w of [-1.6, 1.6]) plant(rand() < 0.5 ? 'fernClump:0' : 'broadLeaf:0', q.x + qx * d + q.dx * w, q.z + qz * d + q.dz * w, R(0.6, 0.9));
          }
          continue;
        }
        const off = R(...W.offset), x = p.x + nx * off, z = p.z + nz * off;
        if (keepOut(x, z, 2.5) || onAnyTrail(x, z, 3.0)) continue;
        const g = gradeAt(s0), along = Math.atan2(-p.dz, p.dx), pick = rand();
        if (pick < 0.5) rock(`rockBank:${rand() < 0.5 ? 0 : 1}`, x, z, along, R(0.9, 1.1), { dy: -0.35, tilt: { x: 0, z: Math.atan(g) } });
        else if (pick < 0.75) { rock('boulder:2', x + nx * 0.6, z + nz * 0.6, undefined, R(0.85, 1.1), { dy: -0.2 }); rock('boulder:1', x + p.dx * 1.7, z + p.dz * 1.7, undefined, R(0.9, 1.2), { dy: -0.1 }); }
        else if (pick < 0.88) rock('rootedBoulder:0', x + nx * 1.0, z + nz * 1.0, rand() * 6.283, R(0.85, 1), { dy: -0.2 });
        else { rock('boulder:1', x - p.dx * 0.8, z - p.dz * 0.8, undefined, R(1, 1.25), { dy: -0.1 }); rock('boulder:1', x + p.dx * 1.0, z + p.dz * 1.0, undefined, R(1, 1.25), { dy: -0.1 }); rock('boulder:0', x - nx * 0.9, z - nz * 0.9, undefined, R(1, 1.3)); }
        stats.wall++;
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
      for (let k = 0; k < 6; k++) { const bx = x - ux * 6 + ux * k * 2.4 + R(-0.4, 0.4), bz = z - uz * 6 + uz * k * 2.4 + R(-0.4, 0.4); if (!keepOut(bx, bz, 1) && !onAnyTrail(bx, bz, F.trailClear - 3)) rock(k % 2 ? 'boulder:1' : 'boulder:0', bx, bz, undefined, R(0.8, 1.1), { dy: -0.1 }); }
      stats.stairs++;
      continue;
    }
    if (n < F.threshold) continue;
    if (slope > F.stepGrade && rand() < 0.55) {
      // A rock step across the slope: the bank's top near the uphill ground, a 1.5-3 m face downhill.
      rock(`rockBank:${rand() < 0.5 ? 0 : 1}`, x, z, contour, R(1, 1.25), { dy: -0.6 + slope * 1.2 });
      rock(`rockBank:${rand() < 0.5 ? 0 : 1}`, x + Math.cos(contour) * 3.6, z - Math.sin(contour) * 3.6, contour, R(0.9, 1.15), { dy: -0.6 + slope * 1.2 });
      stats.rockSteps++;
    } else if (n > F.wallThreshold) {
      // a rock wall: big banks along the contour, so the fields' cores are solid rock you go round
      rock(`rockBank:${rand() < 0.5 ? 0 : 1}`, x, z, contour + R(-0.25, 0.25), R(1.5, 1.9), { dy: -0.5 });
      stats.field++;
    } else {
      const pick = rand();
      if (pick < 0.45) rock('boulder:2', x, z, undefined, R(0.75, 1.05), { dy: -0.35 });   // #359 not giant (was 1.2-1.6: 4-5.6 m)
      else if (pick < 0.75) { rock('boulder:1', x, z, undefined, R(0.9, 1.3), { dy: -0.1 }); rock('boulder:1', x + R(1.5, 2.5), z + R(-2, 2), undefined, R(0.8, 1.1), { dy: -0.1 }); }
      else if (pick < 0.88) rock('rootedBoulder:0', x, z, undefined, R(0.8, 1), { dy: -0.2 });
      else rock('rockBank:0', x, z, contour, R(0.9, 1.1), { dy: -0.3 });
      if (rand() < 0.5) plant(rand() < 0.5 ? 'fernClump:0' : 'broadLeaf:1', x + R(-3, 3), z + R(-3, 3));
      stats.field++;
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
