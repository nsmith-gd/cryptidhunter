// #436 The road behind the car: a gravel concession sideroad ('Line 7 sideroad', a placeholder name) that came in from
// the south. It leaves the widened pull-off where the car is parked, runs back south past a farm gate (the one you
// shut behind you on the way in: walking back down the road stops there) and bends east into the trees and the haze
// before the map's edge, so from the car it reads as a road going somewhere, not a strip ending at the world's rim.
//
// Cross-section (distance d from the centre line): a gravel surface 6 m wide with two wheel ruts and a grassy crown,
// shoulders falling to a ditch each side (its bottom 0.5 m down, 5 m out), the ditch's back slope rising into the
// ground. Wide enough that the ground's 2 m cells carry it. This module is plain data and arithmetic (no three.js), so
// the ground height (oroHeight) and the tests can use it.

export const ORO_ROAD = {
  name: 'Line 7 sideroad',
  // from the pull-off behind the car south, then east along the woods' south edge (the car's nose points north)
  pts: [{ x: -25, z: 309 }, { x: -25, z: 318 }, { x: -24, z: 327 }, { x: -21, z: 336 }, { x: -14, z: 343 }, { x: -4, z: 347.5 }, { x: 10, z: 350 }, { x: 28, z: 351 }, { x: 44, z: 351.5 }],
  half: 3,            // m: the gravel (ruts, crown, shoulders) each side of the centre line
  ditch: 5,           // m out: the ditch's bottom
  depth: 0.5,         // m: how far the ditch bottom sits under the road
  back: 7,            // m out: where the ditch's back slope meets the ground
  crown: 0.06,        // m: the middle stands this proud of the edges (rain runs off into the ditches)
  smooth: 7,          // m: the road's grade is the ground's height averaged over this much road either side
  gate: 26,           // m along the road from its start: the farm gate across it (and its fence off into the woods)
  noDitch: [0, 9],    // m along: no ditch yet (still the pull-off's level gravel), fully dug by the second number
  pullOff: { x: -25, z: 304, rx: 5.6, rz: 9.5 },   // the widened gravel pad the car stands on (an ellipse)
  stopLine: 'Nothing back that way but the drive home.',
};

const segs = (() => {
  const out = []; let s = 0;
  for (let i = 1; i < ORO_ROAD.pts.length; i++) {
    const a = ORO_ROAD.pts[i - 1], b = ORO_ROAD.pts[i], len = Math.hypot(b.x - a.x, b.z - a.z);
    out.push({ a, b, s0: s, len, dx: (b.x - a.x) / len, dz: (b.z - a.z) / len }); s += len;
  }
  return out;
})();
export const ROAD_LEN = segs.reduce((t, g) => t + g.len, 0);
const BOX = (() => {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of ORO_ROAD.pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  return { x0: x0 - 12, x1: x1 + 12, z0: z0 - 12, z1: z1 + 12 };
})();

/** Where (x, z) is from the road: { d (m from the centre line), s (m along), side (+1 / -1: right / left going out) }, or null far off. */
export function roadAt(x, z, max = 12) {
  if (x < BOX.x0 || x > BOX.x1 || z < BOX.z0 || z > BOX.z1) return null;
  let best = null;
  for (const g of segs) {
    const t = Math.max(0, Math.min(g.len, (x - g.a.x) * g.dx + (z - g.a.z) * g.dz));
    const px = g.a.x + g.dx * t, pz = g.a.z + g.dz * t, d = Math.hypot(x - px, z - pz);
    if (d < max && (!best || d < best.d)) best = { d, s: g.s0 + t, side: Math.sign((x - px) * -g.dz + (z - pz) * g.dx) || 1 };
  }
  return best;
}
/** The point s metres along the road and its heading { x, z, dx, dz }. */
export function roadPoint(s) {
  s = Math.max(0, Math.min(ROAD_LEN, s));
  for (const g of segs) if (s <= g.s0 + g.len + 1e-9) { const t = s - g.s0; return { x: g.a.x + g.dx * t, z: g.a.z + g.dz * t, dx: g.dx, dz: g.dz }; }
  const g = segs.at(-1); return { x: g.b.x, z: g.b.z, dx: g.dx, dz: g.dz };
}
/** Near the road (its gravel, shoulders and ditches, plus pad metres): keep trees, rocks and shrubs off. */
export const onRoad = (x, z, pad = 0) => {
  const r = roadAt(x, z, ORO_ROAD.back + pad + 0.5);
  if (r && r.d < ORO_ROAD.back + pad && r.s < ROAD_LEN - 0.01) return true;
  const P = ORO_ROAD.pullOff;
  return ((x - P.x) / (P.rx + pad)) ** 2 + ((z - P.z) / (P.rz + pad)) ** 2 < 1;
};
/** On the pull-off's gravel pad. */
export const onPullOff = (x, z, pad = 0) => { const P = ORO_ROAD.pullOff; return ((x - P.x) / (P.rx + pad)) ** 2 + ((z - P.z) / (P.rz + pad)) ** 2 < 1; };

let GRADE = null;
/**
 * Carve the road into the ground: h is the ground's own height at (x, z); base(x, z) gives that height anywhere (for the
 * road's grade, worked out once along it). Returns the height with the road, its crown, shoulders and ditches cut in.
 */
export function roadHeight(x, z, h, base) {
  const r = roadAt(x, z, ORO_ROAD.back + 0.01);
  if (!r) return h;
  const R = ORO_ROAD;
  if (!GRADE) {   // the grade: the ground along the centre line, averaged so the road rolls gently instead of every knoll
    const n = Math.ceil(ROAD_LEN) + 1, raw = new Float32Array(n);
    for (let i = 0; i < n; i++) { const p = roadPoint(i); raw[i] = base(p.x, p.z); }
    GRADE = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0, c = 0;
      for (let k = -R.smooth; k <= R.smooth; k++) { const j = Math.max(0, Math.min(n - 1, i + k)); s += raw[j]; c++; }
      GRADE[i] = s / c;
    }
  }
  const fi = Math.max(0, Math.min(GRADE.length - 1.001, r.s)), i = Math.floor(fi), g = GRADE[i] + (GRADE[i + 1] - GRADE[i]) * (fi - i);
  const dig = Math.max(0, Math.min(1, (r.s - R.noDitch[0]) / (R.noDitch[1] - R.noDitch[0])));
  const d = r.d;
  let y;
  if (d <= R.half) y = g + R.crown * (1 - (d / R.half) ** 2);                                  // the gravel, crowned
  else if (d <= R.ditch) y = g - R.depth * dig * ((d - R.half) / (R.ditch - R.half));          // the shoulder down into the ditch
  else { const k = (d - R.ditch) / (R.back - R.ditch); y = (g - R.depth * dig) * (1 - k) + h * k; }   // the back slope up to the ground
  // past the far end the cut fades back into the ground (the road runs on out of sight)
  const endFade = Math.max(0, Math.min(1, (ROAD_LEN - r.s) / 6));
  return h + (y - h) * endFade;
}
/** The gate across the road: its middle, the road's heading there and its half-width. */
export function roadGate() {
  const p = roadPoint(ORO_ROAD.gate);
  return { ...p, half: ORO_ROAD.half + 0.35 };
}
