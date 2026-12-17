import { phaseU, sunOnClock } from './cinematicLighting.js';
import { buildWorldEdge } from './worldEdge.js';   // #474
import { buildLakeBed } from './oroLakeBed.js';   // #427   // #426
import * as THREE from 'three';
import { addYardLight } from './oroYardLight.js';
import { trunkSurface } from '../art/trunkSurface.js';   // #435
import { ORO_ROAD, ROAD_LEN, onRoad, roadHeight, roadPoint } from './oroRoad.js';   // #436
import { buildOroRoad } from '../art/oroRoadArt.js';
import { OroTreeKit, TREE_H, GROWN, SNAG_SHARE, SAPLING_H, CROWN_COLLIDER, pickSpecies, WINDTHROW, windthrowAxisY, CROWN_FLOOR } from '../art/oroTreeKit.js';
import { OroFlora, meadowPlant } from '../art/oroFlora.js';
import { layOroRocks, trailHalfWidth, MASK_HELD, groundRock, tiltFor } from './oroRocks.js';
import { roundGraniteGeometry } from '../art/oroRockKit.js';   // #391
import { buildTrailSigns } from './trailSigns.js';
import { buildTrailMarks } from './oroTrailMarks.js';   // #424
import { canopyField, gapCells, ringOf, coverGrid, GAP } from './oroGaps.js';   // #425
import { makeFloorAt } from '../clues/markerFloor.js';   // #418
import { ramp } from '../art/palette.js';
import { distToPolyline } from './forest.js';
import { scrambleRock, markClimbFace } from './scrambleRocks.js';
import { topFaces } from '../art/forestKit.js';
import { buildGraniteFaces, layCliffScree } from '../art/graniteFaceKit.js';   // #366
import { oroTerrainMaterial, setSplat, setSplatMix, rockShare, SPLAT } from '../art/oroTerrainMaterial.js';   // #362
import { SHIELD } from '../art/oroTerrainTex.js';   // #401
import { pathDirtTexture } from '../art/oroTerrainTex.js';   // #372
import { tentTexture, benchTexture, pyramidGeometry } from '../art/oroCampTex.js';   // #374
import { oroWoodEndTexture } from '../art/oroTreeTex.js';
import { pixelMaterial } from '../art/pixelTex.js';
import { wander, PolyIndex } from './wander.js';
import { pointAtArc, polylineLength, stepRuns } from '../clues/leadSigns.js';   // #383, #384
import { buildWildlife } from '../art/oroWildlife.js';   // #404
import { GamePaths, pathRibbon, planeMeshHeight } from './gamePaths.js';
import { addSurveyStation } from './surveyStation.js';   // #476
import { ORO_TOWER, ORO_CABIN, TOWER_BASE, buildRadioTower, buildRangerCabin, CABIN } from './oroLandmarks.js';   // #409
import { WATER as WX, creekInfo, creekWaterHalf, shoreR, lakeSD, lakeBed, setupCreek, creekAt, carveCreek, buildLakeMesh, buildCreekMesh, buildCreekStones, buildCreekFoam, creekMouth, mouthFan, tickWater, setLakeSky } from './oroWater.js';   // #365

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
  // #421 late afternoon into dark: 5:30 PM -> 9:40 PM over 20 real minutes (12.5 trip minutes a real minute).
  // #432 the clock follows the light (#426's grade, the director's timings): golden low sun at the 5:30 start, the sun
  // sets at 6:15, from last light at 6:45 the light fails (the Gouger wakes, darkness can frighten you, the torch
  // matters) and by 7:30 PM, about 10 real minutes in, it is night; the rest of the trip is in the dark.
  // #441 the clock's pace on #438's light: dusk lingers (the first 5 real minutes cover only 5:30-5:31:30, the sun and its
  // shadows still), then the clock runs so the light falls at an even rate in real time: it gives the quick sunset drop
  // (7:15-8:00) more real minutes and the slow golden stretch fewer, weighted by how fast the light and the sun change at
  // each minute plus an even share (the knots are baked from #438's curve; dayClock441 checks them). Last light 7:45 (#457: now
  // 8.7 real minutes in), night at 8:15 PM (#457: 10.5), the walk back in the dark. The gameplay times follow the light (#438
  // recommended): the Gouger wakes and the dark can frighten you from last light, and it is night by 8:15.
  dusk: { startMin: 17 * 60 + 30, endMin: 21 * 60 + 40, seconds: 20 * 60, label: 'dark', sunsetMin: 19 * 60 + 15, failsMin: 19 * 60 + 45, darkMin: 20 * 60 + 15,
    // #457 dark sooner (the flashlight needed under the canopy by the photo, ~10-12 real minutes): a 3-minute hold, night at
    // 8:15 PM 10.5 real minutes in and deepest (8:55) at 12; sunset light 6.3, last light 8.7
    pace: [[0, 0], [180, 1.5], [204.7, 9], [230.6, 16.5], [253.4, 24], [269, 31.5], [281.3, 39], [293.3, 46.5], [304.9, 54], [316.3, 61.5],
      [327.5, 69], [338.5, 76.5], [349.2, 84], [359.8, 91.5], [370.1, 99], [380.6, 106.5], [401.8, 114], [435.1, 121.5], [490.7, 129],
      [527.9, 136.5], [570.6, 144], [600.8, 151.5], [611.2, 159], [630, 165], [720, 205], [1200, 250]] },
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
// #359 Landmarks that tell the trail fork from the game-path junction 18 m up the trail: at the fork, a split granite
// boulder and a tall pale dead snag in the wedge between the two trails; at the junction, a low mossy slab and three
// white birches west of the crossing.
export const ORO_MARKS = {
  fork: { boulder: { x: -6, z: -11 }, snag: { x: -1, z: -17 } },
  junction: { slab: { x: -32.5, z: 20 }, birches: [{ x: -36.5, z: 22.5 }, { x: -39.5, z: 18.5 }, { x: -33.5, z: 25 }] },
};
// #393 Three more natural clearings with the meadow's grass and wildflowers (mixed per site), soft-edged with shrubs and
// saplings where they meet the woods: a sunlit glade beside the trail between the fork and the ridge gap, a wet sedge
// meadow where the creek meets the lake, and a hillside opening on the north ridge whose cut runs downhill (view) so you
// see out over the treetops to the lake. Trees, snags, logs and stumps inside are taken out after placement (so the rest
// of the woods keeps its layout); the trail tread and the Gouger's game paths are left as they were.
export const ORO_CLEARINGS = [
  { id: 'glade', name: 'Glade (trail)', x: -17, z: 35, r: 10,
    drifts: [['susan:0', 3, 3.5], ['aster:0', 2, 3], ['lace:0', 2, 4], ['goldenrod:0', 1, 3]] },
  { id: 'sedge', name: 'Sedge meadow (creek mouth)', x: 177, z: -46, r: 12, wet: true,
    drifts: [['aster:0', 3, 3], ['milkweed:0', 2, 2.5], ['goldenrod:0', 1, 3], ['lace:0', 1, 2.5]] },
  { id: 'ridge', name: 'Ridge opening', x: 60, z: -264, r: 13, view: { tx: 240, tz: -20, len: 48, half: 0.42 },
    drifts: [['goldenrod:0', 3, 5], ['lace:0', 2, 4], ['susan:0', 2, 3.5], ['milkweed:0', 1, 3]] },
];
/** #393 How far inside a clearing (x, z) is: > 0 inside (1 at the middle, 0 at the rim), with `pad` m added to the rim;
 *  the ridge opening's downhill view cut counts as inside out to its length. -Infinity outside every clearing. */
export function clearingAt(x, z, pad = 0) {
  let best = -Infinity;
  for (const c of ORO_CLEARINGS) {
    const d = Math.hypot(x - c.x, z - c.z);
    best = Math.max(best, 1 - d / (c.r + pad));
    if (c.view && d > 0) {
      const vx = c.view.tx - c.x, vz = c.view.tz - c.z, vl = Math.hypot(vx, vz), along = ((x - c.x) * vx + (z - c.z) * vz) / vl;
      const across = Math.abs(((x - c.x) * vz - (z - c.z) * vx) / vl), w = c.r * 0.6 + along * c.view.half;
      if (along > 0 && along < c.view.len + pad && across < w + pad) best = Math.max(best, 0.05);
    }
  }
  return best;
}
// #410 Where the deer live: one in the woods west of the trail fork (the walk it took before you came crosses the trail
// at the fork), one on the slope south of the meadow (among the Gouger's ground: plain prints beside its lopsided ones).
export const ORO_DEER = [{ x: -42, z: -18, via: { x: -14, z: -4 } }, { x: 10, z: -128 }];
// #409 the ranger cabin on the lake's far (east) shore, a few metres up from the water, facing the lake
const CABIN_AT = (() => { const a = ORO_CABIN.angle, d = shoreR(a) + ORO_CABIN.back; return { x: ORO.lake.x + Math.cos(a) * d, z: ORO.lake.z + Math.sin(a) * d, face: Math.atan2(-Math.cos(a), -Math.sin(a)) }; })();
export const ORO_MAP_MARKS = [{ kind: 'tower', name: ORO_TOWER.name, x: ORO_TOWER.x, z: ORO_TOWER.z }, { kind: 'cabin', name: ORO_CABIN.name, x: CABIN_AT.x, z: CABIN_AT.z }];   // #409 the paper map's symbols
// #409 The tower's hydro cut: a straight strip kept free of trees from the lake shore up to the tower (its power line's
// right-of-way). It is the shore's sight line to the tower over the woods, and a line on the map you can follow.
export const ORO_HYDRO_CUT = { from: { x: L.shore.x, z: L.shore.z }, to: { x: ORO_TOWER.x, z: ORO_TOWER.z }, half: 6 };
const inHydroCut = (x, z, pad = 0) => distToPolyline(x, z, [ORO_HYDRO_CUT.from, ORO_HYDRO_CUT.to]) < ORO_HYDRO_CUT.half + pad;
// #402 Sight lanes to the lookout: tree-free strips starting at a viewpoint and running `len` m toward the lookout, so its
// cab shows over the canopy beyond (tools/check-t402.mjs found the car and the middle ridge's crest hidden by near trees).
//   car          the old fire road from the car park: the sight line climbs ~1 m per 10 m, so only trees within ~200 m
//                can reach it.
//   middle ridge the crest's high point: a short opening in the white pines.
export const ORO_SIGHT_LANES = [
  { name: 'car', from: { x: L.car.x - 5, z: L.car.z }, len: 230, half: 5 },
  { name: 'middle ridge', from: { x: -174.4, z: 43.2 }, len: 45, half: 5 },
].map((l) => { const dx = ORO_TOWER.x - l.from.x, dz = ORO_TOWER.z - l.from.z, d = Math.hypot(dx, dz); return { ...l, to: { x: l.from.x + dx / d * l.len, z: l.from.z + dz / d * l.len } }; });
const inSightLane = (x, z) => ORO_SIGHT_LANES.some((l) => distToPolyline(x, z, [l.from, l.to]) < l.half);
const MARK_SPOTS = [ORO_MARKS.fork.boulder, ORO_MARKS.fork.snag, ORO_MARKS.junction.slab, ...ORO_MARKS.junction.birches, ORO_TOWER, CABIN_AT, { x: CABIN_AT.x - Math.sin(CABIN_AT.face) * 5, z: CABIN_AT.z - Math.cos(CABIN_AT.face) * 5 }];   // #409 the tower and the cabin stand clear
export const ORO_PLACES = { car: 'Trailhead / P',   // #485 the signs (and the map) name the trailhead parking, never the player's car
  lowerCamp: 'Lower campsite', upperCamp: 'Upper campsite', shore: 'Lake shore', meadow: 'Meadow', den: 'Rock den' };
// #346 The trail goes on past the lower campsite, through the middle ridge's cliff gap, to the upper campsite (#431 and
// on to the fire tower); one fork
// at the junction north of the ridge runs east to the lake shore.
const TRAIL_KEYS = [L.car, { x: -28, z: 256 }, { x: -60, z: 208 }, { x: -104, z: 172 }, L.lowerCamp,
  { x: -88, z: 128 }, { x: -66, z: 100 }, { x: -45, z: 77 }, { x: -34, z: 40 }, L.forkJunction,
  { x: 8, z: -50 }, { x: 40, z: -110 }, { x: 62, z: -170 }, L.upperCamp,
  // #431 and on up the ridge to the fire tower's ladder (appended: the legs before it wander exactly as they did)
  { x: 46, z: -224 }, { x: ORO_TOWER.x + 10, z: ORO_TOWER.z + 3 }];   // by the stair's gate, the ladder round the corner
const FORK_KEYS = [L.forkJunction, { x: 40, z: 6 }, { x: 100, z: 16 }, { x: 150, z: 18 }, L.shore];
// #379 The waypoints above stay fixed (stops, the fork, the cliff gap); the trails themselves wander between them,
// laid below once the ground is known (wander.js): filled in place, so everything holding ORO_TRAILS sees them.
export const ORO_TRAILS = [];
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
/** #362 The worn tread: the ground is trail dirt out to here (then edging stones and a verge, drawn only). */
export const ORO_TREAD = 0.45;   // #379 the bare tread runs this far past the trail's half width (was a flat 2.2 m band); #424 0.25 -> 0.45, a tread you can follow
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
// #397 The ridges' crests for the paper map (from rawHeight's ridge terms below): north, middle, west.
export const ORO_RIDGES = [
  { name: 'NORTH RIDGE', pts: along(-320, 320, 16, () => -250), labelAt: 0.75 },
  { name: 'MIDDLE RIDGE', pts: along(-320, 200, 8, midCrest), labelAt: 0.2, labelDy: -10 },
  { name: 'WEST RIDGE', pts: along(-150, 150, 15, () => -240).map((p) => ({ x: p.z, z: p.x })), labelAt: 0.12 },
];
export const ORO_CLIFFS = [
  // #351 steps: stretches where the band drops to a climbable ~2.5 m rock step (marked: lighter rock, hand-hold notches)
  // #359 line(u): the face's line (z for an east-west band, x for the north-south one); the high side is north / west.
  { name: 'middle ridge cliffs', line: (x) => midCrest(x) + 20, u: [-170, 70], gaps: [[-53, -37], [24, 38]], steps: [[-77, -69], [-21, -13]], axis: 'x' },
  { name: 'north ridge cliffs (west)', line: (x) => -220 + 4 * Math.sin(x / 21), u: [-190, -30], gaps: [[-100, -86]], steps: [[-146, -138]], axis: 'x' },   // the gap under the den
  { name: 'cliffs behind the upper campsite', line: (x) => -238 + 3 * Math.sin(x / 17), u: [30, 150], gaps: [], steps: [[100, 108]], axis: 'x' },
  { name: 'west ridge cliffs', line: (z) => -205 + 5 * Math.sin(z / 23), u: [-80, 90], gaps: [], axis: 'z' },
].map((c) => ({ ...c, pts: along(c.u[0], c.u[1], 4, c.line).map((p) => (c.axis === 'x' ? p : { x: p.z, z: p.x })) }));
// #359 The bands are sculpted into the ground: each is a step in the terrain, a steep rock face 5-9 m high (lower at the
// climbable steps, where the ledge dips to a saddle) with the ground beyond staying high for 20 m and easing back down
// over the next 40. In a gap, and round each end, the step is a long ramp instead: you walk up onto the ledge's top.
// The face itself is a strip about 4 m wide; invisible solid colliders cover it (it can't be walked up), with their tops
// at the ledge's top, so you can walk to the lip and stand there.
const smooth01 = (t) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
export const LEDGE = { w: 4, ramp: 46, blend: 10, endFade: 30, back: [24, 64], stepH: 1.6, stepBlend: 18, collide: 2.4 };
const near01 = (u, r, blend) => { const d = u < r[0] ? r[0] - u : u > r[1] ? u - r[1] : 0; return 1 - smooth01(d / blend); };
/** The ledge's face height S and face width w at u along band c (before the plateau's fade behind it). */
function ledgeAt(c, u, ci) {
  const [u0, u1] = c.u;
  let g = u < u0 || u > u1 ? 1 : Math.max(near01(u, [-Infinity, u0], LEDGE.blend), near01(u, [u1, Infinity], LEDGE.blend));
  for (const gp of c.gaps) g = Math.max(g, near01(u, gp, LEDGE.blend));
  let S = 7 + 1.4 * Math.sin(u / 17 + ci * 1.7) + 0.8 * Math.sin(u / 6.7 + ci * 3.1);
  for (const st of c.steps ?? []) S += (LEDGE.stepH - S) * near01(u, st, LEDGE.stepBlend);
  if (u < u0) S *= 1 - smooth01((u0 - u) / LEDGE.endFade); else if (u > u1) S *= 1 - smooth01((u - u1) / LEDGE.endFade);
  return { S, w: LEDGE.w + (LEDGE.ramp - LEDGE.w) * g };
}
/** The height every ledge adds at (x, z). */
function ledgeHeight(x, z) {
  let h = 0;
  for (let ci = 0; ci < ORO_CLIFFS.length; ci++) {
    const c = ORO_CLIFFS[ci], u = c.axis === 'x' ? x : z, v = c.axis === 'x' ? z : x;
    if (u < c.u[0] - LEDGE.endFade || u > c.u[1] + LEDGE.endFade) continue;
    const s = c.line(u) - v;   // metres onto the high side (north, or west)
    if (s < -LEDGE.ramp / 2 || s > LEDGE.back[1]) continue;
    const { S, w } = ledgeAt(c, u, ci);
    h += S * smooth01((s + w / 2) / w) * (1 - smooth01((s - LEDGE.back[0]) / (LEDGE.back[1] - LEDGE.back[0])));
  }
  return h;
}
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
function segCross(a, b, c, d) {   // do segments ab and cd cross?
  const o = (p, q, r) => Math.sign((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
}
/** #346/#359 Each stretch of a ledge's face: centre, length along it, angle, the ground at its foot (lo) and its top (hi),
 *  and its solid colliders (two per stretch, so a slanted one's AABBs stay thin) covering the face, tops at the ledge's
 *  top. foot + h is the top; sides { nx, nz } points onto the high side. */
export function cliffBlocks(heightAt = oroHeight) {
  const out = [], O = LEDGE.collide;
  for (const { a, b, step, cliff } of SEGS) {
    const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, l = Math.hypot(b.x - a.x, b.z - a.z), len = l + 0.6, ang = Math.atan2(b.z - a.z, b.x - a.x);
    let nx = (b.z - a.z) / l, nz = -(b.x - a.x) / l;   // for an east-west band this points north
    if (cliff.axis === 'z') { nx = -nx; nz = -nz; }   // the west ridge's band: west
    const ends = [a, { x, z }, b];
    const lo = Math.min(...ends.map((p) => heightAt(p.x - nx * O, p.z - nz * O))), hi = Math.max(...ends.map((p) => heightAt(p.x + nx * O, p.z + nz * O)));
    const top = hi, foot = lo - 1.5;
    // #429 Four thin walls per stretch, each kept only where the face there needs hands (needsHands: steeper than about
    // 50 degrees and more than a step tall). Where a band eases into its ramp (the gaps, the band ends) the ground is a
    // walkable slope, so there's no invisible wall and no 'Too high to climb': you walk it. The marked rock steps (#351)
    // keep theirs: those are the scramble. Each wall's top is the ground behind its own bit of face.
    const boxes = [0.125, 0.375, 0.625, 0.875].flatMap((t) => {
      const cx = a.x + (b.x - a.x) * t, cz = a.z + (b.z - a.z) * t;
      const face = faceProfile(heightAt, cx, cz, nx, nz, O);
      if (!step && !needsHands(face)) return [];
      const hx = Math.abs(Math.cos(ang)) * len / 8 + Math.abs(Math.sin(ang)) * O, hz = Math.abs(Math.sin(ang)) * len / 8 + Math.abs(Math.cos(ang)) * O;
      return [new THREE.Box3(new THREE.Vector3(cx - hx, Math.min(0, foot) - 1, cz - hz), new THREE.Vector3(cx + hx, step ? top : face.hi, cz + hz))];
    });
    for (const bx of boxes) bx.userData = { climb: !!step, cliff: true };
    out.push({ x, z, len, ang, foot, h: top - foot, thick: O * 2, step: !!step, sides: { nx, nz, o: O, lo, hi }, boxes, cliff });
  }
  return out;
}

/**
 * #429 Ground that needs hands: a face steeper than `slope` (rise over run; tan 50 deg) more than a step tall, or a run of
 * steep ground (steeper than `steepRun`, about 39 deg) climbing more than `tall` m in one go. A long hillside is walked.
 */
export const HANDS = { slope: Math.tan(50 * Math.PI / 180), rise: 0.45, steepRun: 0.8, tall: 1.2 };
/** #429 The ground across a band's line at (x, z): its steepest rise over run, its tallest steep run, its low and high ends (±o m). */
export function faceProfile(heightAt, x, z, nx, nz, o, step = 0.5) {
  let steepest = 0, lo = Infinity, hi = -Infinity, prev = null, run = 0, tallRun = 0;
  for (let s = -o - 0.3; s <= o + 0.3 + 1e-6; s += step) {
    const h = heightAt(x + nx * s, z + nz * s);
    if (prev != null) {
      const g = Math.abs(h - prev) / step;
      steepest = Math.max(steepest, g);
      run = g > HANDS.steepRun ? run + Math.abs(h - prev) : 0;
      tallRun = Math.max(tallRun, run);
    }
    lo = Math.min(lo, h); hi = Math.max(hi, h); prev = h;
  }
  return { steepest, tallRun, lo, hi, rise: hi - lo };
}
export const needsHands = (f) => (f.steepest > HANDS.slope && f.rise > HANDS.rise) || f.tallRun > HANDS.tall;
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
// #413 The campsites laid out the way people set one up, off the trail on its flatter side (sides checked on the
// ground): the fire ring in a cleared spot 4 m off the tread with log seats round it at 1.75 m, the tent 7 m beyond
// the fire on a flat pad at the tree line with its door to the fire, and a line strung beside the tent. The sign stays
// where the trail comes in. t: along the trail (from the waypoints, which the wandered trail keeps); m: the camp side.
function campLayout(p, a, b, side) {
  const u = (q, r) => { const l = Math.hypot(r.x - q.x, r.z - q.z); return { x: (r.x - q.x) / l, z: (r.z - q.z) / l }; };
  let t = u(a, p);
  if (b) { const t2 = u(p, b), l = Math.hypot(t.x + t2.x, t.z + t2.z); t = { x: (t.x + t2.x) / l, z: (t.z + t2.z) / l }; }
  const m = { x: -t.z * side, z: t.x * side };
  const P = (am, at) => ({ x: p.x + m.x * am + t.x * at, z: p.z + m.z * am + t.z * at });
  return { at: p, t, m, fire: P(4, 0), tent: P(11, 0), line: [P(10, 3.2), P(13, 3.2)] };
}
/** #413 Room to walk in a camp: the fire clearing, the tent pad and the line beside it stay free of shrubs and trees. */
export function inCamp(x, z) {
  return Object.values(ORO_CAMPS).some((C) => Math.hypot(x - C.fire.x, z - C.fire.z) < 4.5 || Math.hypot(x - C.tent.x, z - C.tent.z) < 3.4
    || distToPolyline(x, z, C.line) < 1.5 || distToPolyline(x, z, [C.fire, C.tent]) < 1.6);
}
export const ORO_CAMPS = {
  lower: campLayout(L.lowerCamp, { x: -104, z: 172 }, { x: -88, z: 128 }, -1),
  upper: campLayout(L.upperCamp, { x: 62, z: -170 }, null, -1),
};
const FLAT = [[L.car, 18, 0], [L.lowerCamp, 9], [L.upperCamp, 9], [L.den, 7], [L.shore, 6], [L.cameraPost, 2.5],
  [ORO_CAMPS.lower.tent, 2.8, { at: L.lowerCamp }], [ORO_CAMPS.upper.tent, 2.8, { at: L.upperCamp }],   // #413 the tent pads, level with their camp
  [ORO_TOWER, TOWER_BASE.bench]];   // #423 the lookout's bench, cut level into the crest under its legs and stair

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
  h += ledgeHeight(x, z);                                                                                   // #359 the ledges
  // #365 an irregular shoreline cut into the hills: a beach at the water line, then a shelf dropping to deep water
  const sd = lakeSD(x, z);
  if (sd < 0) return lakeBed(sd);
  const toLake = Math.max(0, Math.min(1, sd / 60));                                              // shore slope
  const blend = h * toLake + (1 - toLake) * (WX.lakeLevel + WX.beach);
  return Math.max(blend, WX.lakeLevel + WX.beach + Math.min(0.6, 0.05 * sd));   // #365 dry land always rises out of the water (no low hollows under the lake line)
}
// #358 Water. The lake's surface is level; Bass Creek runs in its carved bed (#365 oroWater.js). Depth decides
// everything: wading below SWIM (slow, tiring), swimming above it.
export const WATER = {
  lakeY: WX.lakeLevel,            // the lake's surface
  depth: WX.creekDepth,           // the creek's depth over its bed
  swim: 1.3,                      // deeper than this you float and swim (your eyes would be 0.3 m above the water)
}

let FLAT_H = null;
/** #436 The ground with the road behind the car cut in (its crown, shoulders and ditches; oroRoad.js). */
export function oroHeight(x, z) { return roadHeight(x, z, groundHeight(x, z), groundHeight); }
function groundHeight(x, z) {
  let h = rawHeight(x, z);
  FLAT_H ??= FLAT.map(([p, , level]) => (level?.at ? rawHeight(level.at.x, level.at.z) : level ?? rawHeight(p.x, p.z)));   // #413 level may name another spot   // (each spot's level, worked out once)
  for (let f = 0; f < FLAT.length; f++) {
    const [p, r] = FLAT[f], d = Math.hypot(x - p.x, z - p.z);
    if (d >= r * 1.8) continue;
    const k = Math.max(0, Math.min(1, (d - r) / (r * 0.8)));
    const target = FLAT_H[f];
    h = target + (h - target) * k;
  }
  return carveCreek(x, z, h) + bankHeight(x, z);   // #337; #365 the creek's channel
}

/**
 * #358 The water at (x, z): { surface, depth, kind } where depth is surface minus the ground, or null on dry land.
 * kind: 'lake' | 'stream'. #365 Only where the water is drawn: the lake sheet runs out 4 m past the shoreline, the
 * creek's surface strip a little past its bed.
 */
export function oroWaterAt(x, z) {
  const g = oroHeight(x, z);
  if (lakeSD(x, z) < 3.5 && WATER.lakeY - g > 0.03) return { surface: WATER.lakeY, depth: WATER.lakeY - g, kind: 'lake' };
  const ck = creekAt(x, z);
  if (ck && ck.d < creekWaterHalf(ck.s) - 0.3 && ck.surface - g > 0.03) return { surface: ck.surface, depth: ck.surface - g, kind: 'stream' };
  return null;
}
/** #414 How far (m) to the nearest water's edge, for the creek sound: { creek, lake } (Infinity when well away). */
export function oroWaterNear(x, z) {
  const dc = STREAM?.length ? distToPolyline(x, z, STREAM) - 2 : Infinity;
  return { creek: dc < 60 ? Math.max(0, dc) : Infinity, lake: Math.max(0, lakeSD(x, z)) };
}
// #365 Bass Creek's bed: always downhill, cut into the ground, reaching the lake in a little delta.
// #385 fords: where the trail (its waypoints; the wander stays within ~9 m, inside the ford's reach) crosses the creek
// it stays shallow, never a pool.
const creekFords = (() => {
  const out = [];
  for (const keys of [TRAIL_KEYS, FORK_KEYS]) for (let i = 1; i < keys.length; i++) for (let j = 1; j < STREAM.length; j++) {
    const a = keys[i - 1], b = keys[i], c = STREAM[j - 1], d = STREAM[j];
    const den = (b.x - a.x) * (d.z - c.z) - (b.z - a.z) * (d.x - c.x); if (Math.abs(den) < 1e-9) continue;
    const t = ((c.x - a.x) * (d.z - c.z) - (c.z - a.z) * (d.x - c.x)) / den, u = ((c.x - a.x) * (b.z - a.z) - (c.z - a.z) * (b.x - a.x)) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
  }
  return out;
})();
setupCreek(STREAM, rawHeight, { fords: creekFords });

// #379 Natural routes: the trail and the Gouger's game paths wander between their waypoints (side to side at a few
// scales, switchbacks on the steep legs), never through a cliff face or into the lake. Seeds fixed: the same map each run.
const routeOk = (a, b) => !SEGS.some((c) => segCross(a, b, c.a, c.b)) && lakeSD(b.x, b.z) > 1.5;
ORO_TRAILS.push(
  wander(TRAIL_KEYS, { seed: 3791, amp: 9, heightAt: oroHeight, ok: routeOk }),
  wander(FORK_KEYS, { seed: 3792, amp: 9, heightAt: oroHeight, ok: (a, b) => routeOk(a, b) || Math.hypot(b.x - L.shore.x, b.z - L.shore.z) < 6 }),
);
ORO_GAME_PATHS.forEach((p, i) => { p.keys = p.pts; p.pts = wander(p.pts, { seed: 3795 + i, amp: 5, step: 2, heightAt: oroHeight, ok: routeOk, switchback: 0.14 }); });
export const ORO_GAME = new GamePaths(ORO_GAME_PATHS);
// #468 Where the Gouger may be at the start of a trip (one picked per trip by the run seed): contour zones along the
// ridges, the meadow's edge, under the den and down toward the lake, each 45-120 m off the nearest trail.
export const ORO_GOUGER_AREAS = [
  { name: 'the middle ridge', x: -150, z: 85, r: 14 },
  { name: 'the west ridge', x: -160, z: 20, r: 14 },
  { name: 'the meadow edge', x: -24, z: -145, r: 12 },
  { name: 'the den side', x: -95, z: -255, r: 10 },
  { name: 'the north ridge (east end)', x: 125, z: -180, r: 12 },
  { name: 'the lake side', x: 130, z: -40, r: 14 },
];
// #431 The trail as the Gouger's leads know it: car to the upper campsite. The spur on up to the fire tower crosses the
// loop once more; leaving it out keeps the hunt's lead signs (and its seeded layout) as they were.
export const ORO_LEAD_TRAIL = (() => { const t = ORO_TRAILS[0], i = t.findIndex((p) => Math.hypot(p.x - L.upperCamp.x, p.z - L.upperCamp.z) < 0.01); return i > 0 ? t.slice(0, i + 1) : t; })();
const TRAIL_IDX = ORO_TRAILS.map((t) => new PolyIndex(t, 12));
/** #424 Metres outside the worn tread's edge (negative on the tread), the trail it belongs to and the arc length
 *  there: the one rule the ground, the flora and the trail marks all share. */
export function oroTreadEdge(x, z) {
  let e = Infinity, ti = -1, s = 0;
  TRAIL_IDX.forEach((ix, i) => { const q = ix.nearest(x, z, 1); if (q.d < 12) { const d = q.d - (trailHalfWidth(i, q.s) + ORO_TREAD); if (d < e) { e = d; ti = i; s = q.s; } } });
  return { e, ti, s };
}

export function buildOroMedonteMap(scene) {
  const H = ORO.half;
  const colliders = [], climbables = [], unclimbable = [];   // #351 scramble rocks / the cliff bands that refuse
  const rng = mulberry32(2002);
  const heightAt = oroHeight;
  // Colliders run from y = 0 to the object's top above the ground (so the nav grid and the
  // player both see them on hills).
  const solid = (x0, z0, x1, z1, top) => colliders.push(new THREE.Box3(new THREE.Vector3(x0, Math.min(0, heightAt((x0 + x1) / 2, (z0 + z1) / 2)) - 1, z0), new THREE.Vector3(x1, top, z1)));

  // #391 A rounded granite stone w x h x d centred like a box (for the hand-placed landmark stones); split: -1 / 1 gives
  // it a flat split face toward +x / -x (the fork's split boulder).
  const roundStone = (w, h, d, seed, split = 0) => {
    const g = split ? roundGraniteGeometry([d, h, w], { seed, pluck: [0.32, 0], chips: 1 }).rotateY(split < 0 ? Math.PI / 2 : -Math.PI / 2) : roundGraniteGeometry([w, h, d], { seed, base: 0.25 });
    return g.translate(0, -h / 2, 0);
  };
  // --- #350 Rocks: the trail's stones and steps, walls with openings, boulder fields, the overlook ------------------------
  // (laid first: the ground colours, the trees and the ground types all read the rock mask)
  const kit = new OroTreeKit(2002);   // #363 the tree set on the Saguenay kit (#349/#350: the forest kit's pieces plus the rock-and-woods ones)
  const lkR = ORO.lake.r;
  const keepOut = (x, z, pad = 0) => Math.abs(x) > H - 6 || Math.abs(z) > H - 6 || onRoad(x, z, 2 + pad)   // #436
    || FLAT.some(([p, r]) => Math.hypot(x - p.x, z - p.z) < r + 4 + pad)
    || Math.hypot(x - L.meadow.x, z - L.meadow.z) < 24 + pad || lakeSD(x, z) < 6 + pad
    || distToPolyline(x, z, STREAM) < 5 + pad || nearCliff(x, z, 4 + pad) || onBank(x, z) || (Math.abs(x - ORO_BANK.x) < ORO_BANK.half + ORO_BANK.edge + 6 + pad && z < ORO_BANK.foot + 8 + pad && z > ORO_BANK.back - 6)
    || Math.hypot(x - L.den.x, z - L.den.z) < 12 + pad || Math.hypot(x - L.cameraPost.x, z - L.cameraPost.z) < 6 + pad
    || Math.hypot(x - ORO_OVERLOOK.x, z - ORO_OVERLOOK.z) < 9 + pad || MARSH.some((m) => Math.hypot(x - m.x, z - m.z) < m.r + 4 + pad)
    || ORO_GAME.near(x, z, 2.5 + pad)   // #352 the game paths stay open
    || MARK_SPOTS.some((m) => Math.hypot(x - m.x, z - m.z) < 5 + pad);   // #359 the fork's and the junction's landmarks
  const extraTrees = [];
  const rocks = layOroRocks({ kit, heightAt, trails: TRAILS, keepOut, addTree: (x, z) => extraTrees.push({ x, z }), overlook: ORO_OVERLOOK, rand: mulberry32(350), half: H,
    noBirch: (x, z) => Math.hypot(x - L.forkJunction.x, z - L.forkJunction.z) < 32 });   // #359 birches mark the junction, not the fork
  colliders.push(...rocks.colliders);
  const mask = rocks.mask;
  const rockAt = (x, z) => { const m = mask.at(x, z); return m === 1 || m === 2; };   // #391 a rock or trail stone there now (not a held footprint)
  // #366 Loose rocks, on their own seed so #350's rocks, openings and steps stay put: glacial erratics in the woods
  // (solid, marked on the rock mask so trees and plants keep off them), flat slabs and cobbles on the forest floor,
  // and smooth river stones along the creek's bed and banks (no colliders: you walk over those).
  const loose = { erratics: 0, slabs: 0, cobbles: 0, riverStones: 0 };
  {
    const lr = mulberry32(366), rr = (a, b) => a + lr() * (b - a);
    for (let i = 0, n = 0; i < 4000 && n < 26; i++) {
      const v = lr() < 0.6 ? 0 : 1, rad = v ? 2.6 : 1.9, x = rr(-H + 20, H - 20), z = rr(-H + 20, H - 20);
      if (keepOut(x, z, rad + 3) || onTrail(x, z, rad + 6) || nearCliff(x, z, rad + 6) || mask.at(x, z) || mask.at(x + rad, z) || mask.at(x - rad, z) || mask.at(x, z + rad) || mask.at(x, z - rad)) continue;
      // #391 bedded 20-40% into the ground and laid along the slope (was set on its lowest corner)
      const rot = lr() * 6.28, sc = rr(0.85, 1.1), gr = groundRock(`erratic:${v}`, x, z, sc, heightAt);
      colliders.push(...kit.place(`erratic:${v}`, x, gr.y, z, rot, sc, tiltFor(rot, gr.slope)));
      mask.disc(x, z, rad + 0.6, 1);
      n++; loose.erratics++;
    }
    for (let i = 0; i < 3000 && loose.slabs + loose.cobbles < 420; i++) {
      const x = rr(-H + 8, H - 8), z = rr(-H + 8, H - 8);
      if (keepOut(x, z, 0) || onTrail(x, z, 2.6) || nearCliff(x, z, 2) || mask.at(x, z) === 1 || mask.at(x, z) === MASK_HELD || ORO_GAME.near(x, z, 1.5)) continue;
      if (distToPolyline(x, z, STREAM) < 12) continue;   // #400 none strewn over the creek banks
      if (lr() < 0.25) { kit.add(`slab:${Math.floor(lr() * 3)}`, x, heightAt(x, z) - 0.08, z, lr() * 6.28, rr(0.7, 1.2), { x: (lr() - 0.5) * 0.12, z: (lr() - 0.5) * 0.12 }); loose.slabs++; }
      else {   // a little cluster of cobbles
        for (let k = 0; k < 2 + Math.floor(lr() * 4); k++) { const cx = x + rr(-0.9, 0.9), cz = z + rr(-0.9, 0.9); kit.add(`cobble:${Math.floor(lr() * 3)}`, cx, heightAt(cx, cz) - 0.04, cz, lr() * 6.28, rr(0.8, 1.4)); loose.cobbles++; }
      }
    }
    const C = creekInfo();
    // #400 river stones in the water only (they ran up the banks), fewer and bedded deeper
    for (let i = 4; C && i < C.pts.length - 4; i++) {
      if (lr() > 0.22) continue;
      const p = C.pts[i], a = C.pts[i - 1], b = C.pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
      const o = (lr() < 0.5 ? -1 : 1) * rr(0.2, creekWaterHalf(p.s) * 0.9), x = p.x + nx * o, z = p.z + nz * o;
      kit.add(`riverStone:${lr() < 0.5 ? 0 : 1}`, x, heightAt(x, z) - 0.06, z, lr() * 6.28, rr(0.6, 1.2));
      loose.riverStones++;
    }
    // #400 ferns on the creek banks, among the sedges: sod and green, not stone
    for (let i = 3; C && i < C.pts.length - 3; i += 2) {
      const p = C.pts[i], a = C.pts[i - 1], b = C.pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
      for (const sd of [-1, 1]) {
        if (lr() > 0.55) continue;
        const o = sd * rr(creekWaterHalf(p.s) + 0.9, creekWaterHalf(p.s) + 4.5), x = p.x + nx * o, z = p.z + nz * o;
        if (lakeSD(x, z) < 3 || onTrail(x, z, 1.6) || ORO_GAME.near(x, z, 1.5)) continue;
        kit.add(`fern:${Math.floor(lr() * 3)}`, x, heightAt(x, z), z, lr() * 6.28, rr(0.7, 1.2));
      }
    }
  }

  // --- Ground: one low-poly sheet, flat-shaded, coloured by height and slope from the palette ---
  const seg = 360;   // #346 a 720 m sheet; #359 2 m cells, so the ledge faces stay crisp
  const geo = new THREE.PlaneGeometry(H * 2, H * 2, seg, seg).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  // #362 the same rules pick each vertex's ground texture (splat weights); its colour becomes a tint over that texture
  const splatA = new Float32Array(pos.count * 3), splatB = new Float32Array(pos.count * 3), trailD = new Float32Array(pos.count), trailDir = new Float32Array(pos.count * 2);
  // #384 large ground features per vertex: x needle carpet (under pines and hemlocks), y root mat (round big trees), z damp
  // hollow (ground lying below its surroundings). x and y are filled once the trees stand (below).
  const bankW = new Float32Array(pos.count);   // #400 the creek banks (sod, moss mats, no rock poking through)
  const litW = new Float32Array(pos.count);   // #437 the leaf-litter ring under each hardwood (filled once the trees stand)
  const feat = new Float32Array(pos.count * 3), cellM = (H * 2) / seg, vAt = new Int32Array((seg + 1) * (seg + 1)).fill(-1);
  const wetBank = ramp('dirt', 3), gravel = SHIELD[4], silt = ramp('dirt', 2);   // #386 silt: the deep bed   // #365
  const c = new THREE.Color(), grass = [ramp('grass', 2), ramp('grass', 3), ramp('moss', 3)], dirt = ramp('dirt', 3), rock = SHIELD[3], sand = ramp('dirt', 5), faceRock = [SHIELD[2], SHIELD[3], SHIELD[4]];   // #401 warm Shield granite, not blue-grey
  const litter = [ramp('litter', 2), ramp('litter', 3), ramp('dirt', 3), ramp('moss', 2)];   // #350 red-brown leaf litter, soil and moss under the woods
  // #362 each material's reference colour: a vertex's tint is its colour over this (1 where the rules give the plain colour)
  const SPLAT_REF = [litter[0], grass[1], rock, wetBank, sand, dirt].map((h) => new THREE.Color(h));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = heightAt(x, z);
    pos.setY(i, y);
    vAt[Math.round((z + H) / cellM) * (seg + 1) + Math.round((x + H) / cellM)] = i;   // #384
    { const around = (heightAt(x + 5, z) + heightAt(x - 5, z) + heightAt(x, z + 5) + heightAt(x, z - 5)) / 4;
      feat[i * 3 + 2] = Math.max(0, Math.min(1, (around - y - 0.12) / 0.5)); }   // #384 a damp hollow
    const slope = Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2;
    // #365 sand (lake) or gravel (creek) down to the water line, with a darker wet band just above it
    // #400 gravel only in the channel (it ran 1.4 m up the banks); the carved banks above it are sod and moss, not rock
    const ck = creekAt(x, z), atLake = lakeSD(x, z) < 4, atCreek = ck && ck.d < ck.halfBed + 0.35;
    const wet = atLake ? y < WX.lakeLevel + 0.25 : ck ? y < ck.surface + 0.2 : false;
    // #400 the creek's banks, including where it cuts through the ridge's cliff band: sod and moss up to 14 m out, rock
    // only on the near-vertical faces (the gorge's steep sides read as a giant field of rock)
    const dStream = distToPolyline(x, z, STREAM), creekBank = !atLake && !atCreek && !wet && dStream < 14 && slope < 1.3;
    bankW[i] = slope < 1.3 && !atLake ? Math.max(0, Math.min(1, (15 - dStream) / 4)) : 0;
    // #386 the lake bed by depth: sand in the shallows, gravel from 0.9 m, soft dark silt past 2.4 m
    const bedD = atLake && lakeSD(x, z) < 0 ? WX.lakeLevel - y : -1, bed = bedD > 0 && mouthFan(x, z) > 0.15 ? 'gravel' : bedD > 2.4 ? 'silt' : bedD > 0.9 ? 'gravel' : null;   // #385 the creek's gravel fan
    // #362 metres outside the tread's edge (the edging and verge); #379 the tread is the trail's own varying width
    const tq = oroTreadEdge(x, z), te = tq.e, tdir = tq.ti >= 0 ? pointAtArc(TRAILS[tq.ti], tq.s) : null;
    const tread = te < 0;
    trailD[i] = Math.max(-3, Math.min(4, te));
    if (tdir) trailDir.set([tdir.dx, tdir.dz], i * 2);   // #383 which way the trail runs here: roots lie across it
    const bankFace = onBank(x, z) && slope > 0.3;   // #337 the bank's whole face reads as rock
    const scree = nearCliff(x, z, 4);               // #346 bare rock along the cliff feet
    const meadow = Math.hypot(x - L.meadow.x, z - L.meadow.z) < 24 || ORO_CLEARINGS.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 1) || FLAT.some(([p, r]) => Math.hypot(x - p.x, z - p.z) < r) || onRoad(x, z, 1.5);   // #436 the road's verges and ditches are grass
    // #359 steep faces (the ledges) in bands of darker and lighter rock
    // #401 no hard switch at ORO_ROCK_SLOPE and no per-vertex picks: bare rock only on real faces, the bank, scree and the
    // rock mask; moderate slopes keep their litter or sod and break into rock across a soft band (rockShare)
    const faceRockHere = slope > 0.9 || bankFace || scree || mask.at(x, z) === 1;
    const strata = slope > 0.9 ? faceRock[(Math.floor(y / 1.3 + Math.sin(x / 9 + z / 7) * 1.5) % 3 + 3) % 3] : rock;
    const kBase = meadow ? SPLAT.sod : SPLAT.litter;
    const baseCol = meadow ? grass[1] : litter[0];   // #401 the plain colour of the base texture (a neutral tint)
    const special = bed || wet || atLake || atCreek || tread || creekBank;
    c.set(bed === 'silt' ? silt : bed === 'gravel' ? gravel : wet ? wetBank : atLake ? sand : atCreek ? gravel : tread ? (meadow ? grass[1] : litter[0]) : creekBank ? grass[1] : faceRockHere ? strata
      : baseCol);
    const k = bed === 'silt' ? SPLAT.mud : bed === 'gravel' ? SPLAT.granite : wet ? SPLAT.mud : atLake ? SPLAT.sand : atCreek ? SPLAT.granite : tread ? (meadow ? SPLAT.sod : SPLAT.litter) : creekBank ? SPLAT.sod : faceRockHere ? SPLAT.granite
      : kBase;
    const rw = special || faceRockHere ? 0 : rockShare(slope);
    if (rw > 0) setSplatMix(splatA, splatB, i, kBase, SPLAT.granite, rw);
    else setSplat(splatA, splatB, i, k);
    const ref = SPLAT_REF[k];
    col.set([c.r / ref.r, c.g / ref.g, c.b / ref.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSplatA', new THREE.BufferAttribute(splatA, 3));
  geo.setAttribute('aSplatB', new THREE.BufferAttribute(splatB, 3));
  geo.setAttribute('aTrail', new THREE.BufferAttribute(trailD, 1));
  geo.setAttribute('aTrailDir', new THREE.BufferAttribute(trailDir, 2));
  geo.setAttribute('aFeat', new THREE.BufferAttribute(feat, 3));   // #384
  geo.setAttribute('aBank', new THREE.BufferAttribute(bankW, 1));   // #400
  geo.setAttribute('aLitter', new THREE.BufferAttribute(litW, 1));   // #437
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, oroTerrainMaterial());   // #362 pixel ground textures
  ground.receiveShadow = true;
  ground.name = 'oro-terrain';
  scene.add(ground);
  // #352 The game paths: a faint brown worn line over the ground (no slabs), and their boulder steps.
  // #372 a pixel dirt ramp (#3a2a1a..#8a6a48 in frame), world-projected at 32 texels/m, not a flat orange strip
  const gameRibbon = pathRibbon(ORO_GAME, planeMeshHeight(heightAt, H, seg), { color: 0xffffff, width: 1.0 });
  if (typeof document !== 'undefined') {
    const rp = gameRibbon.geometry.attributes.position, uv = new Float32Array(rp.count * 2);
    for (let i = 0; i < rp.count; i++) uv.set([rp.getX(i) / 2, rp.getZ(i) / 2], i * 2);
    gameRibbon.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    gameRibbon.material.map = pathDirtTexture();
    // #383 an animal run, not a second trail: fainter (the ground shows through in dithered texels), thinning to nothing
    // at its edges, and broken into stretches with gaps of plain litter between them.
    const across = new Float32Array(rp.count); for (let i = 0; i < rp.count; i++) across[i] = i % 2 ? 1 : -1;
    gameRibbon.geometry.setAttribute('aAcross', new THREE.BufferAttribute(across, 1));
    gameRibbon.material.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAcross; varying float vAcross; varying vec2 vRunW;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvAcross = aAcross; vRunW = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vAcross; varying vec2 vRunW;
float runHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float runNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(runHash(i), runHash(i + vec2(1, 0)), f.x), mix(runHash(i + vec2(0, 1)), runHash(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
{
  const float B[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
  ivec2 q = ivec2(mod(floor(vRunW * 32.0), 4.0)); float th = (B[q.x + q.y * 4] + 0.5) / 16.0;
  float centre = 1.0 - smoothstep(0.15, 1.0, abs(vAcross));                       // thins out to its edges
  float run = smoothstep(0.32, 0.6, runNoise(vRunW / 5.0 + 13.0));               // stretches and gaps
  if (th > centre * run * 0.6) discard;   // #401 fainter (was 0.8): an animal run you notice, not a drawn line
}`);
    };
  } else gameRibbon.material.color.set(ramp('dirt', 4));
  scene.add(gameRibbon);

  // --- Lake and stream -------------------------------------------------------------------------
  // #365 Bass Lake and Bass Creek sit in the land: depth-coloured, rippling lake water in its carved basin; the creek
  // flowing down its cut bed with riffles and stones, into a little delta. Both animate off the frame clock.
  const lake = buildLakeMesh(heightAt);
  lake.onBeforeRender = () => tickWater(performance.now() / 1000);
  scene.add(lake);
  const stream = buildCreekMesh();
  scene.add(stream);
  scene.add(buildCreekStones(heightAt, mulberry32(365)));
  scene.add(buildCreekFoam(mulberry32(385)));   // #385 white water at the riffles and the mouth
  // #358 No wall round the deep water: you can wade in and swim.

  // #350 The overlook's view: no trees in a cone from it to the lake, so the water shows through a gap in the woods.
  const overlookView = (x, z) => {
    const O = ORO_OVERLOOK, dx = x - O.x, dz = z - O.z, d = Math.hypot(dx, dz), lx = O.look.x - O.x, lz = O.look.z - O.z;
    if (d < 4 || d > Math.hypot(lx, lz)) return d < 4;
    return (dx * lx + dz * lz) / (d * Math.hypot(lx, lz)) > Math.cos(0.42);
  };
  // --- Trees (#363): the Oro-Medonte species by zone, dense off-trail; saplings fill the understory ----------------
  //   wet    along the stream and the lake, round the marsh: white cedar and trembling aspen
  //   edge   the trail edges, the meadow rim and the clearings: white birch, aspen
  //   ridge  the ridge crests and their cliff lines, and north-facing slopes: white pine and hemlock
  //   hills  everywhere else: the hardwood hills, sugar maple, red oak and beech
  // A few dead snags stay (SNAG_SHARE). Each tree keeps its collider (a column the trunk's size, as before).
  const clear = (x, z) => onTrail(x, z, 3.5) || nearCliff(x, z, 3.5) || FLAT.some(([p, r]) => Math.hypot(x - p.x, z - p.z) < r + 2) || inCamp(x, z)
    || lakeSD(x, z) < 3 || distToPolyline(x, z, STREAM) < 4.5
    || Math.hypot(x - L.meadow.x, z - L.meadow.z) < 22 || onBank(x, z)   // #337 the bank stays bare rock
    || mask.at(x, z) || mask.at(x + 1, z) || mask.at(x - 1, z) || mask.at(x, z + 1) || mask.at(x, z - 1)   // #350 not inside a rock
    || overlookView(x, z) || MARSH.some((m) => Math.hypot(x - m.x, z - m.z) < m.r + 2) || ORO_GAME.near(x, z, 2)   // #352
    || MARK_SPOTS.some((m) => Math.hypot(x - m.x, z - m.z) < 5)   // #359 the fork's and the junction's landmarks stand clear
    || inHydroCut(x, z) || inSightLane(x, z)   // #409 no trees in the tower's hydro cut; #402 nor in its sight lanes
    || Math.hypot(x - ORO_TOWER.x, z - ORO_TOWER.z) < 14   // #423 the lookout's site is cleared round its bench
    || onRoad(x, z, 1.2);   // #436 the sideroad, its ditches and the pull-off
  const zoneAt = (x, z) => {
    if (distToPolyline(x, z, STREAM) < 16 || Math.hypot(x - ORO.lake.x, z - ORO.lake.z) < ORO.lake.r + 22
      || MARSH.some((m) => Math.hypot(x - m.x, z - m.z) < m.r + 12)) return 'wet';
    if (onTrail(x, z, 9) || Math.hypot(x - L.meadow.x, z - L.meadow.z) < 32 || clearingAt(x, z, 9) > 0 || FLAT.some(([p, r]) => Math.hypot(x - p.x, z - p.z) < r + 9) || onRoad(x, z, 6)) return 'edge';   // #436 the roadside too
    const y = heightAt(x, z), north = (heightAt(x, z + 3) - heightAt(x, z - 3)) / 6;   // north is -z: ground rising to the south faces north
    if (y > 8 || nearCliff(x, z, 16) || north > 0.12) return 'ridge';
    return 'hills';
  };
  ORO.zoneAt = zoneAt;
  const rng2 = mulberry32(363);   // species, tints and the new logs and stumps (the old draws below keep the layout)
  const rnd2 = (a, b) => a + rng2() * (b - a);
  const zoneCount = { hills: 0, ridge: 0, wet: 0, edge: 0, snag: 0 };
  const standing = [];   // #384
  // #435
  let liveSet = null;   // the planted trees still standing (clearings and gaps took some out)
  const liveTree = (t) => (liveSet ??= new Set([...kit.instances.values()].flat())).has(t.e);
  const plant = (x, z, y, r) => {
    const zone = zoneAt(x, z);
    // #437 set down on the lowest ground round the foot (not its centre), so on a slope the downhill roots run into the
    // ground instead of standing over it
    for (let a = 0; a < 6.28; a += 1.047) y = Math.min(y, heightAt(x + Math.cos(a) * 0.9, z + Math.sin(a) * 0.9));
    y -= 0.03;
    if (rng2() < SNAG_SHARE) {   // a dead one
      const h = rnd2(9, 16);
      kit.add(rng2() < 0.5 ? 'snag:0' : 'snag:1', x, y, z, rng2() * 6.28, [h * 0.9, h * 0.85, h * 0.9]);
      zoneCount.snag++;
      return h;
    }
    let sp = pickSpecies(zone, rng2());
    if (sp === 'birch' && Math.hypot(x - L.forkJunction.x, z - L.forkJunction.z) < 32) sp = 'maple';   // #359 white birches mark the junction, not the fork
    const [h0, h1] = GROWN[sp], h = rnd2(h0, h1);
    const key = `${sp}:${Math.floor(rng2() * 3)}`, s = h / TREE_H[key];
    const v = rnd2(0.82, 1.04), warm = rnd2(-0.04, 0.08);
    const sx = s * rnd2(0.88, 1.12), sz = s * rnd2(0.88, 1.12);
    kit.add(key, x, y, z, rng2() * 6.28, [sx, s, sz], { x: rnd2(-0.03, 0.03), z: rnd2(-0.03, 0.03) },
      new THREE.Color(v * (1 + warm), v, v * (1 - warm)));
    zoneCount[zone]++;
    { const list = kit.instances.get(key); standing.push({ x, z, sp, h, key, e: list[list.length - 1], s: Math.max(sx, sz) }); }   // #384 for the needle carpets and root mats (#431 and the trail's blazes; #424 s: the shore branch's)
    crownR = (CROWN_COLLIDER[sp] ?? 0) * s;   // #381 a low crown (cedar) gets a collider round it
    return h;
  };
  let crownR = 0;
  const rnd = (a, b) => a + rng() * (b - a);
  const burn = (n) => { for (let i = 0; i < n; i++) rng(); };   // the draws the old pine and snag placement made: same layout as before
  let trees = 0;
  const woodsC0 = colliders.length;   // #393 the trees', logs' and stumps' colliders start here (cleared out of the new clearings below)
  const SP = 7;   // #346 a bigger map: a little sparser (still dense off-trail), so the tree and collider counts stay sane
  for (let gx = -H + 4; gx < H - 4; gx += SP) for (let gz = -H + 4; gz < H - 4; gz += SP) {
    const x = gx + (rng() - 0.5) * SP * 0.85, z = gz + (rng() - 0.5) * SP * 0.85;
    if (clear(x, z)) continue;
    const y = heightAt(x, z); rnd(9, 19); const r = rnd(0.22, 0.5);
    burn(rng() < 0.18 ? 2 : 8);
    crownR = 0;
    const h = plant(x, z, y, r), cr = Math.max(r, crownR);
    solid(x - cr, z - cr, x + cr, z + cr, y + h);
    trees++;
  }
  // #350 dense trees close behind the trail's rock walls
  for (const { x, z } of extraTrees) {
    if (clear(x, z)) continue;
    const y = heightAt(x, z); rnd(10, 18); const r = rnd(0.25, 0.45);
    burn(rng() < 0.35 ? 2 : 4);
    crownR = 0;
    const h = plant(x, z, y, r), cr = Math.max(r, crownR);
    solid(x - cr, z - cr, x + cr, z + cr, y + h);
    trees++;
  }
  // Saplings of the zone's species in the understory (where the young pines were).
  for (let i = 0, n = 0; i < 12000 && n < 1800; i++) {
    const x = rnd(-H + 4, H - 4), z = rnd(-H + 4, H - 4);
    if (clear(x, z)) continue;
    const y = heightAt(x, z);
    burn(3);
    const sp = pickSpecies(zoneAt(x, z), rng2());
    kit.add(`sapling:${sp}`, x, y, z, rng2() * 6.28, rnd2(SAPLING_H[0], SAPLING_H[1]) / TREE_H[`sapling:${sp}`]);   // #381 short: you see over them
    n++;
  }
  // Fallen logs and stumps on the woods floor, off the trail and the game paths; each is solid (a log is low enough to hop).
  const logClear = (x, z) => clear(x, z) || onTrail(x, z, 5) || ORO_GAME.near(x, z, 4);
  const logs = [];   // #404
  const windthrows = [];   // #388 where the root plates stand (the gym's 'Windthrow (root plate)' teleport)
  for (let i = 0, n = 0; i < 4000 && n < 140; i++) {
    const x = rnd2(-H + 10, H - 10), z = rnd2(-H + 10, H - 10), a = rng2() * 6.28, dx = Math.cos(a) * 3.5, dz = -Math.sin(a) * 3.5;
    if (logClear(x, z) || logClear(x + dx, z + dz) || logClear(x - dx, z - dz)) continue;
    const y0 = heightAt(x - dx, z - dz), y1 = heightAt(x + dx, z + dz);
    // #411 the log lies along the ground: only where the ground under it is near a straight line (not floating over a dip
    // or sunk into a hump), tilted with that line
    if ([-0.6, -0.3, 0, 0.3, 0.6].some((t) => Math.abs(heightAt(x + dx * t * 2, z + dz * t * 2) - (y0 + (y1 - y0) * (t + 0.5))) > 0.16)) continue;
    kit.add(`fallenLog:${n % 2}`, x, (y0 + y1) / 2 - 0.08, z, a, 1, { x: 0, z: Math.atan2(y1 - y0, 7) });
    logs.push({ x, z, y: (y0 + y1) / 2 + 0.38 });   // #404 where a chipmunk can sit up
    for (let k = -2; k <= 2; k++) {   // five short boxes along it, 0.55 m tall (#411 taller where a windthrow's butt is held up)
      const px = x + dx * k * 0.4, pz = z + dz * k * 0.4, py = heightAt(px, pz);
      const top = n % 2 === 0 ? Math.max(0.55, windthrowAxisY(3.5 + k * 1.4) + 0.3) : 0.55;
      colliders.push(new THREE.Box3(new THREE.Vector3(px - 0.45, py - 1, pz - 0.45), new THREE.Vector3(px + 0.45, py + top, pz + 0.45)));
    }
    if (n % 2 === 0) {   // #388 the windthrow root plate standing up at the log's foot: a solid wall 2.3 m across (#411 ~1.5 m tall)
      const ux = Math.cos(a), uz = -Math.sin(a), qx = x - ux * 3.75, qz = z - uz * 3.75, qy = heightAt(qx, qz);
      for (const k of [-0.8, 0, 0.8]) {   // three boxes across the plate (it stands across the log's line)
        const bx = qx + uz * k, bz = qz - ux * k;
        colliders.push(new THREE.Box3(new THREE.Vector3(bx - 0.45, qy - 1, bz - 0.45), new THREE.Vector3(bx + 0.45, qy + WINDTHROW.buttY + 1.05 * WINDTHROW.ky, bz + 0.45)));
      }
      const pxw = x - ux * 5.1, pzw = z - uz * 5.1;   // the pit it tore out, beyond the plate, sat on the ground itself
      kit.add('windthrowPit', pxw, heightAt(pxw, pzw) - 0.04, pzw, a, 1);
      windthrows.push({ x: qx, z: qz, ux, uz });
    }
    n++;
  }
  for (let i = 0, n = 0; i < 4000 && n < 220; i++) {
    const x = rnd2(-H + 6, H - 6), z = rnd2(-H + 6, H - 6);
    if (logClear(x, z)) continue;
    const v = rng2() < 0.6 ? 0 : 1, y = heightAt(x, z), rs = v ? 0.4 : 0.34;
    kit.add(`stump:${v}`, x, y, z, rng2() * 6.28, rnd2(0.85, 1.2));
    solid(x - rs, z - rs, x + rs, z + rs, y + (v ? 1.4 : 0.45));
    n++;
  }
  // #454 Thicker woods (director: 'I would like to see the woods get a bit more thick'). The 7 m planting grid left the
  // deep woods evenly thin (half the 20 m cells held five trees or fewer). Dense mixed stands now fill about two fifths of
  // the deep woods: patches picked by a soft noise field, planted on a 3.8 m jittered grid between the trees already
  // there, with saplings, shrubs and fern clumps under them and extra deadfall (every other log with its root plate).
  // Only in the deep woods (the hardwood hills and the ridges), never in the edge zone: the trail corridor and its
  // sightlines, the meadow rim, the clearings, the campsites, the roadside and the lake shore keep their old, open
  // planting, so the contrast between close woods and open ground reads. Stands stay walkable (2.5 m clear between
  // trunks at least) and keep off the cliffs, the game paths and the landmarks. Its own random streams: the rest of the
  // layout is unchanged. The new trees are in the same instanced kits, so the culling and impostor tiers take them.
  {
    const DENSE = { scale: 70, cut: 0.52, sp: 3.8, gap: 2.5, edgeOff: 14, shore: 16, saplings: 2.4, shrubs: 1.2, logs: 0.035 };
    ORO.dense = DENSE;
    const h2 = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ 0x454; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const vn = (x, z) => {   // smooth value noise, 0..1
      const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
      const a = h2(i, j) + (h2(i + 1, j) - h2(i, j)) * sx, b = h2(i, j + 1) + (h2(i + 1, j + 1) - h2(i, j + 1)) * sx;
      return a + (b - a) * sz;
    };
    const standK = (x, z) => 0.65 * vn(x / DENSE.scale, z / DENSE.scale) + 0.35 * vn(x / (DENSE.scale * 0.4) + 31, z / (DENSE.scale * 0.4) - 17);
    const deep = (x, z) => { const zn = zoneAt(x, z); return zn === 'hills' || zn === 'ridge'; };
    const inStand = (x, z) => standK(x, z) > DENSE.cut && deep(x, z) && !onTrail(x, z, DENSE.edgeOff) && lakeSD(x, z) > DENSE.shore
      && !nearCliff(x, z, 6) && !ORO_GAME.near(x, z, 3) && !inCamp(x, z) && !onRoad(x, z, 10)
      && Math.hypot(x - L.meadow.x, z - L.meadow.z) > 40 && !FLAT.some(([p, r]) => Math.hypot(x - p.x, z - p.z) < r + 12)
      && !(clearingAt(x, z, 14) > 0);
    ORO.inStand = inStand;
    // a hash of the trunks already standing, so the new ones keep their distance
    const cell = 4, grid = new Map(), key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
    const addPt = (x, z) => { const k = key(x, z); (grid.get(k) ?? grid.set(k, []).get(k)).push(x, z); };
    for (const t of standing) addPt(t.x, t.z);
    const crowded = (x, z, d) => {
      const i0 = Math.floor(x / cell), j0 = Math.floor(z / cell);
      for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
        const l = grid.get(`${i},${j}`); if (!l) continue;
        for (let k = 0; k < l.length; k += 2) if (Math.hypot(l[k] - x, l[k + 1] - z) < d) return true;
      }
      return false;
    };
    const r5 = mulberry32(454), u5 = (a, b) => a + r5() * (b - a);
    let added = 0, saplings = 0, shrubs = 0, logs5 = 0;
    for (let gx = -H + 8; gx < H - 8; gx += DENSE.sp) for (let gz = -H + 8; gz < H - 8; gz += DENSE.sp) {
      const x = gx + u5(-0.42, 0.42) * DENSE.sp, z = gz + u5(-0.42, 0.42) * DENSE.sp;
      if (!inStand(x, z) || clear(x, z) || crowded(x, z, DENSE.gap)) continue;
      const y = heightAt(x, z), r = u5(0.2, 0.4);
      crownR = 0;
      const h = plant(x, z, y, r) * u5(0.75, 0.95), cr = Math.max(r, crownR);
      solid(x - cr, z - cr, x + cr, z + cr, y + h);
      addPt(x, z); added++; trees++;
      // the understory under it: saplings of the stand's species, a shrub now and then, a fern clump
      for (let k = 0, n = Math.floor(DENSE.saplings + r5()); k < n; k++) {
        const sx = x + u5(-1.9, 1.9), sz = z + u5(-1.9, 1.9);
        if (clear(sx, sz) || crowded(sx, sz, 0.9)) continue;
        const sp = pickSpecies(zoneAt(sx, sz), r5());
        kit.add(`sapling:${sp}`, sx, heightAt(sx, sz), sz, r5() * 6.28, u5(SAPLING_H[0], SAPLING_H[1]) / TREE_H[`sapling:${sp}`]); saplings++;
      }
      if (r5() < DENSE.shrubs / 3) {
        const bx = x + u5(-1.7, 1.7), bz = z + u5(-1.7, 1.7);
        if (!clear(bx, bz) && !crowded(bx, bz, 0.8)) { kit.add(r5() < 0.6 ? 'bush:0' : 'fernClump:0', bx, heightAt(bx, bz) - 0.03, bz, r5() * 6.28, u5(0.8, 1.3)); shrubs++; }
      }
      // deadfall: a fallen log along the ground now and then, with its root plate on every other one
      if (r5() < DENSE.logs) {
        const a = r5() * 6.28, dx = Math.cos(a) * 3.5, dz = -Math.sin(a) * 3.5, lx = x + u5(-1.5, 1.5), lz = z + u5(-1.5, 1.5);
        if ([0, 1, -1].some((t) => logClear(lx + dx * t, lz + dz * t) || !inStand(lx + dx * t, lz + dz * t))) continue;
        const y0 = heightAt(lx - dx, lz - dz), y1 = heightAt(lx + dx, lz + dz);
        if ([-0.6, -0.3, 0, 0.3, 0.6].some((t) => Math.abs(heightAt(lx + dx * t * 2, lz + dz * t * 2) - (y0 + (y1 - y0) * (t + 0.5))) > 0.16)) continue;
        const v = logs5 % 2;
        kit.add(`fallenLog:${v}`, lx, (y0 + y1) / 2 - 0.08, lz, a, 1, { x: 0, z: Math.atan2(y1 - y0, 7) });
        logs.push({ x: lx, z: lz, y: (y0 + y1) / 2 + 0.38 });
        for (let k = -2; k <= 2; k++) {
          const px = lx + dx * k * 0.4, pz = lz + dz * k * 0.4, py = heightAt(px, pz);
          const top = v === 0 ? Math.max(0.55, windthrowAxisY(3.5 + k * 1.4) + 0.3) : 0.55;
          colliders.push(new THREE.Box3(new THREE.Vector3(px - 0.45, py - 1, pz - 0.45), new THREE.Vector3(px + 0.45, py + top, pz + 0.45)));
        }
        if (v === 0) {
          const ux = Math.cos(a), uz = -Math.sin(a), qx = lx - ux * 3.75, qz = lz - uz * 3.75, qy = heightAt(qx, qz);
          for (const k of [-0.8, 0, 0.8]) {
            const bx = qx + uz * k, bz = qz - ux * k;
            colliders.push(new THREE.Box3(new THREE.Vector3(bx - 0.45, qy - 1, bz - 0.45), new THREE.Vector3(bx + 0.45, qy + WINDTHROW.buttY + 1.05 * WINDTHROW.ky, bz + 0.45)));
          }
          const pxw = lx - ux * 5.1, pzw = lz - uz * 5.1;
          kit.add('windthrowPit', pxw, heightAt(pxw, pzw) - 0.04, pzw, a, 1);
          windthrows.push({ x: qx, z: qz, ux, uz });
        }
        logs5++;
      }
    }
    ORO.denseStands = { trees: added, saplings, shrubs, logs: logs5 };
  }
  ORO.treeZones = zoneCount;
  // #393 Open the new clearings: take out the trees, snags, logs, stumps and woods cover inside each (and the downhill
  // view cut at the ridge opening), with their colliders. Saplings stay in the rim's last 2 m (the soft edge).
  {
    const WOODY = /^(maple|oak|beech|aspen|birch|whitePine|hemlock|cedar|snag|fallenLog|stump|windthrowPit|fern|fernClump|bush)(:|$)/;
    const inside = (x, z, pad = 0) => lakeSD(x, z) > 0 && clearingAt(x, z, pad) > 0;
    let cut = 0;
    for (const [key, list] of kit.instances) {
      const woody = WOODY.test(key), sapling = key.startsWith('sapling:');
      if (!woody && !sapling) continue;
      const keep = list.filter((e) => { const x = e.m.elements[12], z = e.m.elements[14]; return !(woody ? inside(x, z, key.startsWith('fallenLog') ? 4 : 2) : inside(x, z, -2)); });
      cut += list.length - keep.length;
      kit.instances.set(key, keep);
    }
    const kept = colliders.slice(woodsC0).filter((b) => !inside((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, 2.5));
    colliders.length = woodsC0; colliders.push(...kept);
    for (let i = standing.length - 1; i >= 0; i--) if (inside(standing[i].x, standing[i].z, 2)) standing.splice(i, 1);
    for (let i = windthrows.length - 1; i >= 0; i--) if (inside(windthrows[i].x, windthrows[i].z, 4)) windthrows.splice(i, 1);
    ORO.clearingCut = cut;
    const r3 = mulberry32(3931);   // saplings of the rim's species round each one (and along the view cut), between the shrubs
    for (const c of ORO_CLEARINGS) for (let i = 0, m = Math.round(c.r * 1.6); i < m; i++) {
      const a = r3() * 6.283, d = c.r + (r3() - 0.3) * 4, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
      if (onTrail(x, z, 3) || ORO_GAME.near(x, z, 3) || lakeSD(x, z) < 1 || nearCliff(x, z, 2) || mask.at(x, z)) continue;
      const sp = pickSpecies(c.wet ? 'wet' : 'edge', r3());
      kit.add(`sapling:${sp}`, x, heightAt(x, z), z, r3() * 6.28, (SAPLING_H[0] + r3() * (SAPLING_H[1] - SAPLING_H[0])) / TREE_H[`sapling:${sp}`]);
    }
  }
  // #431 Trail blazes: a yellow paint mark on a trunk beside the trail about every 25 m from the car to the fire tower, one
  // facing each way along it (so you see the next one walking out and walking back). Where no tree stands near enough,
  // a short cedar post carries it.
  const blazes = layBlazes();
  function layBlazes() {
    const trail = TRAILS[0], len = polylineLength(trail), marks = [], posts = [];
    const rAt = new Map();   // kit key -> (local y) -> trunk radius there (from the bark's vertices)
    const trunkR = (key, y) => {
      let f = rAt.get(key);
      if (!f) {
        const tris = [];   // the bark's triangles (non-indexed), sliced at the height asked for
        for (const part of kit.protos.get(key)?.parts ?? []) {
          if (!Object.entries(kit.mats).some(([k, m]) => m === part.mat && k.startsWith('bark_'))) continue;
          tris.push(part.geo.attributes.position.array);
        }
        f = (yy) => {   // the trunk's radius at local height yy: where its triangles' edges cut that plane, near the axis
          let r = 0;
          for (const A of tris) for (let i = 0; i < A.length; i += 9) for (let e = 0; e < 3; e++) {
            const a = i + e * 3, b = i + ((e + 1) % 3) * 3, ya = A[a + 1], yb = A[b + 1];
            if ((ya - yy) * (yb - yy) > 0 || ya === yb) continue;
            const t = (yy - ya) / (yb - ya), x = A[a] + (A[b] - A[a]) * t, z = A[a + 2] + (A[b + 2] - A[a + 2]) * t, d = Math.hypot(x, z);
            if (d < 1.2) r = Math.max(r, d);   // the bole, not a limb reaching out at this height
          }
          return r;
        };
        rAt.set(key, f);
      }
      return f(y);
    };
    const live = (t) => kit.instances.get(t.key)?.includes(t.e);
    const OK = /^(maple|oak|beech|aspen|whitePine|hemlock):/;   // straight single trunks (not the birch stools or leaning cedars)
    const _p = new THREE.Vector3(), _c = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion();
    for (let s = 12; s < len - 6; s += 25) {
      const q = pointAtArc(trail, s);
      let best = null, bd = Infinity;
      for (const t of standing) {
        if (!OK.test(t.key ?? '') || Math.abs(t.x - q.x) > 10 || Math.abs(t.z - q.z) > 10) continue;
        const along = (t.x - q.x) * q.dx + (t.z - q.z) * q.dz, d = distToPolyline(t.x, t.z, trail);
        if (d < 2.6 || d > 8 || Math.abs(along) > 7 || !live(t)) continue;
        const score = d + Math.abs(along) * 0.5;
        if (score < bd) { bd = score; best = t; }
      }
      const faces = [-1, 1].map((k) => ({ x: q.x + q.dx * 10 * k, z: q.z + q.dz * 10 * k }));   // where each mark is seen from
      let ly = 0, r = 0;
      if (best) {
        best.e.m.decompose(_c, _q, _s);
        ly = 1.7 / _s.y; r = trunkR(best.key, ly) * 0.97;
        if (!(r > 0.05)) best = null;
      }
      if (best) {
        for (const f of faces) {   // the point on the bark facing f: try round the trunk in the tree's own frame
          let pick = null, pd = Infinity;
          for (let i = 0; i < 24; i++) {
            const a = i / 24 * Math.PI * 2;
            _p.set(Math.cos(a) * r, ly, Math.sin(a) * r).applyMatrix4(best.e.m);
            const d2 = Math.hypot(_p.x - f.x, _p.z - f.z);
            if (d2 < pd) { pd = d2; pick = _p.clone(); }
          }
          const axis = new THREE.Vector3(0, ly, 0).applyMatrix4(best.e.m), n = pick.clone().sub(axis).setY(0).normalize();
          marks.push({ at: pick.addScaledVector(n, 0.012), yaw: Math.atan2(n.x, n.z), tree: best });
        }
      } else {   // a post at the trail's edge
        const side = (s / 25) % 2 < 1 ? 1 : -1, px = q.x - q.dz * 2.4 * side, pz = q.z + q.dx * 2.4 * side, y = heightAt(px, pz);
        if (lakeSD(px, pz) < 1 || nearCliff(px, pz, 1)) continue;
        posts.push({ x: px, y, z: pz });
        for (const f of faces) { const a = Math.atan2(f.x - px, f.z - pz); marks.push({ at: new THREE.Vector3(px + Math.sin(a) * 0.08, y + 1.15, pz + Math.cos(a) * 0.08), yaw: a, post: true }); }
        colliders.push(new THREE.Box3(new THREE.Vector3(px - 0.1, y - 0.5, pz - 0.1), new THREE.Vector3(px + 0.1, y + 1.4, pz + 0.1)));
      }
    }
    const paint = new THREE.InstancedMesh(new THREE.BoxGeometry(0.15, 0.3, 0.03), new THREE.MeshLambertMaterial({ color: 0xd8a420 }), Math.max(1, marks.length));
    paint.name = 'trail-blazes';
    const m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    marks.forEach((b, i) => paint.setMatrixAt(i, m.compose(b.at, _q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.yaw), one)));
    paint.count = marks.length; paint.instanceMatrix.needsUpdate = true; paint.computeBoundingSphere();
    scene.add(paint);
    if (posts.length) {
      const wood = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 1.6, 0.14).translate(0, 0.6, 0), new THREE.MeshLambertMaterial({ color: 0x6a5240 }), posts.length);
      wood.name = 'trail-blaze-posts';
      posts.forEach((p, i) => wood.setMatrixAt(i, m.makeTranslation(p.x, p.y - 0.2, p.z)));
      wood.instanceMatrix.needsUpdate = true; wood.computeBoundingSphere(); scene.add(wood);
    }
    return { marks, posts, mesh: paint, every: 25 };
  }

  // #384 needle carpets under the pines and hemlocks (4-6 m round, by height) and root mats round the big trees (2-3 m)
  for (const t of standing) {
    const conifer = t.sp === 'whitePine' || t.sp === 'hemlock' || t.sp === 'cedar', Rn = conifer ? 3 + t.h * 0.12 : 0, Rr = t.h > 14 ? 1.6 + t.h * 0.05 : 0;
    const Rl = !conifer && !t.key.startsWith('snag') ? 1.6 + t.h * 0.06 : 0, R = Math.max(Rn, Rr, Rl);   // #437 a hardwood's own leaf fall
    if (!R) continue;
    const i0 = Math.round((t.x + H) / cellM), j0 = Math.round((t.z + H) / cellM), n = Math.ceil(R / cellM);
    for (let j = j0 - n; j <= j0 + n; j++) for (let k = i0 - n; k <= i0 + n; k++) {
      if (j < 0 || k < 0 || j > seg || k > seg) continue;
      const v = vAt[j * (seg + 1) + k]; if (v < 0) continue;
      const d = Math.hypot(-H + k * cellM - t.x, -H + j * cellM - t.z);
      if (Rn) feat[v * 3] = Math.max(feat[v * 3], Math.min(1, 1.4 * (1 - d / Rn)));
      if (Rr) feat[v * 3 + 1] = Math.max(feat[v * 3 + 1], Math.min(1, 1.6 * (1 - d / Rr)));
      if (Rl) litW[v] = Math.max(litW[v], Math.min(1, 1.5 * (1 - d / Rl)));
    }
  }
  geo.attributes.aFeat.needsUpdate = true;
  geo.attributes.aLitter.needsUpdate = true;
  for (let i = 0, n = 0; i < 24000 && n < 6000; i++) {
    const x = rnd(-H + 3, H - 3), z = rnd(-H + 3, H - 3);
    if (onTrail(x, z, 1.6) || nearCliff(x, z, 1.5) || lakeSD(x, z) < 0 || mask.at(x, z)) continue;
    if (Math.hypot(x - L.meadow.x, z - L.meadow.z) < 26) continue;   // #364 the meadow's own field (OroFlora below)
    const key = rng() < 0.5 ? 'fern:0' : rng() < 0.5 ? 'bush:0' : 'grass:0';
    kit.add(key, x, heightAt(x, z), z, rng() * 6.28, rnd(0.8, 1.5));
    n++;
  }
  // #391 Rock features where nature puts them, laid after the trees (clear of every trunk) so nothing else moves:
  // low granite outcrop shelves breaking through the hillside on both ridges (two or three whalebacks stepping up the
  // slope, plucked faces downhill), and a mossy boulder ledge on the stream's bank. Solid, on the rock mask.
  const rockFeatures = [];
  {
    const grad = (x, z) => [(heightAt(x + 1.5, z) - heightAt(x - 1.5, z)) / 3, (heightAt(x, z + 1.5) - heightAt(x, z - 1.5)) / 3];
    const clearOfTrees = (x, z, r) => standing.every((t) => Math.hypot(t.x - x, t.z - z) > r) && extraTrees.every((t) => Math.hypot(t.x - x, t.z - z) > r);
    const free = (x, z, r) => !keepOut(x, z, r) && !onTrail(x, z, r + 8) && !nearCliff(x, z, r + 4) && clearOfTrees(x, z, r) && !mask.at(x, z) && !mask.at(x + r, z) && !mask.at(x - r, z) && !mask.at(x, z + r) && !mask.at(x, z - r);
    const segClear = (ax, az, bx, bz) => { for (let t = 0.15; t <= 1; t += 0.05) { const x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (!clearOfTrees(x, z, 1.3)) return false; } return true; };
    const lookAt = (x, z, prefer, d = 13) => {   // a spot d m out with nothing in the way, as near the preferred side as can be
      let best = null;
      for (let k = 0; k < 16; k++) {
        const a = prefer + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8), lx = x + Math.sin(a) * d, lz = z + Math.cos(a) * d;
        if (!keepOut(lx, lz, 0) && segClear(lx, lz, x, z)) { best = { x: lx, z: lz }; break; }
      }
      return best ?? { x: x + Math.sin(prefer) * d, z: z + Math.cos(prefer) * d };
    };
    const put = (key, x, z, rot, sc) => {
      const gr = groundRock(key, x, z, sc, heightAt, { dy: 0 });
      colliders.push(...kit.place(key, x, gr.y, z, rot, sc, tiltFor(rot, gr.slope, 0.9)));
      mask.disc(x, z, 2.2 * sc, 1);
    };
    // the outcrops: per ridge, the two steepest open spots on its hillside (slope 0.22-0.5), at least 80 m apart
    const ridges = [{ name: 'middle ridge', z: (x) => [midCrest(x) - 55, midCrest(x) + 15], x: [-160, 140] }, { name: 'north ridge', z: () => [-300, -232], x: [-170, 150] }];
    for (const R of ridges) {
      const cand = [];
      for (let x = R.x[0]; x <= R.x[1]; x += 6) { const [z0, z1] = R.z(x); for (let z = z0; z <= z1; z += 6) {
        const [gx, gz] = grad(x, z), sl = Math.hypot(gx, gz);
        if (sl > 0.22 && sl < 0.5 && free(x, z, 6)) cand.push({ x, z, sl, gx, gz });
      } }
      cand.sort((a, b) => b.sl - a.sl);
      const picked = [];
      for (const c of cand) { if (picked.length >= 2) break; if (picked.every((p) => Math.hypot(p.x - c.x, p.z - c.z) > 80)) picked.push(c); }
      for (const c of picked) {
        const down = Math.atan2(-c.gx, -c.gz), sl = c.sl, ux = -c.gx / sl, uz = -c.gz / sl;   // the plucked face downhill
        // bedrock, not a loose boulder: big enough that a 1.5-2 m plucked face shows downhill once it is bedded in
        put('outcropShelf:1', c.x, c.z, down, 1.6);
        if (free(c.x - ux * 6 + uz * 8, c.z - uz * 6 - ux * 8, 4)) put('outcropShelf:0', c.x - ux * 6 + uz * 8, c.z - uz * 6 - ux * 8, down + 0.2, 1.4);   // a second whaleback up the slope, off to one side
        if (free(c.x + ux * 4 - uz * 10, c.z + uz * 4 + ux * 10, 3)) put('outcropShelf:2', c.x + ux * 4 - uz * 10, c.z + uz * 4 + ux * 10, down - 0.3, 1.2);
        rockFeatures.push({ kind: 'outcrop', ridge: R.name, x: c.x, z: c.z, look: lookAt(c.x, c.z, Math.atan2(ux, uz), 18) });
      }
    }
    // the stream ledge: mossy boulders stepping down to the water on its west bank, two thirds of the way down
    {
      let best = null;
      for (let i = 1; i < STREAM.length && !best; i++) for (let t = 0.2; t <= 0.8 && !best; t += 0.1) {
        const a = STREAM[i - 1], b = STREAM[i], x0 = a.x + (b.x - a.x) * t, z0 = a.z + (b.z - a.z) * t, l = Math.hypot(b.x - a.x, b.z - a.z);
        const nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l, side = nx < 0 ? 1 : -1;   // toward the west bank
        const ck = creekAt(x0, z0), off = (ck ? ck.halfBed : 2) + 2.4, x = x0 + nx * side * off, z = z0 + nz * side * off;
        if (i < STREAM.length - 2 || onTrail(x, z, 8) || ORO_GAME.near(x, z, 3) || !clearOfTrees(x, z, 3.5)) continue;
        best = { x, z, nx: nx * side, nz: nz * side, ax: (b.x - a.x) / l, az: (b.z - a.z) / l };
      }
      if (best) {
        const { x, z, nx, nz, ax, az } = best, along = Math.atan2(ax, az);
        put('ledgeBoulder:0', x, z, along, 1);
        put('ledgeBoulder:0', x + ax * 2.8 + nx * 1.2, z + az * 2.8 + nz * 1.2, along + 0.5, 0.8);
        put('boulder:1', x - ax * 2.6 + nx * 0.8, z - az * 2.6 + nz * 0.8, along, 0.7);
        put('outcropShelf:2', x - nx * 1.4 + ax * 0.6, z - nz * 1.4 + az * 0.6, Math.atan2(-nx, -nz), 0.55);   // the low step at the water
        rockFeatures.push({ kind: 'stream ledge', x, z, look: lookAt(x, z, Math.atan2(-nx, -nz), 11) });   // from across the stream
      }
    }
  }
  ORO.rockFeatures = rockFeatures;
  // #384 Low ground cover you walk through (cards, no colliders), on its own random stream so nothing else moves:
  // fern clumps gathered in the damp, shaded woods (3-7 fronds each), low grass tufts scattered through the woods,
  // and reeds and sedge along the wet edges (the lake, the creek, the marsh pools). Kept off the trail and game paths.
  {
    const r4 = mulberry32(384), u4 = (a, b) => a + r4() * (b - a);
    const sl4 = (x, z) => Math.hypot(heightAt(x + 0.8, z) - heightAt(x - 0.8, z), heightAt(x, z + 0.8) - heightAt(x, z - 0.8)) / 1.6;
    const off = (x, z) => onTrail(x, z, 1.8) || ORO_GAME.near(x, z, 1.2) || nearCliff(x, z, 1.5) || lakeSD(x, z) < 0.2 || rockAt(x, z)   // #391 (where a boulder was taken away it grows back)
      || Math.hypot(x - L.meadow.x, z - L.meadow.z) < 26 || FLAT.some(([p, r]) => Math.hypot(x - p.x, z - p.z) < r);
    const cover = { ferns: 0, tufts: 0, wet: 0 };
    // most of it within 25 m of the trails, where you walk and look; the rest anywhere in the woods
    const trailLen = TRAILS.map((t) => polylineLength(t));
    const spot = (near, far) => {
      if (r4() < 0.3) return [u4(-H + 6, H - 6), u4(-H + 6, H - 6)];
      const ti = r4() < trailLen[0] / (trailLen[0] + (trailLen[1] ?? 0)) ? 0 : 1, q = pointAtArc(TRAILS[ti], r4() * trailLen[ti]), o = (r4() < 0.5 ? -1 : 1) * u4(near, far);
      return [q.x - q.dz * o, q.z + q.dx * o];
    };
    for (let i = 0; i < 40000 && cover.ferns < 7000; i++) {   // fern clumps: a centre, then fronds round it
      const [x, z] = spot(3, 25);
      if (off(x, z) || sl4(x, z) > 0.4) continue;
      for (let k = 0, n = 3 + Math.floor(r4() * 5); k < n; k++) {
        const fx = x + u4(-1.4, 1.4), fz = z + u4(-1.4, 1.4); if (off(fx, fz)) continue;
        kit.add(r4() < 0.3 ? 'fernClump:0' : `fern:${Math.floor(r4() * 3)}`, fx, heightAt(fx, fz) - 0.03, fz, r4() * 6.28, u4(0.6, 1.1)); cover.ferns++;
      }
    }
    for (let i = 0; i < 30000 && cover.tufts < 9000; i++) {   // low grass tufts in the woods
      const [x, z] = spot(2.2, 20);
      if (off(x, z) || sl4(x, z) > 0.45) continue;
      kit.add(`grass:${r4() < 0.6 ? 0 : 1}`, x, heightAt(x, z) - 0.02, z, r4() * 6.28, u4(0.6, 1.0)); cover.tufts++;
    }
    for (const [p, r] of FLAT) for (let k = 0; k < Math.round(r * 5); k++) {   // the clearings' rims: tufts thinning out from the edge in
      const a = r4() * 6.283, d = r * u4(0.6, 1.15), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      if (onTrail(x, z, 1.8) || rockAt(x, z) || lakeSD(x, z) < 0.2) continue;
      kit.add(`grass:${r4() < 0.5 ? 0 : 1}`, x, heightAt(x, z) - 0.02, z, r4() * 6.28, u4(0.6, 1.0)); cover.tufts++;
    }
    for (let i = 0; i < 300000 && cover.wet < 1400; i++) {   // reeds and sedge at the wet edges
      const x = u4(-H + 4, H - 4), z = u4(-H + 4, H - 4), ls = lakeSD(x, z), ck = creekAt(x, z);
      const wetEdge = (ls > -1.5 && ls < 2.5) || (ck && ck.d > ck.halfBed - 0.4 && ck.d < ck.halfBed + 1.8) || MARSH.some((m) => Math.abs(Math.hypot(x - m.x, z - m.z) - m.r) < 1.2);
      if (!wetEdge || onTrail(x, z, 1.8) || rockAt(x, z) || Math.hypot(x - L.shore.x, z - L.shore.z) < 5) continue;
      if (r4() < 0.45) kit.add(`reeds:${Math.floor(r4() * 2)}`, x, heightAt(x, z) - 0.05, z, r4() * 6.28, u4(0.6, 1.0));
      else kit.add('grass:1', x, heightAt(x, z) - 0.02, z, r4() * 6.28, u4(0.7, 1.1));   // sedge
      cover.wet++;
    }
    ORO.groundCover = cover;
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
      const a = rnd(1.9, 2.9), d = shoreR(a) + rnd(-1.5, 5),   // #365 on the real shoreline, a few standing in the shallows
            x = ORO.lake.x + Math.cos(a) * d, z = ORO.lake.z + Math.sin(a) * d;
      kit.add(`reeds:${k % 2}`, x, heightAt(x, z), z, rng() * 6.28, rnd(0.8, 1.4));
    }
  }
  // #359 The fork's and the junction's landmarks.
  {
    const M = ORO_MARKS, gran = kit.mats.granite2, moss = kit.mats.granite0;
    const fb = M.fork.boulder, y = heightAt(fb.x, fb.z);
    for (const [side, seed] of [[-1, 21], [1, 22]]) {   // the split boulder: two halves leaning apart, a dark crack between
      const half = new THREE.Mesh(roundStone(1.7, 2.6, 2.8, seed, side), gran);   // #391 rounded, its split face flat
      half.position.set(fb.x + side * 1.15, y + 1.0, fb.z); half.rotation.set(0, 0.5, side * 0.12, 'YXZ'); half.castShadow = half.receiveShadow = true; half.name = 'fork-split-boulder'; scene.add(half);
    }
    solid(fb.x - 2.2, fb.z - 1.7, fb.x + 2.2, fb.z + 1.7, y + 2.3);
    const sn = M.fork.snag, sy = heightAt(sn.x, sn.z);
    kit.add('snag:0', sn.x, sy, sn.z, 0.7, [20, 22, 20], null, new THREE.Color(1.7, 1.65, 1.55));   // tall and bleached
    solid(sn.x - 0.4, sn.z - 0.4, sn.x + 0.4, sn.z + 0.4, sy + 20);
    const js = M.junction.slab, jy = heightAt(js.x, js.z);
    const slab = new THREE.Mesh(roundStone(4.2, 0.9, 2.8, 31), moss);   // #391 rounded
    slab.position.set(js.x, jy + 0.2, js.z); slab.rotation.set(0.05, 0.4, 0, 'YXZ'); slab.castShadow = slab.receiveShadow = true; slab.name = 'junction-moss-slab'; scene.add(slab);
    slab.add(new THREE.Mesh(topFaces(slab.geometry, 0.3, 1.02), kit.mats.mossCap0));   // mossed right over
    solid(js.x - 2, js.z - 1.6, js.x + 2, js.z + 1.6, jy + 0.65);
    M.junction.birches.forEach((t, i) => { const ty = heightAt(t.x, t.z); kit.add(`birch:${i % 2}`, t.x, ty, t.z, i * 2.1, 1.25 - i * 0.1); solid(t.x - 0.25, t.z - 0.25, t.x + 0.25, t.z + 0.25, ty + 12); });
  }
  // #366 scree and part-buried boulders at the cliff feet (visual only), kept off the trail, the gaps and the game paths
  const CLIFF_BLOCKS = cliffBlocks();
  loose.scree = layCliffScree(kit, CLIFF_BLOCKS, heightAt, { keepOut: (x, z) => onTrail(x, z, 2.5) || ORO_GAME.near(x, z, 2) || lakeSD(x, z) < 2 || distToPolyline(x, z, STREAM) < 16 });   // #400 no scree on the creek banks
  // #386 The lake bed: a couple of drowned logs and old stumps near the shore, scattered boulders, and stones and
  // freshwater mussels in the shallows (visual only, few instances; their own random stream).
  {
    const lr = mulberry32(3863), bed = (inset) => { const a = lr() * 6.283, d = shoreR(a) - inset; return { a, x: ORO.lake.x + Math.cos(a) * d, z: ORO.lake.z + Math.sin(a) * d }; };
    const deep = (x, z) => WX.lakeLevel - heightAt(x, z);
    for (let i = 0, n = 0; i < 200 && n < 2; i++) {   // drowned logs, lying out from the shore, half sunk in the bed
      const p = bed(3 + lr() * 4), dx = Math.cos(p.a), dz = Math.sin(p.a);
      if (deep(p.x, p.z) < 0.6) continue;
      const y0 = heightAt(p.x - dx * 3, p.z - dz * 3), y1 = heightAt(p.x + dx * 3, p.z + dz * 3);
      kit.add(`fallenLog:${n}`, p.x, (y0 + y1) / 2 - 0.15, p.z, -p.a + (lr() - 0.5) * 0.8, 0.85, { x: 0, z: Math.atan2(y0 - y1, 6) }, new THREE.Color(0.62, 0.6, 0.5)); n++;
    }
    for (let i = 0, n = 0; i < 200 && n < 3; i++) {   // old stumps: the trees the lake drowned
      const p = bed(1.5 + lr() * 5);
      if (deep(p.x, p.z) < 0.4) continue;
      kit.add(`stump:${n % 2}`, p.x, heightAt(p.x, p.z) - 0.1, p.z, lr() * 6.283, 0.8 + lr() * 0.3, null, new THREE.Color(0.6, 0.58, 0.5)); n++;
    }
    for (let i = 0, n = 0; i < 300 && n < 14; i++) {   // boulders across the bed
      const p = bed(2 + lr() * 22);
      if (deep(p.x, p.z) < 0.5) continue;
      kit.add(`boulder:${Math.floor(lr() * 2)}`, p.x, heightAt(p.x, p.z) - 0.3, p.z, lr() * 6.283, 0.5 + lr() * 0.5); n++;
    }
    { // #385 the creek's gravel fan: pebbles and cobbles spread out from the mouth, thinning into the lake
      const m = creekMouth();
      for (let i = 0, n = 0; i < 300 && n < 36; i++) {
        const d = lr() * 16, lat = (lr() - 0.5) * 2 * (2.2 + d * 0.38), x = m.x + m.dx * d - m.dz * lat, z = m.z + m.dz * d + m.dx * lat;
        if (mouthFan(x, z) < 0.15 || deep(x, z) < 0.03 || lr() < d / 20) continue;
        kit.add(`cobble:${Math.floor(lr() * 3)}`, x, heightAt(x, z) - 0.05, z, lr() * 6.283, 0.35 + lr() * 0.5); n++;
      }
    }
    for (let i = 0, n = 0; i < 400 && n < 26; i++) {   // the shallows: patches of river stones, cobbles and dark mussel shells
      const p = bed(0.6 + lr() * 4);
      if (deep(p.x, p.z) < 0.1 || deep(p.x, p.z) > 1.2) continue;
      for (let k = 0, m = 4 + Math.floor(lr() * 5); k < m; k++) {
        const x = p.x + (lr() - 0.5) * 2.2, z = p.z + (lr() - 0.5) * 2.2, dd = deep(x, z), y = heightAt(x, z), r = lr();
        if (dd < 0.05) continue;
        if (r < 0.3) kit.add(`cobble:${Math.floor(lr() * 3)}`, x, y - 0.04, z, lr() * 6.283, 0.5 + lr() * 0.6);
        else if (r < 0.55) kit.add(`riverStone:${lr() < 0.5 ? 0 : 1}`, x, y - 0.02, z, lr() * 6.283, 0.5 + lr() * 0.7);
        else kit.add(`riverStone:${lr() < 0.5 ? 0 : 1}`, x, y - 0.01, z, lr() * 6.283, [0.22, 0.1, 0.12], { x: 0.5, z: 0 }, new THREE.Color(0.28, 0.26, 0.34));   // a mussel, on its edge
      }
      n++;
    }
  }
  // #425 Fill the open gaps (oroGaps.js): where the canopy opens 8 m or more over the woods floor, edge shrubs, then
  // saplings, then (in the sunny middle) meadow grass and wildflowers; ferns on the shaded floor. The saplings go in the
  // tree kit here; the shrubs, ferns and grass in layFlora (gapPlan). None of it is solid. &nofill (gym) leaves them out.
  const NOFILL = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nofill');
  const slopeAt0 = (x, z) => Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2;
  const gapAllowed = (x, z) => !(Math.abs(x) > H - 4 || Math.abs(z) > H - 4 || oroTreadEdge(x, z).e < 1 || ORO_GAME.near(x, z, 0.8)
    || lakeSD(x, z) < 1.5 || distToPolyline(x, z, STREAM) < 3.5 || MARSH.some((m) => Math.hypot(x - m.x, z - m.z) < m.r + 1)
    || nearCliff(x, z, 1.5) || slopeAt0(x, z) > 0.9 || rockAt(x, z) || inCamp(x, z) || onRoad(x, z, 0.5)   // #436
    // the levelled spots stay clear (the car park, the tent pads, the shore landing, the lookout's bench), except the den's
    // apron and the camera post's, which fill in round them (the den's mouth kept clear 3.5 m)
    || FLAT.some(([p, r]) => p !== L.den && p !== L.cameraPost && Math.hypot(x - p.x, z - p.z) < r + 1)
    || Math.hypot(x - L.den.x, z - L.den.z) < 3.5 || Math.hypot(x - L.cameraPost.x, z - L.cameraPost.z) < 1.5
    // the meadow and the clearings' fields are planted already; a clearing's view cut downhill is not (it fills, low)
    || Math.hypot(x - L.meadow.x, z - L.meadow.z) < 25 || ORO_CLEARINGS.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 1));
  // crowns measured off the kit's own tree models (their footprint's mean half-width, a little in from the tips)
  const crownM = new Map(), crownOf = (key) => {
    if (!crownM.has(key)) {
      let r = 0;
      for (const p of kit.protos.get(key)?.parts ?? []) { p.geo.computeBoundingBox(); const b = p.geo.boundingBox; r = Math.max(r, (b.max.x - b.min.x + b.max.z - b.min.z) / 4); }
      crownM.set(key, r * 0.85);
    }
    return crownM.get(key);
  };
  const gaps = gapCells(canopyField(standing.map((t) => ({ x: t.x, z: t.z, R: crownOf(t.key) * (t.s ?? 1) })), H), gapAllowed);
  const gapPlan = [];   // [key, x, z, scale] for layFlora
  if (!NOFILL) {
    const gr = mulberry32(425), gu = (a, b) => a + gr() * (b - a), C = GAP.cell;
    const lowOnly = (x, z) => inHydroCut(x, z, 2) || inSightLane(x, z) || overlookView(x, z) || clearingAt(x, z) > 0;   // keep the views open: knee-high there (and in a clearing's view cut)
    const fern = (x, z) => gapPlan.push([distToPolyline(x, z, STREAM) < 25 ? 'ostrich:0' : 'bracken:2', x, z, gu(0.8, 1.2)]);   // light cards: the floor of every gap
    // sumac is the heavy one (3.5k verts): a tenth of the shrubs; juniper on the dry ridges, dogwood in the wet
    const shrubFor = (x, z) => { const zn = zoneAt(x, z), q = gr(); return zn === 'wet' ? (q < 0.6 ? 'dogwood:0' : q < 0.92 ? 'raspberry:0' : 'sumac:0') : zn === 'ridge' ? (q < 0.5 ? 'juniper:0' : q < 0.6 ? 'sumac:0' : q < 0.85 ? 'raspberry:0' : 'dogwood:0') : q < 0.1 ? 'sumac:0' : q < 0.4 ? 'dogwood:0' : q < 0.75 ? 'raspberry:0' : 'juniper:0'; };
    const SAPS = ['maple', 'aspen', 'birch', 'whitePine'];
    for (const c of gaps) {
      const j = () => [c.x + gu(-C / 2, C / 2), c.z + gu(-C / 2, C / 2)], ring = ringOf(c.d);
      if (ring === 'edge') {
        const n0 = gapPlan.length;
        if (gr() < 0.22) { const [x, z] = j(), low = lowOnly(x, z); gapPlan.push([low ? (gr() < 0.5 ? 'juniper:0' : 'raspberry:0') : shrubFor(x, z), x, z, low ? gu(0.7, 0.9) : gu(0.75, 1.15)]); }
        if (gr() < 0.75) fern(...j());
        if (gapPlan.length === n0) gapPlan.push([gr() < 0.6 ? 'grass:2' : 'grass:1', c.x + gu(-0.5, 0.5), c.z + gu(-0.5, 0.5), gu(0.5, 0.7)]);   // never bare: a tuft at least
      } else if (ring === 'sapling') {
        if (gr() < 0.35) {
          const [x, z] = j(), sp = SAPS[Math.floor(gr() * 4)], h = lowOnly(x, z) ? gu(0.8, 1.3) : gu(1.3, 2.6);
          kit.add(`sapling:${sp}`, x, heightAt(x, z), z, gr() * 6.28, h / TREE_H[`sapling:${sp}`]);
          ORO.gapSaplings = (ORO.gapSaplings ?? 0) + 1;
        }
        const n1 = gapPlan.length;
        if (gr() < 0.8) fern(c.x + gu(-0.6, 0.6), c.z + gu(-0.6, 0.6)); if (gr() < 0.3) fern(...j());
        if (gapPlan.length === n1) gapPlan.push(['grass:1', c.x + gu(-0.5, 0.5), c.z + gu(-0.5, 0.5), gu(0.5, 0.7)]);
      } else {   // the sunny middle: a 1 m grid of meadow plants
        for (let k = 0; k < 4; k++) { const x = c.x - C / 4 + (k % 2) * (C / 2) + gu(-0.3, 0.3), z = c.z - C / 4 + (k >> 1) * (C / 2) + gu(-0.3, 0.3); gapPlan.push(['meadow', x, z, gr()]); }
      }
    }
  }
  ORO.gapCount = gaps.length;
  // #437 Tree bases: one to three moss cushions tucked in at each trunk's foot (more on its north, shaded side), and now
  // and then a seedling or two of its own species, kept off the trail tread, the road and the rocks.
  {
    const br = mulberry32(437), bu = (a, b) => a + br() * (b - a);
    let moss = 0, seedlings = 0, cleared = 0;
    const trunkR = (t) => (t.sp === 'oak' ? 0.38 : t.sp === 'maple' ? 0.32 : t.sp === 'beech' ? 0.3 : t.sp === 'whitePine' ? 0.36 : t.sp === 'hemlock' ? 0.33 : t.sp === 'cedar' ? 0.24 : 0.17) * (t.s ?? 1);
    // the foot itself stays open (the flare, the litter, the moss): no fern, shrub or grass tuft standing in the roots.
    // Taken out after the fact, so every other plant keeps its place.
    {
      const G = new Map(), cellOf = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
      for (const t of standing) if (liveTree(t)) { const k = cellOf(t.x, t.z); (G.get(k) ?? G.set(k, []).get(k)).push(t); }
      const inRoots = (x, z) => {
        const cx = Math.floor(x / 4), cz = Math.floor(z / 4);
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of G.get(`${cx + i},${cz + j}`) ?? []) if (Math.hypot(t.x - x, t.z - z) < trunkR(t) * 3 + 0.25) return true;
        return false;
      };
      for (const [key, list] of kit.instances) {
        if (!/^(fern|fernClump|bush|grass):/.test(key)) continue;
        const keep = list.filter((e) => !inRoots(e.m.elements[12], e.m.elements[14]));
        cleared += list.length - keep.length; kit.instances.set(key, keep);
      }
    }
    for (const t of standing) {
      if (!liveTree(t)) continue;
      const R = trunkR(t);
      const off = (x, z) => oroTreadEdge(x, z).e < 0.4 || onRoad(x, z) || mask.at(x, z) || lakeSD(x, z) < 0.5;
      for (let k = 0, n = 1 + Math.floor(br() * 3); k < n; k++) {
        const a = br() < 0.6 ? bu(-2.4, -0.7) : bu(0, 6.28), d = R * bu(1.1, 2.2), x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;   // -z is north
        if (off(x, z)) continue;
        kit.add(`mossCushion:${Math.floor(br() * 3)}`, x, heightAt(x, z) - 0.02, z, br() * 6.28, bu(0.8, 1.5)); moss++;
      }
      if (br() < 0.22) for (let k = 0, n = br() < 0.3 ? 2 : 1; k < n; k++) {
        const a = bu(0, 6.28), d = bu(0.7, 1.9), x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d, key = `sapling:${t.sp}`;
        if (off(x, z) || !TREE_H[key]) continue;
        kit.add(key, x, heightAt(x, z), z, br() * 6.28, bu(0.25, 0.5) / TREE_H[key]); seedlings++;
      }
    }
    ORO.treeBases = { moss, seedlings, cleared };
  }
  kit.build(scene);
  const flora = layFlora();
  const wildlife = layWildlife();

  // --- #364 Meadow fields and ground cover ---------------------------------------------------------------------------
  //   the meadow   tall grass to the edge of the woods, wildflowers in drifts (goldenrod, aster, black-eyed Susan,
  //                milkweed, Queen Anne's lace); staghorn sumac and dogwood where the field meets the trees
  //   the woods    bracken fern beds; dogwood and sumac along the trail edges (never on the tread)
  //   wet margins  sedge tussocks along the stream banks, the lake rim and the marsh (the reeds are already there)
  // The Gouger's game paths through the meadow keep only low cover (black-eyed Susan and short grass), so the beast
  // and its signs stay findable; every sign it drops also tramples the cover round it (main.js -> flora.trample).
  // --- #404 Small harmless wildlife, by habitat (their own random stream): along the trailhead woods, a squirrel or two
  // by a trunk, a chipmunk on a fallen log and chickadees hopping by the trail; robins and butterflies at the meadow and
  // the clearings; at the lake, a heron wading the shallows between the shore and the creek mouth, a squirrel and a
  // chipmunk in the shore woods. A few at a time, scenery only (oroWildlife.js).
  function climbTrunk(t) {
    const surf = trunkSurface(kit, t.key, t.e.m, TREE_H[t.key]), base = surf.base;
    return { x: base.x, z: base.z, y: base.y, r: surf.radius(1), h: t.h, sp: t.sp, surf };
  }
  ORO.climbTrunk = (sp, x, z, max = 200) => {   // #435 (gym) the nearest standing tree of a species, as a climber's trunk
    let b = null, bd = max;
    for (const t of standing) { if (t.sp !== sp || !liveTree(t)) continue; const d = Math.hypot(t.x - x, t.z - z); if (d < bd) { bd = d; b = t; } }
    return b && climbTrunk(b);
  };
  ORO.liveTrees = () => standing.filter(liveTree);   // #437 (gym) the trees standing now: the tree-base look spot
  function layWildlife() {
    const wr = mulberry32(404), homes = [];
    const liveLogs = logs.filter((l) => !(clearingAt(l.x, l.z, 4) > 0));
    const nearest = (list, x, z, max = Infinity) => { let b = null, bd = max; for (const t of list) { const d = Math.hypot(t.x - x, t.z - z); if (d < bd) { bd = d; b = t; } } return b; };
    // #435 the climbers' tree: its real bark (trunkSurface: this species' taper, flare and lean, as planted)
    const liveTrees = standing.filter(liveTree);
    const trunk = (x, z) => { const t = nearest(liveTrees, x, z, 14); return t && climbTrunk(t); };
    const off = (s, side, d) => { const q = pointAtArc(TRAILS[0], s); return { x: q.x - q.dz * d * side, z: q.z + q.dx * d * side }; };
    const squirrel = (x, z) => { const t = trunk(x, z); if (!t) return; const a = Math.atan2(x - t.x, z - t.z); homes.push({ kind: 'squirrel', x: t.x + Math.sin(a) * (t.r + 1.2), z: t.z + Math.cos(a) * (t.r + 1.2), trunk: t }); };
    const chipmunk = (x, z) => { const l = nearest(liveLogs, x, z, 30); if (!l) return; const a = Math.atan2(l.x - x, l.z - z); homes.push({ kind: 'chipmunk', x: l.x, z: l.z, y: l.y, burrow: { x: l.x + Math.sin(a) * 3.5, z: l.z + Math.cos(a) * 3.5 } }); };
    const birds = (kind, x, z, n) => {
      const t = trunk(x, z); if (!t) return;
      const perch = { x: t.x + 0.9, y: heightAt(t.x, t.z) + Math.min(7, t.h * 0.45), z: t.z };
      for (let i = 0; i < n; i++) homes.push({ kind, x: x + (wr() - 0.5) * 2.5, z: z + (wr() - 0.5) * 2.5, perch: { ...perch, x: perch.x + (wr() - 0.5) * 1.5, z: perch.z + (wr() - 0.5) * 1.5 } });
    };
    const flies = (x, z, r, n) => { for (let i = 0; i < n; i++) { const a = wr() * 6.283, d = Math.sqrt(wr()) * r * 0.6; homes.push({ kind: 'butterfly', x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, r: Math.max(3, r * 0.35) }); } };
    // the trailhead woods: the first 130 m of the trail from the car
    squirrel(...Object.values(off(30, 1, 7))); squirrel(...Object.values(off(92, -1, 8)));
    chipmunk(...Object.values(off(58, 1, 6)));
    birds('chickadee', ...Object.values(off(44, -1, 5)), 3); birds('chickadee', ...Object.values(off(118, 1, 5)), 2);
    // the meadow and the clearings
    flies(L.meadow.x, L.meadow.z, 20, 6);
    birds('robin', L.meadow.x + 16, L.meadow.z + 10, 2);
    for (const c of ORO_CLEARINGS) flies(c.x, c.z, c.r, c.id === 'sedge' ? 2 : 3);
    // the lake: shallows (10-40 cm) along the shore from 20 m past the shore spot toward the creek mouth, for the heron
    const m = creekMouth(), aS = Math.atan2(L.shore.z - ORO.lake.z, L.shore.x - ORO.lake.x), aM = Math.atan2(m.z - ORO.lake.z, m.x - ORO.lake.x), spots = [];
    for (let k = 0; k <= 40; k++) {
      const a = aS + Math.atan2(Math.sin(aM - aS), Math.cos(aM - aS)) * (k / 40);
      for (let d = 0.5; d < 6; d += 0.5) {
        const x = ORO.lake.x + Math.cos(a) * (shoreR(a) - d), z = ORO.lake.z + Math.sin(a) * (shoreR(a) - d), dp = WX.lakeLevel - heightAt(x, z);
        if (dp > 0.1 && dp < 0.4 && Math.hypot(x - L.shore.x, z - L.shore.z) > 22) { spots.push({ x, z }); break; }
      }
    }
    if (spots.length) { const h0 = spots[Math.floor(spots.length * 0.3)]; homes.push({ kind: 'heron', x: h0.x, z: h0.z, spots }); }
    squirrel(L.shore.x - 14, L.shore.z + 6); chipmunk(L.shore.x - 10, L.shore.z - 4);
    birds('robin', L.shore.x - 12, L.shore.z + 14, 2);
    // #412 a few more along the rest of both trails and at the campsites: one small sighting every ~150 m, never a crowd
    const offOn = (pts, s, side, d) => { const q = pointAtArc(pts, s); return [q.x - q.dz * d * side, q.z + q.dx * d * side]; };
    TRAILS.forEach((pts, ti) => {
      const len = polylineLength(pts);
      for (let s0 = ti ? 60 : 190, k = ti; s0 < len - 30; s0 += 150, k++) {
        const side = k % 2 ? 1 : -1, pick = k % 3;
        if (pick === 0) squirrel(...offOn(pts, s0, side, 7));
        else if (pick === 1) chipmunk(...offOn(pts, s0, side, 6));
        else birds(k % 2 ? 'chickadee' : 'robin', ...offOn(pts, s0, side, 5), 2);
      }
    });
    for (const c of [L.lowerCamp, L.upperCamp]) { squirrel(c.x + 9, c.z - 5); chipmunk(c.x - 8, c.z + 6); birds('chickadee', c.x + 4, c.z + 9, 2); }
    return buildWildlife(scene, homes, { heightAt, waterY: WX.lakeLevel }, wr);
  }

  function layFlora() {
    const fl = new OroFlora(364), fr = mulberry32(364), u = (a, b) => a + fr() * (b - a);
    const M = L.meadow, tread = (x, z) => onTrail(x, z, 2.2) || nearCliff(x, z, 1.5) || rockAt(x, z) || ORO_GAME.near(x, z, 0.8) || inCamp(x, z) || onRoad(x, z);   // #413 not in a camp; #436 the road has its own (below)
    // #424 Open ground: the trail is a beaten line through the grass. Bare tread, then a strip of short trampled grass out
    // to 1.3 m past it, then the field standing tall. (The woods keep their wider clearance: shrubs off the trail.)
    const offTread = (x, z) => nearCliff(x, z, 1.5) || rockAt(x, z) || ORO_GAME.near(x, z, 0.8) || inCamp(x, z) || onRoad(x, z);
    const beaten = (x, z, rr, put) => {   // true: this spot is the trail's (left bare, or short grass laid here)
      const e = oroTreadEdge(x, z).e;
      if (e < 0.1) return true;
      if (e < 1.3) { if (rr() < 0.3 + e * 0.35) put(rr() < 0.7 ? 'grass:0' : 'grass:1', x, z, 0.32 + e * 0.18); return true; }
      return false;
    };
    const at = (key, x, z, s = u(0.8, 1.2)) => fl.add(key, x, heightAt(x, z), z, fr() * 6.283, s);
    const drifts = [];
    for (const [key, n, r] of [['goldenrod:0', 4, 6], ['aster:0', 3, 4.5], ['susan:0', 4, 4], ['milkweed:0', 2, 3.5], ['lace:0', 3, 5]]) {
      for (let i = 0; i < n; i++) { const a = fr() * 6.283, d = Math.sqrt(fr()) * 19; drifts.push({ key, x: M.x + Math.cos(a) * d, z: M.z + Math.sin(a) * d, r, w: u(0.8, 1) }); }
    }
    // The field: a jittered 0.75 m grid out to 25 m, thinning to the tree line past 21 m.
    for (let gx = -26; gx <= 26; gx += 0.75) for (let gz = -26; gz <= 26; gz += 0.75) {
      const x = M.x + gx + u(-0.35, 0.35), z = M.z + gz + u(-0.35, 0.35), d = Math.hypot(x - M.x, z - M.z);
      if (d > 25 || (d > 21 && fr() < (d - 21) / 4) || offTread(x, z) || beaten(x, z, fr, at)) continue;
      if (ORO_GAME.near(x, z, 2.5)) { if (fr() < 0.5) at(fr() < 0.3 ? 'susan:0' : `grass:${fr() < 0.5 ? 0 : 1}`, x, z, u(0.5, 0.65)); continue; }   // the game path: low cover
      const [k, sc] = meadowPlant(x, z, drifts, fr()); at(k, x, z, sc);
    }
    // The field's edge: sumac and dogwood clumps where the meadow meets the woods.
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.283 + u(-0.1, 0.1), d = u(22, 27), x = M.x + Math.cos(a) * d, z = M.z + Math.sin(a) * d;
      if (tread(x, z) || ORO_GAME.near(x, z, 3)) continue;
      at(fr() < 0.55 ? 'sumac:0' : 'dogwood:0', x, z, u(0.8, 1.2));
    }
    // The woods: bracken beds, and shrubs along the trail edges (2.8-7 m off the tread).
    for (let i = 0, n = 0; i < 9000 && n < 1600; i++) {
      const x = u(-H + 6, H - 6), z = u(-H + 6, H - 6);
      if (tread(x, z) || onTrail(x, z, 3) || lakeSD(x, z) < 2 || Math.hypot(x - M.x, z - M.z) < 24) continue;
      at(`bracken:${n % 2}`, x, z, u(0.8, 1.3)); n++;
    }
    for (const t of TRAILS) {
      for (let s = 0, k = 0; s < t.length - 1; s++) {
        const a = t[s], b = t[s + 1], len = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
        for (let q = 0; q < len; q += u(9, 16), k++) {
          const side = fr() < 0.5 ? -1 : 1, off = u(2.8, 7), x = a.x + (b.x - a.x) * (q / len) + nx * off * side, z = a.z + (b.z - a.z) * (q / len) + nz * off * side;
          if (tread(x, z) || onTrail(x, z, 2.8) || lakeSD(x, z) < 1) continue;
          at(fr() < 0.6 ? 'dogwood:0' : 'sumac:0', x, z, u(0.7, 1.15));
        }
      }
    }
    // Wet margins: sedge along the stream banks, the lake rim and round the marsh; dogwood by the water too.
    for (let i = 0, n = 0; i < 6000 && n < 900; i++) {
      const pick = fr();
      let x, z;
      if (pick < 0.5) { const s = STREAM[Math.floor(fr() * (STREAM.length - 1))], s2 = STREAM[STREAM.indexOf(s) + 1], t = fr(); x = s.x + (s2.x - s.x) * t + u(-6, 6); z = s.z + (s2.z - s.z) * t + u(-6, 6); if (distToPolyline(x, z, STREAM) < 2) continue; }
      else if (pick < 0.85) { const a = fr() * 6.283, d = shoreR(a) + u(0.5, 7); x = ORO.lake.x + Math.cos(a) * d; z = ORO.lake.z + Math.sin(a) * d; }
      else { const m = MARSH[Math.floor(fr() * MARSH.length)], a = fr() * 6.283, d = m.r + u(0, 3); x = m.x + Math.cos(a) * d; z = m.z + Math.sin(a) * d; }
      if (tread(x, z) || lakeSD(x, z) < 0.3) continue;
      at(fr() < 0.93 ? 'sedge:0' : 'dogwood:0', x, z, u(0.8, 1.3)); n++;
    }
    // #393 The new clearings: the woods' bracken and shrubs out of them, then each one's field on its own random stream
    // (the meadow's grass with its own wildflower drifts; sedge and aster in the wet one), dogwood, sumac and saplings
    // round the rim where it meets the woods. Game paths through them keep low cover, as in the meadow.
    {
      for (const key of ['bracken:0', 'bracken:1', 'dogwood:0', 'sumac:0']) fl.instances.set(key, fl.instances.get(key).filter((e) => !(clearingAt(e.x, e.z) > 0)));
      const r3 = mulberry32(393), v = (a, b) => a + r3() * (b - a);
      const put = (key, x, z, s) => fl.add(key, x, heightAt(x, z), z, r3() * 6.283, s);
      ORO.clearingFlora = {};
      for (const c of ORO_CLEARINGS) {
        let n = 0;
        const cd = [];
        for (const [key, k, r] of c.drifts) for (let i = 0; i < k; i++) { const a = r3() * 6.283, d = Math.sqrt(r3()) * c.r * 0.75; cd.push({ key, x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d, r, w: v(0.8, 1) }); }
        const R = c.r + 2, step = c.wet ? 0.8 : 0.75;
        for (let gx = -R; gx <= R; gx += step) for (let gz = -R; gz <= R; gz += step) {
          const x = c.x + gx + v(-0.35, 0.35), z = c.z + gz + v(-0.35, 0.35), d = Math.hypot(x - c.x, z - c.z), q = r3();
          if (d > R || (d > c.r - 1 && q < (d - c.r + 1) / 3) || offTread(x, z) || lakeSD(x, z) < 0.4 || beaten(x, z, r3, put)) continue;
          if (ORO_GAME.near(x, z, 2.5)) { if (q < 0.5) put(q < 0.15 ? 'susan:0' : `grass:${q < 0.33 ? 0 : 1}`, x, z, v(0.5, 0.65)), n++; continue; }
          if (c.wet && r3() < 0.75 - lakeSD(x, z) * 0.04) { put('sedge:0', x, z, v(0.8, 1.3)); n++; continue; }   // the wet edge: sedge thickest by the water
          const [k, sc] = meadowPlant(x, z, cd, r3()); put(k, x, z, sc); n++;
        }
        // where the view cut runs downhill off the ridge: low grass and goldenrod among the saplings, thinning out
        if (c.view) for (let i = 0; i < 900; i++) {
          const x = v(c.x - 60, c.x + 60), z = v(c.z - 60, c.z + 60), ci = clearingAt(x, z);
          if (!(ci > 0) || Math.hypot(x - c.x, z - c.z) < c.r || tread(x, z) || r3() < 0.4) continue;
          put(r3() < 0.2 ? 'goldenrod:0' : `grass:${r3() < 0.6 ? 0 : 2}`, x, z, v(0.6, 0.95)); n++;
        }
        // the soft edge: shrubs and saplings in a ring from the rim out into the trees, kept off the trail and game paths
        for (let i = 0, m = Math.round(c.r * 2.4); i < m; i++) {
          const a = (i / m) * 6.283 + v(-0.12, 0.12), d = c.r + v(-1, 3.5), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
          if (tread(x, z) || onTrail(x, z, 2.8) || ORO_GAME.near(x, z, 3) || lakeSD(x, z) < 1) continue;
          put(r3() < (c.wet ? 0.6 : 0.4) ? 'dogwood:0' : 'sumac:0', x, z, v(0.75, 1.2)); n++;
        }
        ORO.clearingFlora[c.id] = n;
      }
    }
    // #386 Under the lake: eelgrass beds and pondweed clumps from 0.5 to 2.6 m down (their own random stream).
    {
      const lr = mulberry32(3864);
      // #389 Five times the beds, bigger and denser (they were too thin to find under the water), plus a few beds
      // always right off the Lake shore spot, where you wade in.
      const bed = (x, z) => {
        const g = heightAt(x, z), depth = WX.lakeLevel - g;
        if (depth < 0.45 || depth > 2.6) return false;
        const weed = depth > 1.2 ? 'eelgrass:0' : 'pondweed:0';
        for (let k = 0, m = 4 + Math.floor(lr() * 5); k < m; k++) {   // a bed: clumps close together
          const cx = x + (lr() - 0.5) * 3, cz = z + (lr() - 0.5) * 3, cd = WX.lakeLevel - heightAt(cx, cz);
          if (cd < 0.4) continue;
          const w2 = cd > 1.2 ? 'eelgrass:0' : weed;
          fl.add(w2, cx, heightAt(cx, cz) - 0.05, cz, lr() * 6.283, Math.min(cd * 0.85, w2 === 'eelgrass:0' ? 1.6 : 1.1) / (w2 === 'eelgrass:0' ? 1.3 : 0.9));
        }
        return true;
      };
      for (let i = 0, n = 0; i < 8000 && n < 450; i++) {
        const a = lr() * 6.283, d = shoreR(a) - 1.5 - lr() * 16;
        if (bed(ORO.lake.x + Math.cos(a) * d, ORO.lake.z + Math.sin(a) * d)) n++;
      }
      const S = L.shore, toL = Math.atan2(ORO.lake.z - S.z, ORO.lake.x - S.x);
      for (let i = 0, n = 0; i < 400 && n < 14; i++) {
        const a = toL + (lr() - 0.5) * 1.4, d = 3 + lr() * 14;
        if (bed(S.x + Math.cos(a) * d, S.z + Math.sin(a) * d)) n++;
      }
      // #389 Lily pads on the surface over 0.5-1.8 m of water, their stems running down to the bed; and reeds standing
      // in the shallow edge (0.05-0.7 m), green stalks under the water and straw tips above it.
      for (let i = 0, n = 0; i < 6000 && n < 160; i++) {
        const near = n < 12, a = near ? toL + (lr() - 0.5) * 1.6 : lr() * 6.283;
        const d = near ? 4 + lr() * 14 : shoreR(a) - 2 - lr() * 12;
        const x = near ? S.x + Math.cos(a) * d : ORO.lake.x + Math.cos(a) * d, z = near ? S.z + Math.sin(a) * d : ORO.lake.z + Math.sin(a) * d;
        const depth = WX.lakeLevel - heightAt(x, z);
        if (depth < 0.5 || depth > 1.8) continue;
        for (let k = 0, m = 1 + Math.floor(lr() * 3); k < m; k++) fl.add('lily:0', x + (lr() - 0.5) * 2.5, WX.lakeLevel, z + (lr() - 0.5) * 2.5, lr() * 6.283, 0.85 + lr() * 0.35);
        n++;
      }
      for (let i = 0, n = 0; i < 9000 && n < 320; i++) {
        const near = n < 16, a = near ? toL + (lr() - 0.5) * 2.2 : lr() * 6.283;
        const d = near ? 1 + lr() * 6 : shoreR(a) - lr() * 4;
        const x = near ? S.x + Math.cos(a) * d : ORO.lake.x + Math.cos(a) * d, z = near ? S.z + Math.sin(a) * d : ORO.lake.z + Math.sin(a) * d;
        const depth = WX.lakeLevel - heightAt(x, z);
        if (depth < 0.05 || depth > 0.7 || ORO_GAME.near(x, z, 1.5)) continue;
        fl.add('lakeReed:0', x, heightAt(x, z), z, lr() * 6.283, 0.8 + lr() * 0.4);
        n++;
      }
      // #427 Past the weed line: tall pondweed and milfoil stands down the drop-off, thinning with depth (none past 5.5 m),
      // a few always off the Lake shore spot; then the deep bed's dressing (logs, the fallen tree, boulders, patches, shafts).
      const lr2 = mulberry32(4270);
      for (let i = 0, n = 0; i < 9000 && n < 220; i++) {
        const near = n < 30, a = near ? toL + (lr2() - 0.5) * 0.9 : lr2() * 6.283;
        const o = near ? 14 + lr2() * 10 : 14 + lr2() * 14, d = shoreR(a) - o;
        const x = ORO.lake.x + Math.cos(a) * d, z = ORO.lake.z + Math.sin(a) * d, depth = WX.lakeLevel - heightAt(x, z);
        if (depth < 2.4 || depth > 5.5 || lr2() > 1 - (depth - 2.4) / 3.6) continue;   // thins out with depth
        for (let k = 0, m = 3 + Math.floor(lr2() * 5); k < m; k++) {   // a stand: stems close together
          const cx = x + (lr2() - 0.5) * 2.4, cz = z + (lr2() - 0.5) * 2.4, cd = WX.lakeLevel - heightAt(cx, cz);
          if (cd < 2.2) continue;
          fl.add(lr2() < 0.55 ? 'milfoil:0' : 'tallweed:0', cx, heightAt(cx, cz) - 0.05, cz, lr2() * 6.283, Math.min(cd - 0.6, 1.35) * (0.75 + lr2() * 0.35));
        }
        n++;
      }
      ORO.lakeBed = buildLakeBed({ heightAt, lake: ORO.lake, waterY: WX.lakeLevel, shoreR, lakeSD, from: S, rand: mulberry32(4271) });
      scene.add(ORO.lakeBed.group);
    }
    // #436 The sideroad's verges: tufts along the grassy crown between the ruts, rank grass, sedge and weeds down the
    // ditches and up their back slopes, a few goldenrod and asters where the sun reaches. The gravel itself stays bare.
    {
      const rr = mulberry32(4361);
      for (let s = 0; s < ROAD_LEN - 2; s += 0.45) {
        const p = roadPoint(s), nx = -p.dz, nz = p.dx, dig = Math.min(1, s / ORO_ROAD.noDitch[1]);
        if (s > 6 && rr() < 0.55) {   // the crown: low, broken tufts
          const o = (rr() - 0.5) * 0.4, x = p.x + nx * o, z = p.z + nz * o;
          at(rr() < 0.7 ? 'grass:0' : 'grass:1', x, z, 0.28 + rr() * 0.18);
        }
        if (dig < 0.4) continue;
        for (const side of [-1, 1]) for (let k = 0; k < 2; k++) {
          const d = ORO_ROAD.half + 0.5 + rr() * (ORO_ROAD.back - ORO_ROAD.half + 0.3), x = p.x + nx * d * side, z = p.z + nz * d * side;
          if (rockAt(x, z) || rr() > 0.75) continue;
          const wet = Math.abs(d - ORO_ROAD.ditch) < 0.9, q = rr();
          const key = wet ? (q < 0.5 ? 'sedge:0' : q < 0.8 ? 'grass:2' : 'tallweed:0')
            : d < ORO_ROAD.half + 1 ? (q < 0.8 ? 'grass:0' : 'grass:1')
              : q < 0.55 ? 'grass:1' : q < 0.75 ? 'grass:2' : q < 0.87 ? 'goldenrod:0' : q < 0.95 ? 'aster:0' : 'raspberry:0';
          at(key, x, z, (d < ORO_ROAD.half + 1 ? 0.45 : 0.75) + rr() * 0.4);
        }
      }
    }
    // #425 the gap fill planned above (meadow plants take the wildflower drifts sown over the sunny middles)
    {
      const gd = [], dr = mulberry32(4251), KEYS = ['goldenrod:0', 'aster:0', 'susan:0', 'milkweed:0', 'lace:0'];
      for (const [key, x, z] of gapPlan) if (key === 'meadow' && dr() < 0.05) gd.push({ key: KEYS[Math.floor(dr() * 5)], x, z, r: 2.5 + dr() * 2.5, w: 0.8 + dr() * 0.2 });
      for (const [key, x, z, v] of gapPlan) {
        if (key === 'meadow') { const [k, sc] = meadowPlant(x, z, gd, v); at(k, x, z, sc); } else at(key, x, z, v);
      }
    }
    // #425 what is still bare: gap cells with no plant (flora, sapling, shrub, tree) within GAP.bareR of the centre
    {
      const pts = [];
      for (const [key, list] of fl.instances) if (!/^(lily|eelgrass|pondweed|lakeReed)/.test(key)) for (const e of list) pts.push(e);
      for (const [, list] of kit.instances) for (const e of list) if (e.m) pts.push({ x: e.m.elements[12], z: e.m.elements[14] });
      const cov = coverGrid(pts, H);
      ORO.gaps = { cells: gaps, bare: gaps.filter((c) => !cov.covered(c.x, c.z)), filled: !NOFILL };
    }
    fl.build(scene);
    { let v = 0; for (const [key, list] of fl.instances) for (const p of fl.protos.get(key).parts) v += list.length * p.geo.attributes.position.count; ORO.floraVerts = v; }   // #425 the cover's vertex load
    return fl;
  }

  // --- #346 Cliff bands. #359 The ledges are the ground itself (ledgeHeight: a 5-9 m step, ramps at the gaps and band
  // ends); #366 the granite face kit draws stepped, cracked granite tiers on each face, standing where its collider
  // stops you (a wall 2.4 m either side of the band line: the low side is the face you walk up to, the high side is
  // under the ledge's top). The climbable steps keep the lighter rock and their hand-hold marks, on the low side.
  {
    const { group } = buildGraniteFaces(CLIFF_BLOCKS, { heightAt });
    for (const c of CLIFF_BLOCKS) {
      if (c.step) {   // #351 marked: hand-hold notches and a root on the face you climb
        const { nx, nz, o, lo } = c.sides;
        markClimbFace(group, { cx: c.x - nx * o, cz: c.z - nz * o, nx: -nx, nz: -nz, width: c.len - 0.6, y0: lo, y1: c.foot + c.h, seed: Math.round(Math.abs(c.x * 13 + c.z * 7)) + 2 });
        climbables.push(...c.boxes);
      } else unclimbable.push(...c.boxes);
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
  // #374 The afternoon key + grade lift albedo about 1.5x in frame (#98552b litter read #e5763c), so the camp props carry
  // a #aaaaaa tint: the painted ramps then land in frame at their own values (tent base near #7a2018, bench #5a3a2a).
  const campTint = 0xaaaaaa;
  const campMats = {
    bench: pixelMaterial(benchTexture(), { color: campTint, roughness: 0.92, metalness: 0, flatShading: true }),
    woodEnd: pixelMaterial(oroWoodEndTexture(), { color: campTint, roughness: 0.9, metalness: 0, flatShading: true }),
    tent: pixelMaterial(tentTexture(), { color: campTint, roughness: 0.85, metalness: 0, flatShading: true }),
    tentFlap: pixelMaterial(tentTexture(), { color: campTint, roughness: 0.85, metalness: 0, flatShading: true, side: THREE.DoubleSide }),   // #413
  };
  // #413 each camp laid out like a lived-in site (ORO_CAMPS): a cleared fire spot with its ring and log seats, the tent
  // pitched at the tree line with its door open to the fire (a sleeping bag and a pack inside), and a line strung beside
  // it with a jacket and a tarp. Dressing only: nothing new to use.
  const flatMat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0, flatShading: true });
  const campFlat = { ash: flatMat('#2a2228'), char: flatMat('#1c1418'), ember: flatMat('#5a2414'), stone: flatMat(SHIELD[3]), floor: flatMat('#2a1c22'),
    inner: new THREE.MeshStandardMaterial({ color: '#3a1418', roughness: 1, side: THREE.BackSide, flatShading: true }),
    bag: flatMat('#2a3456'), bagLit: flatMat('#3a466a'), pack: flatMat('#4a3420'), strap: flatMat('#2a1e14'), pole: flatMat('#3a2a1c'),
    rope: flatMat('#8a8270'), jacket: flatMat('#4a4a26'), tarp: new THREE.MeshStandardMaterial({ color: '#3a4656', roughness: 0.9, side: THREE.DoubleSide, flatShading: true }) };
  campFlat.cleared = typeof document !== 'undefined' ? pixelMaterial(pathDirtTexture(), { repeat: [2.6, 2.6], color: campTint, roughness: 1, metalness: 0 }) : flatMat(ramp('dirt', 3));
  const place = (m, x, z, dy = 0, name) => { const o = at(m, x, z, dy); if (name) o.name = name; return o; };
  const tentGroup = () => {
    const R = 1.6, Ht = 1.7, c = (k) => new THREE.Vector3(R * Math.sin(k * Math.PI / 2), -Ht / 2, R * Math.cos(k * Math.PI / 2)), apex = new THREE.Vector3(0, Ht / 2, 0);
    const pos = [], uv = [], tri = (a, b, cc, ua, ub) => { pos.push(...a.toArray(), ...b.toArray(), ...cc.toArray()); uv.push(ua, 0, ub, 0, 0.5, 1); };
    for (let k = 1; k < 4; k++) tri(c(k), c(k + 1), apex, 0, 1);
    const d0 = c(0).lerp(c(1), 0.3), d1 = c(0).lerp(c(1), 0.7);   // the door: face 0 (toward +x+z) opened between d0 and d1
    tri(c(0), d0, apex, 0, 0.3); tri(d1, c(1), apex, 0.7, 1);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
    const g = new THREE.Group();
    const shell = new THREE.Mesh(geo, campMats.tent); shell.castShadow = shell.receiveShadow = true; g.add(shell);
    g.add(new THREE.Mesh(geo, campFlat.inner));   // the inside of the fabric, dim
    // the flap, rolled back and tied: a triangle folded out from the doorway's left edge
    const out = new THREE.Vector3(1, 0, 1).normalize(), fp = c(0).lerp(apex, 0.45).addScaledVector(out, 0.12);
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute([...d0.toArray(), ...fp.toArray(), ...d0.clone().lerp(apex, 0.8).addScaledVector(out, 0.03).toArray()], 3));
    fg.setAttribute('uv', new THREE.Float32BufferAttribute([0.3, 0, 0, 0.5, 0.45, 0.8], 2)); fg.computeVertexNormals();
    const flap = new THREE.Mesh(fg, campMats.tentFlap); flap.castShadow = true; g.add(flap);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(R * 1.36, R * 1.36).rotateX(-Math.PI / 2).rotateY(Math.PI / 4), campFlat.floor); floor.position.y = -Ht / 2 + 0.02; g.add(floor);
    // a sleeping bag laid along the tent, its foot toward the door, and a pack sat just inside the door
    const along = Math.PI / 4;   // the door's direction (+x+z)
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 1.55), campFlat.bag); bag.rotation.y = along; bag.position.set(-0.12, -Ht / 2 + 0.1, -0.12); g.add(bag);
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.6, 7).rotateZ(Math.PI / 2), campFlat.bagLit); roll.rotation.y = along; roll.position.set(-0.62, -Ht / 2 + 0.13, -0.62); g.add(roll);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.52, 0.24), campFlat.pack); pack.rotation.y = along + 0.3; pack.position.set(0.62, -Ht / 2 + 0.27, 0.22); g.add(pack);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.26), campFlat.strap); lid.position.y = 0.26; pack.add(lid);
    return g;
  };
  const campFires = [];
  const campsite = (C, name) => {
    const F = C.fire, T = C.tent, yF = heightAt(F.x, F.z);
    const ring = { x: F.x, z: F.z, name, seats: [] }; campFires.push(ring);   // #446 seats: the logs you can sit on
    // the cleared spot: bare trodden dirt round the fire
    const pad = new THREE.Mesh(new THREE.CircleGeometry(2.7, 12).rotateX(-Math.PI / 2), campFlat.cleared); pad.receiveShadow = true;
    pad.position.set(F.x, yF + 0.03, F.z); pad.name = `${name}-cleared`; scene.add(pad);
    // the fire ring: a ring of stones round ash and charred ends
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2, st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), campFlat.stone);
      st.scale.set(1.2, 0.8, 1); st.rotation.y = a * 3;
      place(st, F.x + Math.sin(a) * 0.78, F.z + Math.cos(a) * 0.78, 0.1, i ? null : `${name}-firering`);
    }
    place(new THREE.Mesh(new THREE.CircleGeometry(0.62, 9).rotateX(-Math.PI / 2), campFlat.ash), F.x, F.z, 0.05);
    for (let i = 0; i < 3; i++) {
      const brand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.7, 6).rotateZ(Math.PI / 2), i === 1 ? campFlat.ember : campFlat.char);
      brand.rotation.y = i * 2.1 + 0.4; place(brand, F.x, F.z, 0.1 + i * 0.03);
    }
    // log seats round the fire at 1.75 m, one on the trail side and one to the side, both turned to the fire
    [[-1, 0], [0.35, 0.94]].forEach(([a, b], i) => {
      const rx = C.m.x * a + C.t.x * b, rz = C.m.z * a + C.t.z * b;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 1.9, 7).rotateZ(Math.PI / 2), [campMats.bench, campMats.woodEnd, campMats.woodEnd]);
      log.rotation.y = Math.atan2(-rx, -rz);   // lying across the line to the fire
      place(log, F.x + rx * 1.75, F.z + rz * 1.75, 0.2, i ? `${name}-bench-2` : `${name}-bench`);
      ring.seats.push({ x: F.x + rx * 1.75, z: F.z + rz * 1.75, face: Math.atan2(rx, rz) });   // #446 sat on it, facing the fire (yaw 0 looks -z)
    });
    // the tent at the tree line, its door turned to the fire
    const tent = tentGroup();
    tent.position.set(T.x, Math.min(heightAt(T.x, T.z), heightAt(T.x + 1.2, T.z), heightAt(T.x - 1.2, T.z), heightAt(T.x, T.z + 1.2), heightAt(T.x, T.z - 1.2)) + 0.84, T.z);
    tent.rotation.y = Math.atan2(F.x - T.x, F.z - T.z) - Math.PI / 4;
    tent.name = `${name}-tent`; scene.add(tent);
    solid(T.x - 1.2, T.z - 1.2, T.x + 1.2, T.z + 1.2, heightAt(T.x, T.z) + 1.6);
    // a line strung between two poles beside the tent: a jacket and a tarp hung over it to dry
    const [A, B] = C.line, yA = heightAt(A.x, A.z), yB = heightAt(B.x, B.z), top = Math.max(yA, yB) + 1.8;
    for (const [Q, yQ] of [[A, yA], [B, yB]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, top - yQ + 0.1, 6), campFlat.pole); pole.castShadow = true;
      pole.position.set(Q.x, (top + yQ) / 2, Q.z); pole.name = `${name}-line-pole`; scene.add(pole);
    }
    const len = Math.hypot(B.x - A.x, B.z - A.z), ang = Math.atan2(B.x - A.x, B.z - A.z);
    const line = new THREE.Group(); line.position.set((A.x + B.x) / 2, top, (A.z + B.z) / 2); line.rotation.y = ang; line.name = `${name}-line`; scene.add(line);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, len, 4).rotateX(Math.PI / 2), campFlat.rope); line.add(rope);
    const jacket = new THREE.Group(); jacket.position.set(0, -0.34, -len * 0.22); line.add(jacket);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.6, 0.5), campFlat.jacket); body.castShadow = true; jacket.add(body);
    for (const s2 of [-1, 1]) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.13), campFlat.jacket); sl.position.set(0, -0.02, s2 * 0.3); sl.rotation.x = s2 * 0.25; jacket.add(sl); }
    for (const s2 of [-1, 1]) {   // the tarp folded over the line, its two halves hanging either side
      const half = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), campFlat.tarp); half.castShadow = true;
      half.rotation.y = Math.PI / 2; half.rotation.z = 0; half.rotateX(s2 * 0.18);
      half.position.set(s2 * 0.07, -0.34, len * 0.2); line.add(half);
    }
  };
  campsite(ORO_CAMPS.lower, 'lower-camp'); campsite(ORO_CAMPS.upper, 'upper-camp');
  // The car: a parked hatchback at the trailhead (the hunt's extraction van sits beside it).
  // Den: a rock overhang with a flattened bed of grass.
  // #359 Two standing stones and a capstone leaning back onto a third make the overhang over its bed (no block).
  {
    const D = L.den, g0 = heightAt(D.x, D.z), denMat = kit.mats.granite0, capMat = kit.mats.granite1;
    const stone = (w, h, d, x, z, y, ry, rx, rz, m, seed) => {
      const geo = roundStone(w, h, d, seed), s0 = new THREE.Mesh(geo, m);   // #391 rounded, ice-worn (was a rough block)
      s0.position.set(x, y, z); s0.rotation.set(rx, ry, rz, 'YXZ'); s0.castShadow = s0.receiveShadow = true; s0.name = 'gouger-den'; scene.add(s0);
      const cap = new THREE.Mesh(topFaces(geo, 0.7, 1.012), kit.mats.mossCap0); s0.add(cap);
      return s0;
    };
    stone(2.4, 2.6, 2.2, D.x - 2.5, D.z - 4.2, g0 + 1.0, 0.5, 0.06, 0.1, denMat, 11);
    stone(1.9, 2.2, 2.1, D.x + 2.4, D.z - 3.9, g0 + 0.85, -0.6, -0.05, -0.12, denMat, 12);
    stone(4.2, 3.2, 2.4, D.x + 0.3, D.z - 6.2, g0 + 1.3, 0.25, 0.1, 0.04, denMat, 13);
    stone(5.6, 0.9, 3.2, D.x - 0.1, D.z - 3.6, g0 + 2.4, -0.15, -0.2, 0.09, capMat, 14);   // the capstone, tipped back onto the back stone
    solid(D.x - 3.7, D.z - 5.4, D.x - 1.3, D.z - 3.0, g0 + 2.0);
    solid(D.x + 1.4, D.z - 4.9, D.x + 3.4, D.z - 2.9, g0 + 2.0);
    solid(D.x - 1.9, D.z - 7.1, D.x + 2.5, D.z - 4.9, g0 + 2.7);
    colliders.push(new THREE.Box3(new THREE.Vector3(D.x - 3, g0 + 1.95, D.z - 5.1), new THREE.Vector3(D.x + 3, g0 + 2.75, D.z - 1.7)));
  }
  at(new THREE.Mesh(new THREE.CircleGeometry(1.8, 9).rotateX(-Math.PI / 2), mat(ramp('grass', 5))), L.den.x, L.den.z, 0.04).name = 'den-bed';
  // Camera post: a waist-high stake looking down into the meadow (best spot for a trail camera).
  const post = at(new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.3, 0.14), mat(ramp('wood', 4))), L.cameraPost.x, L.cameraPost.z, 0.65);
  post.name = 'camera-post';
  const flag = at(new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.18), new THREE.MeshStandardMaterial({ color: ramp('warm', 3), side: THREE.DoubleSide })), L.cameraPost.x + 0.2, L.cameraPost.z, 1.2);
  flag.name = 'camera-post-flag';
  // Shore point: a flat granite slab at the water's edge.
  at(new THREE.Mesh(new THREE.CylinderGeometry(3, 3.4, 0.6, 8), mat(ramp('rock', 4))), L.shore.x, L.shore.z, 0.2).name = 'shore-slab';

  const places = Object.entries(ORO_PLACES).map(([id, name]) => ({ id, name, ...L[id] }));
  // #436 The road behind the car: its gravel, the pull-off, the farm gate that stops you walking out, hydro poles, and
  // the trailhead post where the hiking trail leaves the pull-off.
  const road = typeof document === 'undefined' ? null : (() => {
    const t0 = TRAILS[0][0], t1 = TRAILS[0].find((q) => Math.hypot(q.x - t0.x, q.z - t0.z) > 6) ?? TRAILS[0][1], tl = Math.hypot(t1.x - t0.x, t1.z - t0.z);
    const r = buildOroRoad(scene, { heightAt, meshHeight: planeMeshHeight(heightAt, H, seg), trailStart: { x: t0.x, z: t0.z, dx: (t1.x - t0.x) / tl, dz: (t1.z - t0.z) / tl } });
    colliders.push(...r.colliders);
    return r;
  })();
  const signs = buildTrailSigns(scene, colliders, { trails: TRAILS, places: places.filter((p) => ['car', 'lowerCamp', 'upperCamp', 'shore'].includes(p.id)), home: 'car', heightAt,
    ends: true, avoid: campFires });   // #413 a sign where the trail comes into each camp, clear of the fire
  // #424 blue blazes along the shore branch (the main trail's yellow ones are #431's, above) and a marker post at the fork
  const trailMarks = buildTrailMarks(scene, { trails: TRAILS, trees: standing, heightAt, rand: mulberry32(424), edge: (x, z) => oroTreadEdge(x, z).e, blazeTrails: [1] });
  colliders.push(...trailMarks.colliders);

  const lk = ORO.lake;
  // #358 Water by depth: wading up to WATER.swim, swimming deeper. The marsh pools stay ankle-deep shallows.
  const decks = [];   // #489 boards over the water you stand on (the cabin's dock): dry footing while your feet are on them
  const onDeck = (x, z, y) => y != null && decks.some((d) => x >= d.min.x - 0.35 && x <= d.max.x + 0.35 && z >= d.min.z - 0.35 && z <= d.max.z + 0.35 && y >= d.max.y - 0.3);   // the body's width: standing at the very edge is still on it
  const surfaceAt = (x, z, y) => {
    if (onDeck(x, z, y)) return 'dry';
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
    const y = heightAt(x, z), m = mask.at(x, z) === MASK_HELD ? 0 : mask.at(x, z);   // #383 a held footprint is bare ground
    if (feetY !== null && feetY > y + 0.12 && m) return 'rock';
    const ck = creekAt(x, z);
    if (lakeSD(x, z) < 6 || (ck && ck.d < ck.halfBed + 1.6) || MARSH.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 1.5)) return 'mud';
    if (m || (outcrops.length && onOutcrop(x, z))) return 'rock';   // #347 the outcrops across the Gouger's route too
    if (distToPolyline(x, z, STREAM) < 14 && slopeAt(x, z) < 1.3) return 'leaf';   // #400 the creek banks are sod, not rock
    if (nearCliff(x, z, 4) || (onBank(x, z) && slopeAt(x, z) > 0.3) || slopeAt(x, z) > 0.45) return 'rock';
    if (onTrail(x, z, 2.2) || FLAT.some(([p, r]) => Math.hypot(x - p.x, z - p.z) < r) || Math.hypot(x - L.meadow.x, z - L.meadow.z) < 24 || onRoad(x, z, -3)) return 'soil';   // #436 the road
    return 'leaf';
  };
  // Shallow water slows you (0.65) and costs more. Slopes are the player's job now (#338: player.slopeHeightAt, SLOPE in
  // player.js): uphill slows you and drains stamina, downhill doesn't, so the cost depends on which way you're going.
  // #358 Wading slows you more the deeper it gets (0.75 at the ankle, 0.5 at the waist); swimming is 0.4.
  const speedAt = (x, z, y) => {
    if (onDeck(x, z, y)) return 1;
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
  const canOutcrop = (x, z) => !onTrail(x, z, 3.5) && lakeSD(x, z) > 4 && !nearCliff(x, z, 2) && !FLAT.some(([p, r]) => Math.hypot(x - p.x, z - p.z) < r + 2);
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
  // #418 the hint marker's floor: terrain, rock and log tops (low colliders), and the outcrop slabs (heightAt + 0.14 at most)
  const markerFloorAt = makeFloorAt({ heightAt, colliders, extra: (x, z) => (outcrops.length && onOutcrop(x, z) ? heightAt(x, z) + 0.14 : null) });
  const groundKind = (x, z) => {
    if (outcrops.length && onOutcrop(x, z)) return 'rock';
    if (mask.at(x, z) === 1) return 'rock';   // #350 boulder banks and rock fields
    if (rockProps.some((r) => Math.abs(x - r.x) < r.r && Math.abs(z - r.z) < r.r && Math.hypot(x - r.x, z - r.z) < r.r)) return 'rock';
    if (lakeSD(x, z) < 4 || onTrail(x, z, 2.2)) return 'soil';
    const slope = Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2;
    return slope > ORO_ROCK_SLOPE || (onBank(x, z) && slope > 0.3) || nearCliff(x, z, 4) ? 'rock' : 'soil';
  };

  // #431 The fire tower on #423's levelled bench and footings, with colliders you can walk under, round and on top of
  // (the closed outside stair and its gate stay a wall), and its ladder.
  function buildTowerAt(T) {
    const y0 = heightAt(T.x, T.z) - 0.3, lx = T.x + T.base / 2 + 0.35;
    const t = buildRadioTower({ ladderFoot: heightAt(lx, T.z) - y0 });
    t.world = new THREE.Vector3(T.x, y0, T.z);
    t.group.position.copy(t.world); scene.add(t.group);
    const box = (x0, ya, z0, x1, yb, z1) => { const b = new THREE.Box3(new THREE.Vector3(T.x + x0, y0 + ya, T.z + z0), new THREE.Vector3(T.x + x1, y0 + yb, T.z + z1)); colliders.push(b); return b; };
    // #423 the footings stand proud of the bench; the outside flight and its locked gate are a wall (and say so)
    for (const f of t.footings) box(f.x - 0.6, -2, f.z - 0.6, f.x + 0.6, f.top, f.z + 0.6);
    {
      const G = t.gate;
      const gate = box(G.x - 0.15, -1, G.z - G.w / 2, G.x + 0.15, 0.3 + G.h + 0.2, G.z + G.w / 2);
      const flight = box(-2.5, -1, G.z - 0.6, G.x, TOWER_BASE.landingY + 1.2, G.z + 0.6);
      unclimbable.push(gate, flight);
    }
    for (let i = 0; i < 4; i++) {   // the lower legs (#431: you can walk in under the tower between them)
      const a = t.legAt(i, 0.5), b = t.legAt(i, 6);
      box(Math.min(a.x, b.x) - 0.25, 0, Math.min(a.z, b.z) - 0.25, Math.max(a.x, b.x) + 0.25, 6, Math.max(a.z, b.z) + 0.25);
    }
    const D = t.deckY, h = t.deckHalf, r = t.railHalf, c = t.cabHalf, ry0 = t.deckTop, ry1 = t.deckTop + 1.15, w = 0.1;
    box(-h, D, -h, h, ry0, h);                                     // the deck floor
    box(-r - w, ry0, -r - w, r + w, ry1, -r + w);                  // railing all round (the ladder's gap is chained)
    box(-r - w, ry0, r - w, r + w, ry1, r + w);
    box(-r - w, ry0, -r - w, -r + w, ry1, r + w);
    box(r - w, ry0, -r - w, r + w, ry1, r + w);
    box(-c, ry0, -c, c, t.cabTop, c);                              // the cab (locked)
    const L = t.ladder, at = (v) => new THREE.Vector3(T.x + v.x, y0 + v.y, T.z + v.z);
    t.ladderWorld = { name: T.name, bottom: at(L.bottom), top: at(L.top), out: L.out, exit: at(L.exit), deck: { x: T.x, z: T.z, y: y0 + t.deckTop, half: h } };
    return t;
  }

  // #368 the farm yard light over the meadow's south slope: the warm practical a night sighting happens in
  const yardLight = addYardLight(scene, colliders, heightAt, { x: -18, z: -188, toward: { x: -11, z: -195 } });
  const station = addSurveyStation(scene, colliders, heightAt, { x: -18, z: -188, toward: { x: -11, z: -195 }, approach: { x: -20, z: -165 }, flora });   // #476 why the lamp is there: a night moth-survey station
  { const lampNight = yardLight.setNight; yardLight.setNight = (k) => { lampNight(k); station.setNight(k); }; }
  // #409 Wayfinding: the fire tower on the north ridge (its stand-in placement and blinking light tick in main.js) and
  // the ranger cabin on the lake's far shore.
  // #431 you can climb it: a ladder up its east face to a deck you can walk round, with the view over the whole loop
  const tower = buildTowerAt(ORO_TOWER);
  // #475 the cabin is built against the real ground and lake level (its piers, steps and dock posts reach down to them)
  const cabY = heightAt(CABIN_AT.x, CABIN_AT.z) - 0.1, cf = CABIN_AT.face, cc = Math.cos(cf), cs = Math.sin(cf);
  const cabin = buildRangerCabin({ face: cf, waterY: WX.lakeLevel - cabY, groundAt: (x, z) => heightAt(CABIN_AT.x + x * cc + z * cs, CABIN_AT.z - x * cs + z * cc) - cabY });
  cabin.group.position.set(CABIN_AT.x, cabY, CABIN_AT.z); scene.add(cabin.group);
  // #489 colliders that match the model: the cabin's boxes (its own frame, turned to face the lake) as world boxes, each
  // cut into pieces no more than ~1 m across so the slight turn adds only a few cm; decks are walked on, walls stop you.
  const cabinWorldBoxes = (b) => {
    const out = [], nx = Math.max(1, Math.ceil((b.x1 - b.x0) / 1)), nz = Math.max(1, Math.ceil((b.z1 - b.z0) / 1));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const xa = b.x0 + (b.x1 - b.x0) * i / nx, xb = b.x0 + (b.x1 - b.x0) * (i + 1) / nx, za = b.z0 + (b.z1 - b.z0) * j / nz, zb = b.z0 + (b.z1 - b.z0) * (j + 1) / nz;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const [x, z] of [[xa, za], [xb, za], [xa, zb], [xb, zb]]) { const wx = CABIN_AT.x + x * cc + z * cs, wz = CABIN_AT.z - x * cs + z * cc; x0 = Math.min(x0, wx); x1 = Math.max(x1, wx); z0 = Math.min(z0, wz); z1 = Math.max(z1, wz); }
      out.push(new THREE.Box3(new THREE.Vector3(x0, cabY + b.y0, z0), new THREE.Vector3(x1, cabY + b.y1, z1)));
    }
    return out;
  };
  cabin.colliders = [];
  for (const b of cabin.solids) for (const box of cabinWorldBoxes(b)) { colliders.push(box); cabin.colliders.push(box); if (b.kind === 'deck') decks.push(box); }
  cabin.doorBoxes = cabinWorldBoxes(cabin.door.box); for (const b of cabin.doorBoxes) colliders.push(b);   // shut: the doorway is closed (cabinSupplies.js opens it)
  { // #489 nothing grows through its floor or its porch deck: the ground cover inside the footprint is cleared
    const inside = (x, z, pad = 0.3) => { const dx = x - CABIN_AT.x, dz = z - CABIN_AT.z, lx = dx * cc - dz * cs, lz = dx * cs + dz * cc; return Math.abs(lx) < CABIN.w / 2 + pad && lz > -CABIN.d / 2 - pad && lz < CABIN.d / 2 + CABIN.porch + pad; };
    flora.hideWhere?.((x, z) => inside(x, z));
    for (let lx = -CABIN.w / 2; lx <= CABIN.w / 2; lx += 1.5) for (let lz = -CABIN.d / 2; lz <= CABIN.d / 2 + CABIN.porch; lz += 1.5) {
      const x = CABIN_AT.x + lx * cc + lz * cs, z = CABIN_AT.z - lx * cs + lz * cc;
      kit.clearAround(x, z, 1.2, (k) => SIGN_CLEAR.keys.test(k) || /^(sapling|reeds):/.test(k));   // saplings have no collider either
    } }
  cabin.toWorld = (x, y, z) => new THREE.Vector3(CABIN_AT.x + x * cc + z * cs, cabY + y, CABIN_AT.z - x * cs + z * cc);

  // #474 the far hill ring past the boundary (scenery only: no colliders, not walkable; the boundary is unchanged)
  const worldEdge = buildWorldEdge({ radius: H + 50, square: true, fogColor: duskGrade().fogColor, hazeColor: duskGrade().skyHorizon, baseY: 0 }); scene.add(worldEdge);

  return {
    tower, cabin, worldEdge, mapMarks: ORO_MAP_MARKS, hydroCut: ORO_HYDRO_CUT,   // #409
    roads: [{ name: 'LINE 7 SIDEROAD', pts: ORO_ROAD.pts.map((p) => ({ x: p.x, z: Math.min(p.z, ORO.half - 2) })) }],   // #436 the paper map's stub
    stops: road?.stops ?? [], road,   // #436 walking up to the gate: 'Nothing back that way but the drive home.'
    campRings: campFires,   // #446 the fire rings and their log seats (survival/campsite.js)
    terrainGrid: { cell: 2, origin: -ORO.half }, noPrintsAt: (x, z) => onRoad(x, z, 0.3),   // #445 the drawn ground's 2 m grid (prints sit on it); no boot prints on the gravel
    ladders: [tower.ladderWorld],   // #431 the fire tower's ladder
    blazes,                         // #431 the trail's paint marks
    deerHomes: ORO_DEER,   // #410
    yardLight, windthrows, wildlife, colliders, climbables, unclimbable, bounds: H, signs, flora, clearings: ORO_CLEARINGS,   // #364 flora: the meadow and ground cover (trample, coverAt)
    places, trails: TRAILS, trailMarks,   // #424
    gaps: ORO.gaps,   // #425 { cells, bare, filled }: the gym's &gaps view
    cliffs: ORO_CLIFFS, ridges: ORO_RIDGES, creek: STREAM,   // #397 ridges: for the paper map
    creekName: 'Bass Creek', lake: { ...lk, name: 'Bass Lake' },
    surfaceAt, speedAt, floorAt, waterAt: oroWaterAt, lakeShafts: ORO.lakeBed?.shafts ?? null, waterNear: oroWaterNear, water: { swimOnly: true, stroke: 0.06, tread: 0.02 }, wadeEffort: true, slopeAt, heightAt, trees, slopeEffort: true, groundKind, addOutcrop, clearOutcrops, canOutcrop, outcrops,
    markerFloorAt,   // #418
    looseRocks: loose,   // #366
    rockFeatures,   // #391 the outcrop shelves and the stream ledge { kind, x, z, look }
    groundTypeAt, groundTypes: ['soil', 'leaf', 'rock', 'mud'],   // #350
    rocks: { mask, openings: rocks.openings, steps: rocks.steps, stats: rocks.stats }, overlook: rocks.overlook,   // #350
    keepClear: (x, z) => clear(x, z),
    conifers: standing.filter((t) => t.sp === 'whitePine' || t.sp === 'hemlock').map(({ x, z, h }) => ({ x, z, h })),   // #464 the needle carpets (the gym's evidence sampler)
    clearForSign: (x, z) => kit.clearAround(x, z, SIGN_CLEAR.r, (k) => SIGN_CLEAR.keys.test(k)),   // #464
    signSpot: (x, z) => signSpotFrom(colliders, heightAt, x, z),   // #464
    terrainInjury: true,          // sprinting on steep ground can twist an ankle (S08, light)
    clock: ORO.dusk,              // #421 late afternoon into dark: be back at the car by 9:40 PM
    // #395 thirst bites inside the 2:30-7:40 day: you set off a little dry with one litre packed, and the hills and
    // sprints dry you out; the creek and lake are there to drink from (cupped hands: untreated).
    hydration: { start: 70, drainMul: 1.3, sprintMul: 4, climbMul: 2.2 },
    packWater: 1,                 // litres packed by default (the loadout picker can still change it)
    daylight: true,
    eveningU,                     // #415 the clock -> the evening grade
    sunPath,                      // #438 the clock -> the sun (eased; the moon takes over at the dim point)
    // #415 each frame from the daylight cycle: the lake shows the evening sky; the crowns' shade floor follows the ambient
    onGrade: (d, horizon) => {
      setLakeSky(horizon, d.skyReflect ?? 0);
      const day = DAY_HEMI, h = d.hemi, k = 0.32 * Math.min(1, h.intensity / day.i);
      CROWN_FLOOR.value.setRGB(k * Math.min(1.4, h.color.r / day.c.r), k * Math.min(1.4, h.color.g / day.c.g), k * Math.min(1.4, h.color.b / day.c.b));
    },
    level: 2,
    playerStart: { x: L.car.x + 3, z: L.car.z - 6, yaw: 0 },
    exit: { x: L.car.x - 5, z: L.car.z, name: 'the car at the trailhead' },
    campsites: [{ ...ORO_CAMPS.lower.fire, r: 4, name: 'campfire (lower campsite)' }, { ...ORO_CAMPS.upper.fire, r: 4, name: 'campfire (upper campsite)' }],   // #413 at the fire rings
    spawnZones: {
      gouger: [{ name: 'the rock den', x: L.den.x, z: L.den.z + 5, r: 6 }, { name: 'the feeding meadow', x: L.meadow.x, z: L.meadow.z, r: 12 }],
      clues: [{ name: 'the middle ridge', x: -60, z: 50, r: 10 }, { name: 'above the lower campsite', x: -120, z: 80, r: 8 }],
    },
    spawns: { gouger: { x: L.meadow.x, z: L.meadow.z } },
    // #343 Its route crosses the hiking trail at 3 seeded spots before you arrive; each crossing has a lead sign.
    gamePaths: ORO_GAME, pathSteps,   // #352
    leadSigns: { cryptid: 'gouger', trail: ORO_LEAD_TRAIL, gamePaths: ORO_GAME, tail: [120, 150], vary: true, early: { avoid: stepRuns(rocks.steps) }, areas: ORO_GOUGER_AREAS, trails: ORO_TRAILS, outcrops: { leads: [0, 1], after: [8, 14], length: [12, 17], width: 4.5 } },   // #347 gap from last print to next ~15-22 m
    landmarks: { ...L },
    safeZones: [{ x: L.car.x - 5, z: L.car.z, r: 3, name: 'the car' }],
    environment: { background: 0x8aa39a, fog: { color: 0x8aa39a, near: 30, far: 160 }, lightLevel: 0.6, night: dayGrade(), grades: { dusk: duskGrade(), night: nightGrade(), keys: eveningKeys(), colorGrade: true } },
  };
}

// #368 Oro-Medonte's grades in the look bible's colours (critic: the in-game frame itself must carry them).
// Day (toward ex5): a warm low sun that turns the meadow to straw and moss, a violet sky fill, and shadows that fall
// violet-brown toward the #2a2030 floor instead of green-black; a warm haze and a pale gold-to-blue sky.
// Night: sky #0d1a4a at the zenith to #1f3590 on the horizon with 1-2 px #5aa0ff stars, shadows #141a40, ambient
// #2a1a6a, a cold #5a5ab0 moon. The yard light (oroYardLight.js) is the warm practical against it.
// #372 Day lifted (critic: canopy masses and shaded ground sat on the #2a2030 floor, the frame read heavy): a less
// orange, slightly softer sun, and a stronger warm-violet fill with a violet bounce from below, so tree masses stay
// above #3a2a3a (shade sides ~#4a3a48) with moss/straw lit tops, and shade falls violet-brown, not black.
/** Afternoon grade for the daylight start; the hunt eases it toward dusk and night. */
export function dayGrade() {
  return {
    moonColor: 0xfff0d8, moonIntensity: 3.6, moonDir: [0.55, 0.62, 0.35],
    ambientSky: 0xc0a8a0, ambientGround: 0xc8a0d0, ambientIntensity: 5.2,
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
// #415 The evening, keyed to the clock (eveningU: golden at the 5:30 PM start, sunset light 6:15, last light 6:45, full
// night by 7:30 PM). Golden hour first: a low warm sun rakes through the trunks and the open ground
// glows while the ambient cools; at sunset the sun reddens and the shade under the canopy and on the cliff faces
// goes violet-blue first; at last light the sun is gone, a thin ember band sits on the horizon, the lake holds the sky;
// then night (the bible's ultramarine). Nothing is flat grey: the fog follows the sky's colour at every stop.
// #426 (with the director's #415 follow-up timings) the grade runs on the trip's light phase, not clock times: u = 0.7
// golden at the start (5:30 PM), 0.88 sunset (6:15), 1 last light (6:45), 2 full night (7:30 PM), deepening to 2.5 by the
// last third (8:15 PM). Before the start (the look spots' 3:30 PM day) it eases back to the day grade. Pure.
// #438 the sunset lingers: golden to ~7:15, sunset light 7:30, last light 7:45, blue hour 8:00, night 8:15, deep ~8:55 PM
// (cinematicLighting DUSK_NIGHT); the sun follows its own eased path (sunPath), nearly still 6:00-7:30 PM.
// #464 Ground evidence stands clear: the small ground clutter (ferns, bushes, grass tufts, litter cards, cobbles, river
// stones, moss cushions, half-buried slabs) within r of a sign is cleared when it is laid, and a sign that would land
// inside a boulder, a trunk or a log is moved to the nearest open ground (searched out to `search` m, else left).
export const SIGN_CLEAR = { r: 0.5, pad: 0.15, search: 3, keys: /^(fern|fernClump|bush|grass|litter|cobble|riverStone|mossCushion|slab|broadLeaf):/ };
/** #464 (x, z), or the nearest point within SIGN_CLEAR.search m outside every solid collider (rocks, trunks, logs). Pure. */
export function signSpotFrom(colliders, heightAt, x, z, C = SIGN_CLEAR) {
  const inside = (px, pz) => { const y = heightAt(px, pz); return colliders.some((b) => !b.step && b.max.y > y + 0.25 && b.min.y < y + 0.5
    && px > b.min.x - C.pad && px < b.max.x + C.pad && pz > b.min.z - C.pad && pz < b.max.z + C.pad); };
  if (!inside(x, z)) return null;
  for (let r = 0.25; r <= C.search; r += 0.25) for (let a = 0; a < 12; a++) {
    const px = x + Math.cos(a / 12 * 2 * Math.PI) * r, pz = z + Math.sin(a / 12 * 2 * Math.PI) * r;
    if (!inside(px, pz)) return { x: px, z: pz };
  }
  return null;
}
export function eveningU(mins) { return phaseU(mins, ORO.dusk); }
/** #438 The sun on its own eased path for a time of day (null before the trip: the day grade's sun). */
export function sunPath(mins) { return sunOnClock(mins, ORO.dusk); }   // #453 the arc on real trip seconds (the clock is paced, #441)
const DAY_HEMI = { i: dayGrade().ambientIntensity, c: new THREE.Color(dayGrade().ambientSky) };
export function eveningKeys() {
  const day = dayGrade();
  return [
    [0, day],
    [0.35, { ...day, moonColor: 0xffe8c8, moonDir: [0.1, 0.5, 0.3], skyReflect: 0.08 }],
    // the trip's start (5:30 PM), golden hour: sun ~14 degrees up in the west-north-west, amber; warm haze; violet-lilac fill
    [0.7, { moonColor: 0xffb860, moonIntensity: 3.9, moonDir: [-0.8, 0.27, -0.32],
      ambientSky: 0x9a88b8, ambientGround: 0x6a4a70, ambientIntensity: 3.2,
      fogColor: 0xd0a080, fogDensity: 0.0105, skyHorizon: 0xf0c080, skyZenith: 0x5a78c0, moonGlow: 0xffb050, skyBand: 0x302010, skyReflect: 0.3 }],
    // sunset light (#438: ~7:30 PM): the sun on the ridges, orange-red; the shade is violet-blue and the fog turns rose
    [0.88, { moonColor: 0xf89048, moonIntensity: 4.2, moonDir: [-0.84, 0.15, -0.4],
      ambientSky: 0x6a5ab0, ambientGround: 0x3a2a60, ambientIntensity: 2.3,
      fogColor: 0xa07088, fogDensity: 0.014, skyHorizon: 0xe8906a, skyZenith: 0x2f3c92, moonGlow: 0xf08848, skyBand: 0x603020, skyReflect: 0.5 }],
    // last light (#438: 7:45 PM): the sun under the ridge (a faint red kiss on the high ground), the sky's ember band and pink,
    // the woods ultramarine
    [1, { moonColor: 0xe06048, moonIntensity: 0.9, moonDir: [-0.86, 0.06, -0.48],
      ambientSky: 0x4a3c98, ambientGround: 0x1c1c50, ambientIntensity: 1.5,
      fogColor: 0x3c3270, fogDensity: 0.019, skyHorizon: 0xc06a88, skyZenith: 0x16206a, moonGlow: 0xe07050, skyBand: 0x5a2418, skyReflect: 0.7 }],
    // #426 the blue hour (#438: about 8:00 PM): the ember gone, the sky deep blue, the haze closing in blue-grey, the ambient well down
    [1.5, { moonColor: 0x6a70c0, moonIntensity: 0.55, moonDir: [-0.5, 0.42, -0.75],
      ambientSky: 0x2a2a78, ambientGround: 0x141a40, ambientIntensity: 0.95,
      fogColor: 0x1e2850, fogDensity: 0.024, skyHorizon: 0x24398a, skyZenith: 0x0e1748, moonGlow: 0x2a4aa0, skyBand: 0x140c18, skyReflect: 0.45 }],
    // director: the night proper (#438: 8:15 PM) is darker than the old night stop (still ultramarine, never black)
    [2, { ...nightGrade(), ambientIntensity: 0.7, fogDensity: 0.027, skyBand: 0x000000, skyReflect: 0.3 }],
    // #426 deep night (#438: by about 8:55 PM): the ambient down until the torch matters
    [2.5, { ...nightGrade(), skyBand: 0x000000, skyReflect: 0.25 }],
  ];
}
/** Night, in bible hex (the sky dome shows these exactly). */
export function nightGrade() {
  // #426 real night: a weak cool moon low enough that trunks still silhouette, the ambient down until the torch matters,
  // the sky near the night floor and a blue-grey haze closing in
  return {
    moonColor: 0x5a5ab0, moonIntensity: 0.35, moonDir: [-0.4, 0.45, -0.8],
    ambientSky: 0x2a1a6a, ambientGround: 0x0c0b1e, ambientIntensity: 0.42,
    fogColor: 0x161c3a, fogDensity: 0.032, skyHorizon: 0x182a70, skyZenith: 0x0c0d26, moonGlow: 0x22388a,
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
