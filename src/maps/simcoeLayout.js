// Lake Simcoe shore (L03, GDD §1.5, §12.2): the layout of the greybox, pure data and maths (no
// three.js), so the shape of the level can be unit-tested: terrain height, the shoreline, trail
// loops, camp spots, observation points, the Igopogo's surfacing zones and line of sight.
//
// Layout (north = -z), 180 x 180 m. The lake fills the north; a sandy beach runs east-west along a
// wavy shoreline with a rocky headland, the Point, pushing out into the lake in the middle (the
// long view). Mixed woods rise gently to the south. A gravel side road comes in from the
// south-east boundary to a small parking pull-off (start and the road exit).
//   Two trail loops: the shore loop (beach path out and back along the woods edge) and the woods
//   loop (inland from the parking around the ridge and back).
//   Camp spots: Cedar Cove (west, sheltered by a cedar belt between it and the lake), Rock Shelf
//   (east, in the lee of a granite ridge), and the Open Beach (in the middle, exposed to the
//   wind off the lake, but the best view of the water).
//   Observation points: the Point (bluff, ~6 m up, sees the whole bay), the West Dune and the
//   East Rocks.
// Every surfacing zone must be visible from at least one dry observation point (tested).

export const SIMCOE = {
  half: 90,
  waterY: 0,                 // lake surface
  shallowDepth: 0.9,         // deeper than this is 'deep' (you can't wade out there)
  wadeLimit: 1.1,            // invisible wall where the lake bed drops below this
  shallowSpeed: 0.6,
  wetDepth: 0.03,            // #490 you're in the water (slowed, soaked) only once your feet are this far under the surface
  eye: 1.6,
  tripCents: 15000,          // GDD 1.5 L03: $150 operating cost
  ceilingCents: 120000,      // $1,200 maximum payout
};

const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

/** Shoreline z at x (water is north of it, z < shoreZ). The Point juts out around x = 6. */
export function shoreZ(x) {
  return -8 + 6 * Math.sin((x + 20) / 17) + 3 * Math.sin(x / 7.3) - 30 * Math.exp(-(((x - 6) / 9) ** 2));
}

/** Ground height (m): lake bed below the water north of the shore, rising land to the south. */
export function heightAt(x, z) {
  const d = z - shoreZ(x);                                         // + inland, - out in the lake
  const k = headland(x, z);   // #493
  const rock = () => {   // granite in ledges: 1.4 m steps with short steep risers
    const r = k * (9 + 1.4 * Math.sin(z / 6.1 + x / 9) + 0.5 * Math.sin(z / 2.3 + x / 3.1)) / 1.4, f = r - Math.floor(r);
    return (Math.floor(r) + smooth(0.55, 1, f)) * 1.4;
  };
  if (d < 0) return k > 0 ? Math.max(-3.5, d * 0.22, rock()) : Math.max(-3.5, d * 0.22);   // shelving bed
  let h = Math.min(4, d * 0.06) * smooth(0, 10, d);                // beach, then a gentle rise
  // The Point: a granite bluff on the headland, flat on top.
  h += 5.5 * Math.exp(-(((x - 6) / 6.5) ** 2)) * smooth(0.5, 5, d) * (1 - smooth(16, 26, d));
  // East ridge: the granite rib that shelters Rock Shelf from the lake wind.
  h += 3 * Math.exp(-(((x - 52) / 9) ** 2)) * Math.exp(-(((z - (shoreZ(52) + 9)) / 2.5) ** 2));
  // West dune.
  h += 2.2 * Math.exp(-(((x + 52) / 7) ** 2)) * Math.exp(-(((d - 6) / 3) ** 2));
  // #493 The shore's ends: a granite headland at each end of the beach, a cliff from the woods out into the lake.
  return k > 0 ? Math.max(h, rock()) : h;
}

/** #493 0..1: how much of a headland stands at (x, z). Both ends of the beach (|x| past 76 m) rise as granite cliffs
 *  from about 50 m inland out to 24 m into the lake, so the beach ends against rock and no edge of the world shows. */
export function headland(x, z) {
  const ax = Math.abs(x) + 2 * Math.sin(z / 4.7) + 1.1 * Math.sin(z / 1.9 + x), d = z - shoreZ(x) + 3 * Math.sin(x / 6.3) + 1.4 * Math.sin(x / 2.2);
  return smooth(HEADLAND.from, HEADLAND.from + 3, ax) * smooth(-HEADLAND.out - 2.5, -HEADLAND.out, d) * (1 - smooth(HEADLAND.inland, HEADLAND.inland + 18, d));
}
export const HEADLAND = { from: 76, out: 24, inland: 34 };

/** #493 Beyond the play area the land carries on to the horizon: the same shore and headlands, and behind the camps
 *  the woods climb a ridge (to ~34 m about 100 m past the south edge). */
export function farHeightAt(x, z) {
  const H = SIMCOE.half;
  const ridge = 34 * smooth(H, H + 100, z) + (z > H ? 3 * Math.sin(x / 23) * Math.sin(z / 17) * smooth(H, H + 30, z) : 0);
  return heightAt(x, z) + ridge;
}

/** #493 The swing gate across the gravel road, past the pull-off where the car stays (the road goes on out of the woods). */
export const ROAD_GATE = { x: 67.4, z: 79.3, width: 5.2 };
export const ROAD_ON = [{ x: 74, z: 92 }, { x: 78, z: 112 }, { x: 86, z: 150 }, { x: 84, z: 200 }, { x: 92, z: 260 }];
/** #493 The bench on the Point: on the flat granite top behind the lookout. */
export const POINT_BENCH = { dx: 0, dz: 3.2, rot: 0.15 };

export const isDry = (x, z) => SIMCOE.waterY - heightAt(x, z) <= SIMCOE.wetDepth;   // #490 the same rule as the map's surfaceAt

// ---- places -----------------------------------------------------------------------------------
const at = (x, inland) => ({ x, z: +(shoreZ(x) + inland).toFixed(2) });

export const PARKING = { x: 58, z: 70 };
export const ROAD = [{ x: 74, z: 92 }, { x: 70, z: 82 }, { x: 62, z: 74 }, PARKING];   // from the boundary in
export const EXIT = { ...PARKING, name: 'the road' };

export const CAMPS = [
  { id: 'cedarCove', name: 'Cedar Cove', ...at(-36, 16), sheltered: true, shelter: 'a belt of cedars between it and the lake' },
  { id: 'rockShelf', name: 'Rock Shelf', ...at(52, 17), sheltered: true, shelter: 'the lee of the granite ridge' },
  { id: 'openBeach', name: 'Open Beach', ...at(-12, 5), sheltered: false, shelter: null },
];

export const OBSERVATION = [
  { id: 'point', name: 'the Point', ...at(6, 12), longView: true },
  { id: 'westDune', name: 'the West Dune', ...at(-52, 6) },
  { id: 'eastRocks', name: 'the East Rocks', ...at(52, 9) },
];

/** Where the Igopogo can surface: open water off the shore (radius r m). */
export const SURFACING = [
  { id: 'westBay', name: 'the west bay', x: -40, z: +(shoreZ(-40) - 24).toFixed(2), r: 6 },
  { id: 'offPoint', name: 'off the Point', x: 6, z: +(shoreZ(6) - 26).toFixed(2), r: 7 },
  { id: 'eastBay', name: 'the east bay', x: 44, z: +(shoreZ(44) - 22).toFixed(2), r: 6 },
];

/** #492 Where fish rise: small, scattered rings in the shallows a cast off the beach (well clear of the surfacing zones).
 *  Fishing with the line landing within r + 3 m of one bites within about 20-40 s. */
export const FISH_SPOTS = [-32, -14, 24, 50].map((x, i) => ({ id: `fish${i}`, x, z: +(shoreZ(x) - 7).toFixed(2), r: 3 }));

// Trails: closed loops (first point = last). Shore loop: beach path west to east, back along the
// woods edge. Woods loop: from the parking around the inland woods and back.
// #490 The beach path follows the shoreline's curves (a point every 2.5 m) instead of cutting straight across the coves,
// so it stays on dry sand; it still climbs over the Point (14 m inland at x = 0).
const SHORE_XS = [];
for (let x = -60; x <= 60; x += 2.5) if (x === 0 || x <= -7.5 || x >= 15) SHORE_XS.push(x);
const shoreOut = SHORE_XS.map((x) => at(x, x === 0 ? 14 : 3.5));
const shoreBack = [60, 40, 20, 0, -20, -40, -60].map((x) => at(x, 24));
export const TRAILS = {
  shoreLoop: [...shoreOut, ...shoreBack, shoreOut[0]],
  woodsLoop: [PARKING, { x: 40, z: 50 }, at(20, 24), { x: 0, z: 48 }, { x: 20, z: 66 }, PARKING],
  spur: [PARKING, { x: 56, z: 50 }, at(60, 24)],
};

// ---- vegetation (seeded) --------------------------------------------------------------------
function rng(seed) {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function distToPolyline(x, z, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], abx = b.x - a.x, abz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz || 1)));
    best = Math.min(best, Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t)));
  }
  return best;
}
const allTrails = () => [...Object.values(TRAILS), ROAD];

/** Trees as { x, z, r, h, kind }: woods inland, the cedar windbreak at the cove, none on the beach. */
export function planTrees(seed = 3135) {
  const r = rng(seed), out = [];
  const clear = (x, z, pad) => allTrails().every((t) => distToPolyline(x, z, t) > pad)
    && CAMPS.every((c) => Math.hypot(x - c.x, z - c.z) > 7) && OBSERVATION.every((o) => Math.hypot(x - o.x, z - o.z) > 6)
    && Math.hypot(x - PARKING.x, z - PARKING.z) > 9;
  for (let i = 0; i < 2600 && out.length < 230; i++) {
    const x = (r() * 2 - 1) * (SIMCOE.half - 2), z = (r() * 2 - 1) * (SIMCOE.half - 2);
    const d = z - shoreZ(x);
    if (d < 20 || !clear(x, z, 2.5)) continue;
    if (Math.abs(x - 6) < 10 && d < 30) continue;             // the bluff top stays open rock
    out.push({ x: +x.toFixed(2), z: +z.toFixed(2), r: 0.25 + r() * 0.2, h: 7 + r() * 9, kind: r() < 0.6 ? 'pine' : 'birch' });
  }
  // Cedar windbreak: a dense belt on the lake side of Cedar Cove.
  const cove = CAMPS[0];
  for (let k = 0; k < 9; k++) {
    const x = cove.x - 10 + k * 2.5 + (r() - 0.5);
    out.push({ x: +x.toFixed(2), z: +(cove.z - 6 - r() * 1.5).toFixed(2), r: 0.3, h: 5 + r() * 2, kind: 'cedar' });
  }
  return out;
}

/** Granite boulders and ridge blocks as boxes { x, z, w, d, h }. */
export function planRocks() {
  const shelf = CAMPS[1];
  return [
    { x: shelf.x - 4, z: shelf.z - 7, w: 9, d: 2.5, h: 2.6, name: 'granite ridge' },
    { x: shelf.x + 5, z: shelf.z - 6, w: 5, d: 2, h: 2.2, name: 'granite ridge' },
    { x: OBSERVATION[2].x - 3, z: OBSERVATION[2].z + 1, w: 2, d: 2, h: 1.2, name: 'boulder' },
    { x: -20, z: +(shoreZ(-20) + 2).toFixed(2), w: 1.6, d: 1.4, h: 0.9, name: 'boulder' },
    { x: 28, z: +(shoreZ(28) + 2.5).toFixed(2), w: 1.8, d: 1.5, h: 1.0, name: 'boulder' },
  ];
}

// ---- line of sight ---------------------------------------------------------------------------
/**
 * Is `to` visible from `from` (both { x, y, z })? The ray must stay above the terrain and clear
 * of every tree trunk / canopy (cylinder r, height h) and rock box, sampled every 0.5 m.
 */
export function lineOfSight(from, to, { trees = planTrees(), rocks = planRocks() } = {}) {
  const len = Math.hypot(to.x - from.x, to.z - from.z), n = Math.max(2, Math.ceil(len / 0.5));
  for (let i = 1; i < n; i++) {
    const t = i / n, x = from.x + (to.x - from.x) * t, z = from.z + (to.z - from.z) * t, y = from.y + (to.y - from.y) * t;
    if (y < heightAt(x, z) + 0.05) return false;
    for (const tr of trees) {
      const cr = tr.kind === 'birch' ? 1.4 : 1.8;            // trunk plus foliage; cedars are bushy to the ground
      if (Math.hypot(x - tr.x, z - tr.z) < (y < tr.h * 0.35 && tr.kind !== 'cedar' ? tr.r : cr) && y < heightAt(tr.x, tr.z) + tr.h) return false;
    }
    for (const b of rocks) if (Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2 && y < heightAt(b.x, b.z) + b.h) return false;
  }
  return true;
}

/** For each surfacing zone: which observation points see its centre (a head just above water). */
export function visibilityReport(opts = {}) {
  return SURFACING.map((s) => {
    const target = { x: s.x, y: SIMCOE.waterY + 0.6, z: s.z };
    const seenFrom = OBSERVATION.filter((o) => isDry(o.x, o.z)
      && lineOfSight({ x: o.x, y: heightAt(o.x, o.z) + SIMCOE.eye, z: o.z }, target, opts)).map((o) => o.id);
    return { id: s.id, seenFrom };
  });
}

/** How far you can see out over open water from a point (m, up to `max`), looking due north. */
export function viewDistance(o, max = 150, opts = {}) {
  const from = { x: o.x, y: heightAt(o.x, o.z) + SIMCOE.eye, z: o.z };
  let best = 0;
  for (let d = 10; d <= max; d += 10) if (lineOfSight(from, { x: o.x, y: 0.6, z: o.z - d }, opts)) best = d;
  return best;
}

// ---- wayfinding (#450) -------------------------------------------------------------------------
/** The paper map's place names (nav/fieldMap.js reads these too), so every post says what the map says. */
export const PLACE_NAMES = Object.freeze({
  trailhead: 'Parking',
  ...Object.fromEntries(CAMPS.map((c) => [c.id, c.name])),
  ...Object.fromEntries(OBSERVATION.map((o) => [o.id, o.name.replace(/^the /, 'The ')])),
});

/** Nearest point on any of `lines` to (x, z): { x, z, d }. */
function nearestOn(x, z, lines) {
  let best = { d: Infinity };
  for (const pts of lines) for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], abx = b.x - a.x, abz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz || 1)));
    const px = a.x + abx * t, pz = a.z + abz * t, d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { x: px, z: pz, d };
  }
  return best;
}

/**
 * #450 A name post where the trail reaches each place: the three camps, the three lookouts and the parking. Each stands
 * just off the trail on the place's side (1.2 m, or halfway when the place is right on the trail), its board facing the
 * trail so you read it as you arrive. { id, name, x, z, rotY, trail: { x, z } }. No colliders.
 */
export function planPlacePosts() {
  const trails = Object.values(TRAILS);
  // the parking's post stands at the lot's edge between the two trails that leave it (the map board is 3 m west)
  const places = [{ id: 'trailhead', x: PARKING.x - 2.8, z: PARKING.z - 6.4 }, ...CAMPS, ...OBSERVATION];
  return places.map((p) => {
    const t = nearestOn(p.x, p.z, trails), off = Math.min(1.2, t.d / 2);
    const ux = t.d > 1e-6 ? (p.x - t.x) / t.d : 0, uz = t.d > 1e-6 ? (p.z - t.z) / t.d : 1;
    const x = +(t.x + ux * off).toFixed(2), z = +(t.z + uz * off).toFixed(2);
    return { id: p.id, name: PLACE_NAMES[p.id], x, z, rotY: Math.atan2(t.x - x, t.z - z), trail: { x: +t.x.toFixed(2), z: +t.z.toFixed(2) } };
  });
}

/** #450 Where to pitch at each camp: a flat pad on the far side from the fire ring. { id, x, z, w, d, slope }. */
export function planCampPads() {
  return CAMPS.map((c) => {
    const x = c.x - 2.2, z = c.z + (c.sheltered ? -1.2 : 0.8);   // Open Beach's pad sits on the land side, off the wet sand
    const slope = Math.max(Math.abs(heightAt(x + 1.3, z) - heightAt(x - 1.3, z)), Math.abs(heightAt(x, z + 1.1) - heightAt(x, z - 1.1)));
    return { id: c.id, x: +x.toFixed(2), z: +z.toFixed(2), w: 2.6, d: 2.2, slope: +slope.toFixed(3) };
  });
}

/**
 * #450 Low marker posts along the loops so both can be followed at night with the torch: every `every` m, alternating
 * sides `side` m off the centre line. The shore loop's posts carry a pale band, the woods loop and spur a red one.
 * Skips water, the camps, the lookouts and the parking lot. [{ x, z, loop: 'shore' | 'woods' }].
 */
export function planTrailMarkers({ every = 11, side = 1.15 } = {}) {
  const out = [], keep = [...CAMPS, ...OBSERVATION, { x: PARKING.x, z: PARKING.z, pad: 9 }];
  for (const [name, pts] of Object.entries(TRAILS)) {
    const loop = name === 'shoreLoop' ? 'shore' : 'woods';
    let carry = every / 2, k = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
      for (let s = carry; s < L; s += every) {
        let sgn = k++ % 2 ? 1 : -1, x = a.x + ux * s - uz * side * sgn, z = a.z + uz * s + ux * side * sgn;
        carry = s + every - L;
        if (heightAt(x, z) < SIMCOE.waterY + 0.06) {   // the lake side of the beach path is wet sand: use the land side
          sgn = -sgn; x = a.x + ux * s - uz * side * sgn; z = a.z + uz * s + ux * side * sgn;
          if (heightAt(x, z) < SIMCOE.waterY + 0.06) continue;
        }
        if (keep.some((p) => Math.hypot(x - p.x, z - p.z) < (p.pad ?? 6))) continue;
        if (Object.values(TRAILS).some((tr) => distToPolyline(x, z, tr) < side * 0.6)) continue;   // #490 not on the tread where a loop turns its corner
        out.push({ x: +x.toFixed(2), z: +z.toFixed(2), loop });
      }
      if (carry >= L) carry -= L;
    }
  }
  return out;
}
