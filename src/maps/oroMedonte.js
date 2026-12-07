import * as THREE from 'three';
import { addYardLight } from './oroYardLight.js';
import { SaguenayKit } from '../art/saguenayKit.js';
import { layOroRocks } from './oroRocks.js';
import { buildTrailSigns } from './trailSigns.js';
import { ribbonGeometry } from './terrainPainter.js';
import { ramp } from '../art/palette.js';
import { distToPolyline } from './forest.js';
import { scrambleRock, markClimbFace } from './scrambleRocks.js';
import { GamePaths, pathRibbon, planeMeshHeight } from './gamePaths.js';

// Level 2: Oro-Medonte woodland (GDD 6.2 L02, 12 "trailhead, hill loops and recognizable ridges",
// G03 gym space; #129). A short daylight trip from the parked car into rolling hardwood-and-pine
// hills that are easy to get turned around in:
//   south   the parked car at the trailhead (start and extraction: walk up to it, E or H)
//   middle  rolling hills and two ridges; the hiking trail runs car -> lower campsite -> through a gap in the
//           middle ridge's cliffs -> upper campsite, with one fork east to the lake shore. A stream runs down from the
//           north-east into the lake.
// #346 Twice the walk (ORO.half 180 -> 360, every place twice as far out): about 470 m from the car to the meadow.
// Greybox cliff bands (ORO_CLIFFS) line the ridges and can't be climbed: they block the straight line, so the trail
// and the Gouger's contour routes both run along them and through their gaps.
//   east    the lake shore (shore point: water to drink and refill, and a wide view across)
//   north   the upper campsite, the Gouger's den under the north ridge, and the feeding meadow
//           on the south-facing slope (with a camera post overlooking it)
// Hills are real: the ground rises up to ~16 m, so uphill walking costs effort, the slopes slow
// you, and sprinting down a steep slope can twist an ankle (minor terrain injury, S08).
// Map, compass, the one trail and the ridges are how you find your way back before dusk.

export const ORO = {
  half: 360,               // #346 180 -> 360
  hillHeight: 20,          // #346 16 -> 20 (the ridges are twice as wide, so their slopes stay walkable)
  lake: { x: 240, z: -20, r: 60, level: -1.2 },
  flatAround: [],          // filled below: spots kept level for props
  dusk: { startMin: 14 * 60 + 30, endMin: 19 * 60 + 40, seconds: 20 * 60, label: 'dusk' },   // 2:30 PM -> 7:40 PM
};

const L = {   // #346 every place twice as far from the middle as before
  car: { x: -20, z: 300 },
  lowerCamp: { x: -120, z: 140 },
  upperCamp: { x: 80, z: -210 },
  den: { x: -90, z: -280 },
  meadow: { x: -20, z: -170 },
  cameraPost: { x: 28, z: -140 },
  shore: { x: 190, z: 14 },
  westRidge: { x: -240, z: 0 },
  forkJunction: { x: -20, z: 0 },   // where the shore branch leaves the trail
  overlookRock: { x: 134, z: 31 },  // #351 the scramble rock up behind the lake overlook (#350)
};
export const ORO_PLACES = { car: 'Car', lowerCamp: 'Lower campsite', upperCamp: 'Upper campsite', shore: 'Lake shore', meadow: 'Meadow', den: 'Rock den' };
// #346 The trail goes on past the lower campsite, through the middle ridge's cliff gap, to the upper campsite; one fork
// at the junction north of the ridge runs east to the lake shore.
const TRAIL = [L.car, { x: -28, z: 256 }, { x: -60, z: 208 }, { x: -104, z: 172 }, L.lowerCamp,
  { x: -88, z: 128 }, { x: -66, z: 100 }, { x: -45, z: 77 }, { x: -34, z: 40 }, L.forkJunction,
  { x: 8, z: -50 }, { x: 40, z: -110 }, { x: 62, z: -170 }, L.upperCamp];
const FORK = [L.forkJunction, { x: 40, z: 6 }, { x: 100, z: 16 }, { x: 150, z: 18 }, L.shore];
export const ORO_TRAILS = [TRAIL, FORK];
const TRAILS = ORO_TRAILS;
const onTrail = (x, z, w) => TRAILS.some((t) => distToPolyline(x, z, t) < w);
// #337 The rocky bank: the first off-trail climb north of the lower campsite, a 5.5 m step of bare rock (slope 0.5, over
// the injury threshold) up to a little shelf, so there is one known place to rush down and turn an ankle.
export const ORO_BANK = { x: -120, foot: 131, top: 120, shelf: 114, back: 100, rise: 5.5, half: 10, edge: 6 };   // #346 moved with the camp
function bankHeight(x, z) {
  const B = ORO_BANK, dx = Math.abs(x - B.x);
  const sx = dx <= B.half ? 1 : Math.max(0, 1 - (dx - B.half) / B.edge);
  if (!sx || z > B.foot || z < B.back) return 0;
  const p = z > B.top ? (B.foot - z) / (B.foot - B.top) : z > B.shelf ? 1 : (z - B.back) / (B.shelf - B.back);
  return B.rise * sx * p;
}
/** #347 Ground steeper than this is bare rock (painted grey, and it takes no prints). */
export const ORO_ROCK_SLOPE = 0.45;
const onBank = (x, z) => Math.abs(x - ORO_BANK.x) < ORO_BANK.half + ORO_BANK.edge + 2 && z < ORO_BANK.foot + 2 && z > ORO_BANK.back - 2;
// #350 The lake overlook: open rocks just north of the shore fork, looking east-south-east over the lake; marshy pools
// and reeds at the shore below it.
export const ORO_OVERLOOK = { x: 142, z: 27, look: { x: 240, z: -20 } };
const MARSH = [{ x: 186, z: 44, r: 3.2 }, { x: 196, z: 40, r: 2.4 }, { x: 179, z: 52, r: 2.6 }, { x: 204, z: 47, r: 2.8 }, { x: 190, z: 55, r: 2 }];
const STREAM = [{ x: 200, z: -340 }, { x: 184, z: -240 }, { x: 156, z: -160 }, { x: 164, z: -90 }, { x: 192, z: -44 }];

// #346 Cliff bands: greybox rock faces 6-10 m high along the ridges, unclimbable (solid colliders), with gaps the trail
// and the Gouger's routes go through. Each: a polyline (x, z) and its gaps as [x0, x1] (or [z0, z1] for a north-south
// band). The middle ridge's south face (trail gap + a second gap east), the north ridge's south face west of the meadow
// (a gap between the meadow and the den), the face behind the upper campsite (the north ridge is open between the two
// north bands: the second way through), and the west ridge's east face.
const midCrest = (x) => 40 - 24 * Math.sin(x / 58);
const along = (x0, x1, step, f) => { const pts = []; for (let x = x0; x <= x1 + 1e-6; x += step) pts.push({ x, z: f(x) }); return pts; };
export const ORO_CLIFFS = [
  // #351 steps: stretches where the band drops to a climbable ~2.6 m rock step (marked: lighter rock, hand-hold notches)
  { name: 'middle ridge cliffs', pts: along(-170, 70, 4, (x) => midCrest(x) + 20), gaps: [[-53, -37], [24, 38]], steps: [[-77, -69], [-21, -13]], axis: 'x' },
  { name: 'north ridge cliffs (west)', pts: along(-190, -30, 4, (x) => -220 + 4 * Math.sin(x / 21)), gaps: [[-100, -86]], steps: [[-146, -138]], axis: 'x' },   // the gap under the den
  { name: 'cliffs behind the upper campsite', pts: along(30, 150, 4, (x) => -238 + 3 * Math.sin(x / 17)), gaps: [], steps: [[100, 108]], axis: 'x' },
  { name: 'west ridge cliffs', pts: along(-80, 90, 4, (z) => -205 + 5 * Math.sin(z / 23)).map((p) => ({ x: p.z, z: p.x })), gaps: [], axis: 'z' },
];
// #352 The Gouger's game paths: four narrow worn lines joined into one loop round the west half of the map, up and down
// the ridges and through three of the cliff gaps (the middle ridge's east gap, the den gap, round the west end of the
// north cliffs). The loop crosses the hiking trail three times (south of the trail gap, north of it, and below the
// upper campsite: the trail's end is inside the loop); the lead signs (#343) sit at those crossings.
const mz = (x, d) => ({ x, z: midCrest(x) + 20 + d });   // d m south (+) / north (-) of the middle ridge's cliff line
export const ORO_GAME_PATHS = [
  { name: 'middle ridge path', pts: [{ x: -160, z: 79 }, mz(-130, 9), mz(-100, 12), { x: -86, z: 102 }, { x: -70, z: 118 }, { x: -56, z: 104 },
    mz(-40, 15), mz(-25, 12), mz(-10, 12), mz(10, 12), mz(30, 12)] },
  { name: 'fork path', pts: [mz(30, 12), mz(31, 0), mz(30, -12), { x: 20, z: 25 }, { x: 0, z: 22 }, { x: -15, z: 20 }, { x: -35, z: 14 }, { x: -32, z: -20 },
    { x: -26, z: -60 }, { x: -28, z: -100 }, { x: -24, z: -140 }, { x: -20, z: -168 }] },
  { name: 'north ridge path', pts: [{ x: -20, z: -168 }, { x: 5, z: -152 }, { x: 30, z: -132 }, { x: 62, z: -138 }, { x: 82, z: -165 }, { x: 96, z: -195 },
    { x: 90, z: -222 }, { x: 55, z: -226 }, { x: 20, z: -222 }, { x: -10, z: -212 }, { x: -45, z: -207 }, { x: -70, z: -208 }, { x: -88, z: -210 },
    { x: -93, z: -226 }, { x: -97, z: -244 }, { x: -125, z: -242 }, { x: -160, z: -240 }, { x: -188, z: -234 }] },
  { name: 'west ridge path', pts: [{ x: -188, z: -234 }, { x: -207, z: -212 }, { x: -200, z: -180 }, { x: -192, z: -130 }, { x: -188, z: -90 },
    { x: -190, z: -40 }, { x: -188, z: 10 }, { x: -186, z: 55 }, { x: -176, z: 80 }] },
];
export const ORO_GAME = new GamePaths(ORO_GAME_PATHS);
// #352 Boulder steps on the paths (loop arc, height): a low rock across the line you hop (Space) or, the taller ones,
// scramble (#351). The Gouger hops them (left out of its nav grid).
export const ORO_PATH_STEPS = [[60, 0.8], [215, 1.4], [470, 0.8], [700, 1.4], [905, 0.8], [1150, 0.9]];

/** Cliff segments [{ a, b, cliff }] (gaps left out). */
export function cliffSegments() {
  const out = [];
  for (const c of ORO_CLIFFS) for (let i = 1; i < c.pts.length; i++) {
    const a = c.pts[i - 1], b = c.pts[i], m = c.axis === 'x' ? (a.x + b.x) / 2 : (a.z + b.z) / 2;
    if (c.gaps.some(([g0, g1]) => m > g0 && m < g1)) continue;
    out.push({ a, b, cliff: c, step: !!c.steps?.some(([s0, s1]) => m > s0 && m < s1) });
  }
  return out;
}
const SEGS = cliffSegments();
/** #346 Each cliff block: its box (centre, length along the band, height from foot, thickness, angle), an optional
 *  ledge height (fraction of h), and its solid colliders (two per block, so a slanted block's AABBs stay thin). */
export function cliffBlocks(heightAt = oroHeight) {
  const rnd = mulberry32(346), out = [];
  for (const { a, b, step } of SEGS) {
    const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, len = Math.hypot(b.x - a.x, b.z - a.z) + 0.6, ang = Math.atan2(b.z - a.z, b.x - a.x);
    const foot = Math.min(heightAt(a.x, a.z), heightAt(b.x, b.z), heightAt(x, z)) - 1.5;
    let top = Math.max(heightAt(a.x, a.z), heightAt(b.x, b.z)) + 6 + rnd() * 4, thick = 3 + rnd() * 1.5;
    let sides = null;
    if (step) {   // #351 a climbable step: ~2.6 m above the lower side's ground, at least 0.6 m above the upper side's
      const nx = -(b.z - a.z) / (len - 0.6), nz = (b.x - a.x) / (len - 0.6), o = thick / 2 + 0.8;
      const lo = Math.min(heightAt(x + nx * o, z + nz * o), heightAt(x - nx * o, z - nz * o)), hi = Math.max(heightAt(x + nx * o, z + nz * o), heightAt(x - nx * o, z - nz * o));
      top = Math.max(lo + 2.5 + rnd() * 0.3, hi + 0.6);
      sides = { nx, nz, o: thick / 2, lo, hi };
    }
    const h = top - foot;
    const alt = rnd() < 0.5, ledge = rnd() < 0.3 ? 0.45 + rnd() * 0.2 : 0;
    const boxes = [0.25, 0.75].map((t) => {
      const cx = a.x + (b.x - a.x) * t, cz = a.z + (b.z - a.z) * t;
      const hx = Math.abs(Math.cos(ang)) * len / 4 + Math.abs(Math.sin(ang)) * thick / 2, hz = Math.abs(Math.sin(ang)) * len / 4 + Math.abs(Math.cos(ang)) * thick / 2;
      return new THREE.Box3(new THREE.Vector3(cx - hx, Math.min(0, foot) - 1, cz - hz), new THREE.Vector3(cx + hx, top, cz + hz));
    });
    for (const bx of boxes) bx.userData = { climb: !!step, cliff: true };
    out.push({ x, z, len, ang, foot, h, thick, alt: step ? false : alt, ledge: step ? 0 : ledge, boxes, step: !!step, sides });
  }
  return out;
}
const BANDS = ORO_CLIFFS.map((c) => ({ c, x0: Math.min(...c.pts.map((p) => p.x)), x1: Math.max(...c.pts.map((p) => p.x)), z0: Math.min(...c.pts.map((p) => p.z)), z1: Math.max(...c.pts.map((p) => p.z)), segs: SEGS.filter((s) => s.cliff === c) }));
/** Distance to the nearest cliff face (Infinity beyond `r` - a quick bounding-box reject keeps heightAt cheap). */
function cliffDist(x, z, r = 12) {
  let d = Infinity;
  for (const B of BANDS) {
    if (x < B.x0 - r || x > B.x1 + r || z < B.z0 - r || z > B.z1 + r) continue;
    for (const { a, b } of B.segs) {
      if (Math.abs(x - a.x) > r + 5 && Math.abs(x - b.x) > r + 5 && B.c.axis === 'x') continue;
      if (Math.abs(z - a.z) > r + 5 && Math.abs(z - b.z) > r + 5 && B.c.axis === 'z') continue;
      d = Math.min(d, distToPolyline(x, z, [a, b]));
    }
  }
  return d;
}
const nearCliff = (x, z, r) => cliffDist(x, z, r) < r;
// heightAt reads the cliff distance a lot (the knoll easing): a 2 m table of it, clamped at 30 m, built on first use.
let CALM = null;
const CALM_STEP = 2, CALM_N = Math.ceil((ORO.half * 2) / CALM_STEP) + 1;
function cliffDistSmooth(x, z) {
  if (!CALM) { CALM = new Float32Array(CALM_N * CALM_N); for (let j = 0; j < CALM_N; j++) for (let i = 0; i < CALM_N; i++) CALM[j * CALM_N + i] = Math.min(30, cliffDist(-ORO.half + i * CALM_STEP, -ORO.half + j * CALM_STEP, 30)); }
  const fx = Math.max(0, Math.min(CALM_N - 1.001, (x + ORO.half) / CALM_STEP)), fz = Math.max(0, Math.min(CALM_N - 1.001, (z + ORO.half) / CALM_STEP));
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * CALM_N + i;
  return (CALM[k] * (1 - u) + CALM[k + 1] * u) * (1 - v) + (CALM[k + CALM_N] * (1 - u) + CALM[k + CALM_N + 1] * u) * v;
}

// Each spot kept level (radius, flat to ground height there): car park at 0.
const FLAT = [[L.car, 18, 0], [L.lowerCamp, 9], [L.upperCamp, 9], [L.den, 7], [L.shore, 6], [L.cameraPost, 2.5]];

/** Raw hills: two east-west ridges, a valley, random knolls, sloping down to the lake in the east. */
function rawHeight(x, z) {
  const H = ORO.hillHeight;
  let h = 0;
  h += H * 0.8 * Math.exp(-(((z + 250) / 64) ** 2)) * (0.75 + 0.25 * Math.sin(x / 74));       // north ridge
  h += H * 0.55 * Math.exp(-(((z - midCrest(x)) / 52) ** 2));                                 // middle ridge
  h += H * 0.45 * Math.exp(-((((x + 240) / 60) ** 2) + ((z / 140) ** 2)));                    // west ridge
  // #346 the knolls are damped near the cliffs, so a cliff's foot is a plain walkable slope (never sprain-steep)
  const calm = 1 - 0.7 * Math.max(0, Math.min(1, 1 - (cliffDistSmooth(x, z) - 3) / 26));   // eased over 26 m so the easing adds no slope of its own
  h += calm * (2.2 * Math.sin(x / 23 + 1.3) * Math.cos(z / 19 - 0.4) + 1.4 * Math.sin((x + z) / 13));    // knolls
  h += calm * 3 * Math.sin(x / 47 + 0.6) * Math.cos(z / 41 + 1.1);                                        // #346 broad swells
  const lk = ORO.lake, d = Math.hypot(x - lk.x, z - lk.z);
  const toLake = Math.max(0, Math.min(1, (d - lk.r) / 60));                                      // shore slope
  // #358 Inside the shoreline the bed shelves away: ankle-deep at the edge, over your head about 7 m out, 3.4 m
  // under the surface past 18 m. You can wade in and swim (no invisible wall).
  const shelf = d < lk.r ? WATER.lakeDrop * smooth01((lk.r - d) / WATER.lakeShelf) : 0;
  return h * toLake + (1 - toLake) * lk.level - shelf;
}
const smooth01 = (t) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };

// #358 Water. The lake's surface is level; the stream runs in a channel cut into the hill (a flat bed 3 m wide, banks
// up to the hillside 4 m out, a low lip on the downhill side), its surface 0.45 m above the bed and 0.55 m under the
// bank tops. Depth decides everything: wading below SWIM (slow, tiring), swimming above it.
export const WATER = {
  lakeY: ORO.lake.level + 0.55,   // the lake's surface (where the old sheet sat)
  lakeDrop: 2.8, lakeShelf: 18,   // how far the bed falls inside the shoreline, and over how many metres
  bed: 1.6, bank: 4.0, blend: 7.0, cut: 1.0, depth: 0.45, lip: 0.15,   // the stream channel (metres)
  swim: 1.3,                      // deeper than this you float and swim (your eyes would be 0.3 m above the water)
};
/** Nearest point on the stream's line: distance, the point, and the hill's height there before the cut. */
function streamNear(x, z) {
  let best = Infinity, bx = 0, bz = 0;
  for (let i = 0; i < STREAM.length - 1; i++) {
    const a = STREAM[i], b = STREAM[i + 1], dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    const px = a.x + dx * t, pz = a.z + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; bx = px; bz = pz; }
  }
  return { d: best, x: bx, z: bz };
}
/** The stream's channel cut into height h at (x, z), plus the stream's surface there (null away from it). */
function streamCut(x, z, h) {
  const n = streamNear(x, z);
  if (n.d >= WATER.blend) return { h, surface: null };
  const lk = ORO.lake, inLake = Math.max(0, Math.min(1, (Math.hypot(x - lk.x, z - lk.z) - lk.r) / 10));   // fades out where it meets the lake
  if (inLake <= 0) return { h, surface: null };
  const c = rawHeight(n.x, n.z), bed = c - WATER.cut, top = Math.max(h, c + WATER.lip);
  const cut = n.d <= WATER.bed ? bed : n.d <= WATER.bank ? bed + (top - bed) * smooth01((n.d - WATER.bed) / (WATER.bank - WATER.bed))
    : top + (h - top) * smooth01((n.d - WATER.bank) / (WATER.blend - WATER.bank));
  return { h: h + (cut - h) * inLake, surface: n.d < WATER.bank ? bed + WATER.depth : null };
}

let FLAT_H = null;
export function oroHeight(x, z) {
  let h = rawHeight(x, z);
  FLAT_H ??= FLAT.map(([p, , level]) => level ?? rawHeight(p.x, p.z));   // (each spot's level, worked out once)
  for (let f = 0; f < FLAT.length; f++) {
    const [p, r] = FLAT[f], d = Math.hypot(x - p.x, z - p.z);
    if (d >= r * 1.8) continue;
    const k = Math.max(0, Math.min(1, (d - r) / (r * 0.8)));
    const target = FLAT_H[f];
    h = target + (h - target) * k;
  }
  return streamCut(x, z, h).h + bankHeight(x, z);   // #337 the bank; #358 the stream's channel
}

/**
 * #358 The water at (x, z): { surface, depth, kind } where depth is surface minus the ground, or null on dry land.
 * kind: 'lake' | 'stream'.
 */
export function oroWaterAt(x, z) {
  const g = oroHeight(x, z), lk = ORO.lake, dl = Math.hypot(x - lk.x, z - lk.z);
  if (dl < lk.r + 4 && WATER.lakeY - g > 0.03) return { surface: WATER.lakeY, depth: WATER.lakeY - g, kind: 'lake' };
  const st = streamCut(x, z, 0).surface;   // (only the surface: the cut of a zero height is unused)
  if (st !== null && st - g > 0.03) return { surface: st, depth: st - g, kind: 'stream' };
  return null;
}

export function buildOroMedonteMap(scene) {
  const H = ORO.half;
  const colliders = [], climbables = [], unclimbable = [];   // #351 scramble rocks / the cliff bands that refuse
  const rng = mulberry32(2002);
  const heightAt = oroHeight;
  // Colliders run from y = 0 to the object's top above the ground (so the nav grid and the
  // player both see them on hills).
  const solid = (x0, z0, x1, z1, top) => colliders.push(new THREE.Box3(new THREE.Vector3(x0, Math.min(0, heightAt((x0 + x1) / 2, (z0 + z1) / 2)) - 1, z0), new THREE.Vector3(x1, top, z1)));

  // --- #350 Rocks: the trail's stones and steps, walls with openings, boulder fields, the overlook ------------------------
  // (laid first: the ground colours, the trees and the ground types all read the rock mask)
  const kit = new SaguenayKit(2002);   // #350 the Saguenay kit: the forest kit's pines plus the rock-and-woods pieces (#349)
  const lkR = ORO.lake.r;
  const keepOut = (x, z, pad = 0) => Math.abs(x) > H - 6 || Math.abs(z) > H - 6
    || FLAT.some(([p, r]) => Math.hypot(x - p.x, z - p.z) < r + 4 + pad)
    || Math.hypot(x - L.meadow.x, z - L.meadow.z) < 24 + pad || Math.hypot(x - ORO.lake.x, z - ORO.lake.z) < lkR + 6 + pad
    || distToPolyline(x, z, STREAM) < 5 + pad || nearCliff(x, z, 4 + pad) || onBank(x, z) || (Math.abs(x - ORO_BANK.x) < ORO_BANK.half + ORO_BANK.edge + 6 + pad && z < ORO_BANK.foot + 8 + pad && z > ORO_BANK.back - 6)
    || Math.hypot(x - L.den.x, z - L.den.z) < 12 + pad || Math.hypot(x - L.cameraPost.x, z - L.cameraPost.z) < 6 + pad
    || Math.hypot(x - ORO_OVERLOOK.x, z - ORO_OVERLOOK.z) < 9 + pad || MARSH.some((m) => Math.hypot(x - m.x, z - m.z) < m.r + 4 + pad)
    || ORO_GAME.near(x, z, 2.5 + pad);   // #352 the game paths stay open
  const extraTrees = [];
  const rocks = layOroRocks({ kit, heightAt, trails: TRAILS, keepOut, addTree: (x, z) => extraTrees.push({ x, z }), overlook: ORO_OVERLOOK, rand: mulberry32(350), half: H });
  colliders.push(...rocks.colliders);
  const mask = rocks.mask;

  // --- Ground: one low-poly sheet, flat-shaded, coloured by height and slope from the palette ---
  const seg = 300;   // #346 a 720 m sheet: ~2.4 m cells
  const geo = new THREE.PlaneGeometry(H * 2, H * 2, seg, seg).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const c = new THREE.Color(), grass = [ramp('grass', 2), ramp('grass', 3), ramp('moss', 3)], dirt = ramp('dirt', 3), rock = ramp('rock', 3), sand = ramp('dirt', 5);
  const litter = [ramp('litter', 2), ramp('litter', 3), ramp('dirt', 3), ramp('moss', 2)];   // #350 red-brown leaf litter, soil and moss under the woods
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = heightAt(x, z);
    pos.setY(i, y);
    const slope = Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2;
    const lk = Math.hypot(x - ORO.lake.x, z - ORO.lake.z) - ORO.lake.r;
    const tread = onTrail(x, z, 2.2);
    const bankFace = onBank(x, z) && slope > 0.3;   // #337 the bank's whole face reads as rock
    const scree = nearCliff(x, z, 4);               // #346 bare rock along the cliff feet
    const meadow = Math.hypot(x - L.meadow.x, z - L.meadow.z) < 24 || FLAT.some(([p, r]) => Math.hypot(x - p.x, z - p.z) < r);
    c.set(lk < 4 ? sand : tread ? dirt : slope > ORO_ROCK_SLOPE || bankFace || scree || mask.at(x, z) === 1 ? rock
      : meadow ? grass[(Math.floor(x / 7) + Math.floor(z / 9) + i) % 3] : litter[(Math.floor(x / 5) * 3 + Math.floor(z / 7) + i) % 4]);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  ground.receiveShadow = true;
  ground.name = 'oro-terrain';
  scene.add(ground);
  // #352 The game paths: a faint brown worn line over the ground (no slabs), and their boulder steps.
  scene.add(pathRibbon(ORO_GAME, planeMeshHeight(heightAt, H, seg), { color: ramp('dirt', 5) }));   // worn, paler than the litter

  // --- Lake and stream -------------------------------------------------------------------------
  const lake = new THREE.Mesh(new THREE.CircleGeometry(ORO.lake.r + 4, 48).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: ramp('water', 4), roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.88 }));
  lake.position.set(ORO.lake.x, ORO.lake.level + 0.55, ORO.lake.z);
  lake.name = 'lake';
  scene.add(lake);
  // #358 resampled every 1.5 m so the surface follows its channel down the hill (5 points 100 m apart cut through it)
  const streamPts = [];
  for (let i = 0; i < STREAM.length - 1; i++) {
    const a = STREAM[i], b = STREAM[i + 1], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1.5);
    for (let k = 0; k < n; k++) streamPts.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n });
  }
  streamPts.push({ ...STREAM[STREAM.length - 1] });
  const stream = new THREE.Mesh(ribbonGeometry(streamPts, 3, 0, 4), new THREE.MeshStandardMaterial({ color: ramp('water', 4), roughness: 0.15, transparent: true, opacity: 0.85, depthWrite: false }));
  // #358 The surface sits in its channel, 0.55 m under the bank tops (it used to be draped on the hills, a sheet on top).
  { const p = stream.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, streamCut(x, z, 0).surface ?? heightAt(x, z) + 0.06); } p.needsUpdate = true; }
  stream.name = 'stream';
  scene.add(stream);
  // #358 No wall round the deep water: you can wade in and swim.

  // #350 The overlook's view: no trees in a cone from it to the lake, so the water shows through a gap in the woods.
  const overlookView = (x, z) => {
    const O = ORO_OVERLOOK, dx = x - O.x, dz = z - O.z, d = Math.hypot(dx, dz), lx = O.look.x - O.x, lz = O.look.z - O.z;
    if (d < 4 || d > Math.hypot(lx, lz)) return d < 4;
    return (dx * lx + dz * lz) / (d * Math.hypot(lx, lz)) > Math.cos(0.42);
  };
  // --- Trees: mixed pine and bare hardwood, dense off-trail; young pines fill the understory ----
  const clear = (x, z) => onTrail(x, z, 3.5) || nearCliff(x, z, 3.5) || FLAT.some(([p, r]) => Math.hypot(x - p.x, z - p.z) < r + 2)
    || Math.hypot(x - ORO.lake.x, z - ORO.lake.z) < ORO.lake.r + 3 || distToPolyline(x, z, STREAM) < 3
    || Math.hypot(x - L.meadow.x, z - L.meadow.z) < 22 || onBank(x, z)   // #337 the bank stays bare rock
    || mask.at(x, z) || mask.at(x + 1, z) || mask.at(x - 1, z) || mask.at(x, z + 1) || mask.at(x, z - 1)   // #350 not inside a rock
    || overlookView(x, z) || MARSH.some((m) => Math.hypot(x - m.x, z - m.z) < m.r + 2) || ORO_GAME.near(x, z, 2);   // #352
  const pineKeys = kit.variants('pine'), youngKeys = kit.variants('youngPine');
  const rnd = (a, b) => a + rng() * (b - a);
  let trees = 0;
  const SP = 7;   // #346 a bigger map: a little sparser (still dense off-trail), so the tree and collider counts stay sane
  for (let gx = -H + 4; gx < H - 4; gx += SP) for (let gz = -H + 4; gz < H - 4; gz += SP) {
    const x = gx + (rng() - 0.5) * SP * 0.85, z = gz + (rng() - 0.5) * SP * 0.85;
    if (clear(x, z)) continue;
    const y = heightAt(x, z), h = rnd(9, 19), r = rnd(0.22, 0.5);
    const snag = rng() < 0.18;             // bare hardwoods and dead snags between the pines
    if (snag) kit.add(rng() < 0.5 ? 'snag:0' : 'snag:1', x, y, z, rng() * 6.28, [h * 0.9, h * 0.85, h * 0.9]);
    else {
      const v = rnd(0.7, 1), warm = rnd(-0.04, 0.1);
      kit.add(pineKeys[Math.floor(rng() * pineKeys.length)], x, y, z, rng() * 6.28, [h * rnd(0.85, 1.1), h, h * rnd(0.85, 1.1)],
        { x: rnd(-0.04, 0.04), z: rnd(-0.04, 0.04) }, new THREE.Color(v * (1 + warm), v, v * (1 - warm)));
    }
    solid(x - r, z - r, x + r, z + r, y + h);
    trees++;
  }
  // #350 dense trees close behind the trail's rock walls
  for (const { x, z } of extraTrees) {
    if (clear(x, z)) continue;
    const y = heightAt(x, z), h = rnd(10, 18), r = rnd(0.25, 0.45);
    if (rng() < 0.35) kit.add(`birch:${rng() < 0.5 ? 0 : 1}`, x, y, z, rng() * 6.28, rnd(0.85, 1.25));
    else kit.add(pineKeys[Math.floor(rng() * pineKeys.length)], x, y, z, rng() * 6.28, [h * rnd(0.85, 1.1), h, h * rnd(0.85, 1.1)]);
    solid(x - r, z - r, x + r, z + r, y + h);
    trees++;
  }
  for (let i = 0, n = 0; i < 12000 && n < 1800; i++) {
    const x = rnd(-H + 4, H - 4), z = rnd(-H + 4, H - 4);
    if (clear(x, z)) continue;
    const y = heightAt(x, z);
    kit.add(youngKeys[Math.floor(rng() * youngKeys.length)], x, y, z, rng() * 6.28, rnd(2.4, 5.5));
    n++;
  }
  for (let i = 0, n = 0; i < 24000 && n < 6000; i++) {
    const x = rnd(-H + 3, H - 3), z = rnd(-H + 3, H - 3);
    if (onTrail(x, z, 1.6) || nearCliff(x, z, 1.5) || Math.hypot(x - ORO.lake.x, z - ORO.lake.z) < ORO.lake.r || mask.at(x, z)) continue;
    const inMeadow = Math.hypot(x - L.meadow.x, z - L.meadow.z) < 22;
    const key = inMeadow ? (rng() < 0.7 ? 'grass:1' : 'grass:0') : rng() < 0.5 ? 'fern:0' : rng() < 0.5 ? 'bush:0' : 'grass:0';
    kit.add(key, x, heightAt(x, z), z, rng() * 6.28, rnd(0.8, 1.5));
    n++;
  }
  const rockProps = [];   // #347 { x, z, r }: rocks that count as bare rock for the sign trail (#350's rock mask counts too)
  // #350 Marshy pools and reeds at the shore below the overlook (the director's wetland render).
  {
    const poolMat = new THREE.MeshStandardMaterial({ color: ramp('water', 3), roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.85 });
    for (const m of MARSH) {
      const pool = new THREE.Mesh(new THREE.CircleGeometry(m.r, 9).rotateX(-Math.PI / 2), poolMat);
      pool.position.set(m.x, heightAt(m.x, m.z) + 0.05, m.z); pool.name = 'marsh-pool'; scene.add(pool);
      for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283 + rng(), d = m.r + rnd(0.2, 1.4); const x = m.x + Math.cos(a) * d, z = m.z + Math.sin(a) * d; kit.add(`reeds:${k % 2}`, x, heightAt(x, z), z, rng() * 6.28, rnd(0.8, 1.3)); }
    }
    for (let k = 0; k < 70; k++) {   // reeds along the lake's north-west rim, below the overlook
      const a = rnd(1.9, 2.9), d = ORO.lake.r + rnd(0, 6), x = ORO.lake.x + Math.cos(a) * d, z = ORO.lake.z + Math.sin(a) * d;
      kit.add(`reeds:${k % 2}`, x, heightAt(x, z), z, rng() * 6.28, rnd(0.8, 1.4));
    }
  }
  kit.build(scene);

  // --- #346 Cliff bands: blocky rock faces on the ridges, a ledge now and then, solid from foot to top ----------------
  {
    const rockMat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true });
    const rockA = rockMat(ramp('rock', 2)), rockB = rockMat(ramp('rock', 3)), rockStep = rockMat(ramp('rock', 5));
    const group = new THREE.Group(); group.name = 'oro-cliffs';
    for (const c of cliffBlocks()) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(c.len, c.h, c.thick), c.step ? rockStep : c.alt ? rockB : rockA);
      if (c.step) {   // #351 marked: hand-hold notches and a root on both faces
        for (const sd of [1, -1]) markClimbFace(group, { cx: c.x + c.sides.nx * c.sides.o * sd, cz: c.z + c.sides.nz * c.sides.o * sd, nx: c.sides.nx * sd, nz: c.sides.nz * sd, width: c.len - 0.6,
          y0: sd === 1 ? Math.min(c.sides.lo, c.sides.hi) : Math.min(c.sides.lo, c.sides.hi), y1: c.foot + c.h, seed: Math.round(Math.abs(c.x * 13 + c.z * 7)) + (sd > 0 ? 1 : 2) });
        climbables.push(...c.boxes);
      } else unclimbable.push(...c.boxes);
      m.position.set(c.x, c.foot + c.h / 2, c.z); m.rotation.y = -c.ang; m.castShadow = m.receiveShadow = true; group.add(m);
      if (c.ledge) {   // a ledge part way up (out of reach)
        const l = new THREE.Mesh(new THREE.BoxGeometry(c.len * 0.8, 0.6, c.thick + 1.6), rockB);
        l.position.set(c.x, c.foot + c.h * c.ledge, c.z); l.rotation.y = -c.ang; l.castShadow = l.receiveShadow = true; group.add(l);
      }
      colliders.push(...c.boxes);
    }
    scene.add(group);
  }
  // #351 Two lone scramble rocks: a step up the rocky bank's face (off the trail, a shortcut onto its shelf), and a
  // flat-topped outcrop just behind the lake overlook's shelf (#350), climbed from the fork side for the high view.
  scrambleRock(scene, colliders, climbables, heightAt, { x: ORO_BANK.x, z: ORO_BANK.top + 1, w: 4, d: 6, h: 2.6, face: '+z', name: 'scramble:bank' });
  const pathSteps = ORO_PATH_STEPS.map(([s, h], i) => {
    const p = ORO_GAME.at(s), ang = Math.atan2(p.dx, p.dz);
    if (h > 1.2) {   // scramble: a marked rock, faced from the lower side
      const up = heightAt(p.x + p.dx * 2, p.z + p.dz * 2) >= heightAt(p.x - p.dx * 2, p.z - p.dz * 2) ? 1 : -1;
      const face = Math.abs(p.dx) > Math.abs(p.dz) ? (p.dx * up > 0 ? '-x' : '+x') : (p.dz * up > 0 ? '-z' : '+z');
      const b = scrambleRock(scene, colliders, climbables, heightAt, { x: p.x, z: p.z, w: 2.6, d: 2.6, h, face, name: `scramble:game-path-${i}` });
      b.userData.navSkip = true;
      return { s, h, x: p.x, z: p.z, box: b, climb: true };
    }
    const y0 = Math.min(heightAt(p.x - 1.3, p.z - 1.3), heightAt(p.x + 1.3, p.z + 1.3), heightAt(p.x - 1.3, p.z + 1.3), heightAt(p.x + 1.3, p.z - 1.3)) - 0.3;
    const top = Math.max(heightAt(p.x - p.dx * 0.8, p.z - p.dz * 0.8), heightAt(p.x + p.dx * 0.8, p.z + p.dz * 0.8)) + h;
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: ramp('rock', 3), roughness: 0.95, flatShading: true }));
    m.scale.set(1.3, (top - y0) / 2, 0.75); m.rotation.y = ang; m.position.set(p.x, (top + y0) / 2, p.z); m.castShadow = m.receiveShadow = true;
    m.name = `game-path-step-${i}`; scene.add(m);
    const b = new THREE.Box3(new THREE.Vector3(p.x - 1.1, y0, p.z - 1.1), new THREE.Vector3(p.x + 1.1, top, p.z + 1.1));
    b.userData = { navSkip: true, name: m.name };
    colliders.push(b);
    return { s, h, x: p.x, z: p.z, box: b, climb: false };
  });
  scrambleRock(scene, colliders, climbables, heightAt, { x: 134, z: 31, w: 5, d: 5, h: 2.8, face: '-x', name: 'scramble:lake-overlook' });

  // --- Landmarks -------------------------------------------------------------------------------
  const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true });
  const at = (m, x, z, dy = 0) => { m.position.set(x, heightAt(x, z) + dy, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  // Two campsites: a fire ring, a log bench and a tent pad each.
  const campsite = (p, name) => {
    const ring = at(new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.18, 5, 10).rotateX(Math.PI / 2), mat(ramp('rock', 3))), p.x, p.z, 0.12);
    ring.name = `${name}-firering`;
    at(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 3, 7).rotateZ(Math.PI / 2), mat(ramp('wood', 3))), p.x + 2.4, p.z + 0.5, 0.3);
    const tent = at(new THREE.Mesh(new THREE.ConeGeometry(1.6, 1.7, 4), mat(ramp('litter', 4))), p.x - 3, p.z - 2.5, 0.85);
    tent.rotation.y = Math.PI / 4;
    solid(p.x - 4.3, p.z - 3.8, p.x - 1.7, p.z - 1.2, heightAt(p.x, p.z) + 1.7);
  };
  campsite(L.lowerCamp, 'lower-camp'); campsite(L.upperCamp, 'upper-camp');
  // The car: a parked hatchback at the trailhead (the hunt's extraction van sits beside it).
  // Den: a rock overhang with a flattened bed of grass.
  const denRock = at(new THREE.Mesh(new THREE.BoxGeometry(7, 3, 4), mat(ramp('rock', 2))), L.den.x, L.den.z - 3.5, 1.5);
  denRock.name = 'gouger-den';
  solid(L.den.x - 3.5, L.den.z - 5.5, L.den.x + 3.5, L.den.z - 1.5, heightAt(L.den.x, L.den.z) + 3);
  at(new THREE.Mesh(new THREE.CircleGeometry(1.8, 9).rotateX(-Math.PI / 2), mat(ramp('grass', 5))), L.den.x, L.den.z, 0.04).name = 'den-bed';
  // Camera post: a waist-high stake looking down into the meadow (best spot for a trail camera).
  const post = at(new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.3, 0.14), mat(ramp('wood', 4))), L.cameraPost.x, L.cameraPost.z, 0.65);
  post.name = 'camera-post';
  const flag = at(new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.18), new THREE.MeshStandardMaterial({ color: ramp('warm', 3), side: THREE.DoubleSide })), L.cameraPost.x + 0.2, L.cameraPost.z, 1.2);
  flag.name = 'camera-post-flag';
  // Shore point: a flat granite slab at the water's edge.
  at(new THREE.Mesh(new THREE.CylinderGeometry(3, 3.4, 0.6, 8), mat(ramp('rock', 4))), L.shore.x, L.shore.z, 0.2).name = 'shore-slab';

  const places = Object.entries(ORO_PLACES).map(([id, name]) => ({ id, name, ...L[id] }));
  const signs = buildTrailSigns(scene, colliders, { trails: TRAILS, places: places.filter((p) => ['car', 'lowerCamp', 'upperCamp', 'shore'].includes(p.id)), home: 'car', heightAt });

  const lk = ORO.lake;
  // #358 Water by depth: wading up to WATER.swim, swimming deeper. The marsh pools stay ankle-deep shallows.
  const surfaceAt = (x, z) => {
    const w = oroWaterAt(x, z);
    if (w) return w.depth > WATER.swim ? 'deep' : 'shallow';
    return MARSH.some((m) => Math.hypot(x - m.x, z - m.z) < m.r) ? 'shallow' : 'dry';
  };
  // Your feet: on the bed while you can stand, at the surface once you're swimming (the swim's eye height sits on it).
  const floorAt = (x, z) => { const w = oroWaterAt(x, z); return w && w.depth > WATER.swim ? w.surface : heightAt(x, z); };
  // #350 Ground type underfoot, for prints and footsteps: 'rock' (a rock's top, the trail's stones and steps, bare rock
  // faces, cliff scree), 'mud' (shallows, marsh, the stream and lake edges), 'soil' (the trail's packed dirt, campsites,
  // the car park, the meadow), 'leaf' (leaf litter: the forest floor everywhere else). feetY: standing height, if known
  // (above the ground means on top of something: a rock).
  const groundTypeAt = (x, z, feetY = null) => {
    const y = heightAt(x, z), m = mask.at(x, z);
    if (feetY !== null && feetY > y + 0.12 && m) return 'rock';
    const d = Math.hypot(x - lk.x, z - lk.z);
    if (d < lk.r + 6 || distToPolyline(x, z, STREAM) < 3 || MARSH.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 1.5)) return 'mud';
    if (m || (outcrops.length && onOutcrop(x, z))) return 'rock';   // #347 the outcrops across the Gouger's route too
    if (nearCliff(x, z, 4) || (onBank(x, z) && slopeAt(x, z) > 0.3) || slopeAt(x, z) > 0.45) return 'rock';
    if (onTrail(x, z, 2.2) || FLAT.some(([p, r]) => Math.hypot(x - p.x, z - p.z) < r) || Math.hypot(x - L.meadow.x, z - L.meadow.z) < 24) return 'soil';
    return 'leaf';
  };
  // Shallow water slows you (0.65) and costs more. Slopes are the player's job now (#338: player.slopeHeightAt, SLOPE in
  // player.js): uphill slows you and drains stamina, downhill doesn't, so the cost depends on which way you're going.
  // #358 Wading slows you more the deeper it gets (0.75 at the ankle, 0.5 at the waist); swimming is 0.4.
  const speedAt = (x, z) => {
    const w = oroWaterAt(x, z);
    if (!w) return surfaceAt(x, z) === 'shallow' ? 0.75 : 1;
    return w.depth > WATER.swim ? 0.4 : 0.75 - 0.25 * Math.min(1, w.depth / 1.0);
  };
  const slopeAt = (x, z) => Math.hypot(heightAt(x + 0.8, z) - heightAt(x - 0.8, z), heightAt(x, z + 0.8) - heightAt(x, z - 0.8)) / 1.6;
  // #347 What the ground is underfoot, the same rule that paints it: 'rock' (bare slopes over 0.45, the rocky bank's
  // face, the scree at the cliff feet, boulders, the den rock and the shore slab) or 'soil' (leaf litter and grass, the
  // dirt trail and campsites, mud, stream banks and the lake's sandy edge). Soft ground takes prints; rock doesn't.
  rockProps.push({ x: L.shore.x, z: L.shore.z, r: 3.4 }, { x: L.den.x, z: L.den.z - 3.5, r: 3.8 });
  // #347 Bare-rock outcrops across the Gouger's route (levelFlow lays them each trip, just past the first lead signs), so
  // its trail really does break on rock near the start and pick up again on the soil beyond.
  const outcrops = [], outcropGroup = new THREE.Group(); outcropGroup.name = 'outcrops'; scene.add(outcropGroup);
  const outcropMat = new THREE.MeshStandardMaterial({ color: ramp('rock', 3), roughness: 1, flatShading: true });
  const stoneMat = new THREE.MeshStandardMaterial({ color: ramp('rock', 2), roughness: 1, flatShading: true });
  const canOutcrop = (x, z) => !onTrail(x, z, 3.5) && Math.hypot(x - lk.x, z - lk.z) - lk.r > 4 && !nearCliff(x, z, 2) && !FLAT.some(([p, r]) => Math.hypot(x - p.x, z - p.z) < r + 2);
  function addOutcrop(pts, width = 4.5) {
    const across = [-1, -0.5, 0, 0.5, 1], pos = [], idx = [];
    pts.forEach((p, k) => {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
      const ends = k === 0 || k === pts.length - 1 ? 0.55 : 1, ragged = 0.8 + 0.2 * Math.sin(k * 2.3 + p.x);   // rounded, ragged ends
      for (const t of across) {
        const x = p.x + nx * t * width / 2 * ends * ragged, z = p.z + nz * t * width / 2 * ends * ragged;
        pos.push(x, heightAt(x, z) + 0.09 + (t === 0 ? 0.05 : 0), z);
      }
      if (k) for (let j = 0; j < across.length - 1; j++) { const o = (k - 1) * across.length + j, n = o + across.length; idx.push(o, n, o + 1, o + 1, n, n + 1); }
    });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    if (geo.attributes.normal.getY(0) < 0) { geo.setIndex(idx.map((_, i) => idx[i - (i % 3) + (2 - (i % 3))])); geo.computeVertexNormals(); }
    const slab = new THREE.Mesh(geo, outcropMat); slab.name = 'outcrop'; slab.receiveShadow = true;
    outcropGroup.add(slab);
    for (let k = 1; k < pts.length - 1; k += 3) {   // a few loose stones on it
      const p = pts[k], st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 + (k % 4) * 0.06, 0), stoneMat);
      const o = ((k * 7) % 5 - 2) * width * 0.18;
      st.position.set(p.x + o, heightAt(p.x + o, p.z) + 0.12, p.z - o * 0.3); st.scale.y = 0.6; outcropGroup.add(st);
    }
    const o = { pts, width }; outcrops.push(o); return o;
  }
  function clearOutcrops() { outcrops.length = 0; for (const m of [...outcropGroup.children]) { m.geometry.dispose(); m.removeFromParent(); } }
  const onOutcrop = (x, z) => outcrops.some((o) => distToPolyline(x, z, o.pts) < o.width / 2);
  const groundKind = (x, z) => {
    if (outcrops.length && onOutcrop(x, z)) return 'rock';
    if (mask.at(x, z) === 1) return 'rock';   // #350 boulder banks and rock fields
    if (rockProps.some((r) => Math.abs(x - r.x) < r.r && Math.abs(z - r.z) < r.r && Math.hypot(x - r.x, z - r.z) < r.r)) return 'rock';
    if (Math.hypot(x - lk.x, z - lk.z) - lk.r < 4 || onTrail(x, z, 2.2)) return 'soil';
    const slope = Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2;
    return slope > ORO_ROCK_SLOPE || (onBank(x, z) && slope > 0.3) || nearCliff(x, z, 4) ? 'rock' : 'soil';
  };

  // #368 the farm yard light over the meadow's south slope: the warm practical a night sighting happens in
  const yardLight = addYardLight(scene, colliders, heightAt, { x: -18, z: -188, toward: { x: -11, z: -195 } });

  return {
    yardLight, colliders, climbables, unclimbable, bounds: H, signs, places, trails: TRAILS, cliffs: ORO_CLIFFS, creek: STREAM, creekName: 'Bass Creek', lake: { ...lk, name: 'Bass Lake' },
    surfaceAt, speedAt, floorAt, waterAt: oroWaterAt, water: { swimOnly: true, stroke: 0.06, tread: 0.02 }, wadeEffort: true, slopeAt, heightAt, trees, slopeEffort: true, groundKind, addOutcrop, clearOutcrops, canOutcrop, outcrops,
    groundTypeAt, groundTypes: ['soil', 'leaf', 'rock', 'mud'],   // #350
    rocks: { mask, openings: rocks.openings, steps: rocks.steps, stats: rocks.stats }, overlook: rocks.overlook,   // #350
    keepClear: (x, z) => clear(x, z),
    terrainInjury: true,          // sprinting on steep ground can twist an ankle (S08, light)
    clock: ORO.dusk,              // daylight to dusk: be back at the car by 7:40 PM
    daylight: true,
    level: 2,
    playerStart: { x: L.car.x + 3, z: L.car.z - 6, yaw: 0 },
    exit: { x: L.car.x - 5, z: L.car.z, name: 'the car at the trailhead' },
    campsites: [{ ...L.lowerCamp, r: 4, name: 'campfire (lower campsite)' }, { ...L.upperCamp, r: 4, name: 'campfire (upper campsite)' }],
    spawnZones: {
      gouger: [{ name: 'the rock den', x: L.den.x, z: L.den.z + 5, r: 6 }, { name: 'the feeding meadow', x: L.meadow.x, z: L.meadow.z, r: 12 }],
      clues: [{ name: 'the middle ridge', x: -60, z: 50, r: 10 }, { name: 'above the lower campsite', x: -120, z: 80, r: 8 }],
    },
    spawns: { gouger: { x: L.meadow.x, z: L.meadow.z } },
    // #343 Its route crosses the hiking trail at 3 seeded spots before you arrive; each crossing has a lead sign.
    gamePaths: ORO_GAME, pathSteps,   // #352
    leadSigns: { cryptid: 'gouger', trail: TRAIL, gamePaths: ORO_GAME, outcrops: { leads: [0, 1], after: [8, 14], length: [12, 17], width: 4.5 } },   // #347 gap from last print to next ~15-22 m
    landmarks: { ...L },
    safeZones: [{ x: L.car.x - 5, z: L.car.z, r: 3, name: 'the car' }],
    environment: { background: 0x8aa39a, fog: { color: 0x8aa39a, near: 30, far: 160 }, lightLevel: 0.6, night: dayGrade(), grades: { dusk: duskGrade(), night: nightGrade(), colorGrade: true } },
  };
}

// #368 Oro-Medonte's grades in the look bible's colours (critic: the in-game frame itself must carry them).
// Day (toward ex5): a warm low sun that turns the meadow to straw and moss, a violet sky fill, and shadows that fall
// violet-brown toward the #2a2030 floor instead of green-black; a warm haze and a pale gold-to-blue sky.
// Night: sky #0d1a4a at the zenith to #1f3590 on the horizon with 1-2 px #5aa0ff stars, shadows #141a40, ambient
// #2a1a6a, a cold #5a5ab0 moon. The yard light (oroYardLight.js) is the warm practical against it.
/** Afternoon grade for the daylight start; the hunt eases it toward dusk and night. */
export function dayGrade() {
  return {
    moonColor: 0xffd898, moonIntensity: 5.2, moonDir: [0.55, 0.62, 0.35],
    ambientSky: 0x9a90c8, ambientGround: 0x2a2030, ambientIntensity: 1.5,
    fogColor: 0xc0b098, fogDensity: 0.009, skyHorizon: 0xe0d0a8, skyZenith: 0x7090c8, moonGlow: 0xf0d8a0,
    flashlightBoost: 1, starColor: 0x5aa0ff, starSize: 2, starOpacity: 0.9,
  };
}
/** Dusk: the sun low and amber, the sky going violet over a sodium-orange horizon. */
export function duskGrade() {
  return {
    moonColor: 0xf0a860, moonIntensity: 1.5, moonDir: [-0.85, 0.2, -0.4],
    ambientSky: 0x5a4a98, ambientGround: 0x2a2030, ambientIntensity: 0.8,
    fogColor: 0x5a4070, fogDensity: 0.014, skyHorizon: 0xd08a50, skyZenith: 0x2a2a70, moonGlow: 0xc89a60,
  };
}
/** Night, in bible hex (the sky dome shows these exactly). */
export function nightGrade() {
  return {
    moonColor: 0x5a5ab0, moonIntensity: 1.1, moonDir: [-0.4, 0.55, -0.8],
    ambientSky: 0x2a1a6a, ambientGround: 0x141a40, ambientIntensity: 1.1,
    fogColor: 0x141a40, fogDensity: 0.022, skyHorizon: 0x1f3590, skyZenith: 0x0d1a4a, moonGlow: 0x2a4aa0,
  };
}

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
