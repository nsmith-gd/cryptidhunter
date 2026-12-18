// #340 Oro-Medonte gym (gyms/oro-medonte.html): the Level 2 hill loop with the real game running (map, player, survival,
// terrain injury, the Gouger), committed straight away on an in-memory career, the trip clock paused unless switched on,
// the Gouger put at the meadow. A side panel shows the live numbers and drives the tunables:
//   slope (SLOPE in player.js), thirst (HYDRATION), injury (TERRAIN_INJURY), the Gouger (its profile, copied so it can be
//   tuned live) and the dusk clock (paused, 1x, 10x, 60x). Teleports to the named places; 'Startle Gouger'; F9 reloads.
// #344 Track reading: 'Cone vs true route' (the real route beside your cone, and the share of it the cone holds), cone sliders.
// #351 CLIMB: climb time / stamina cost / slip threshold / max height sliders, a 'Climbable here' readout, and the
//   'Scramble wall' teleport: 1.2, 2 and 3 m marked rocks beside a 6 m cliff that refuses, south of the car park.
// #347 'Print visibility' slider (dim → bright, recolours prints already down) and 'Prints on rock' (off: the trail breaks
//   on bare rock; on: prints everywhere, new prints only). The line under them says what's underfoot.
// #348 JUMP & FALLS: sliders for jump height / distance / stamina and the stumble, sprain and bad-fall heights; 'Last fall:
//   X m → result'; 'Drop test ledge' teleports onto greybox ledges (2, 4, 8 m drops side by side) and a 'Rock hop'.
// #352 Game paths: 'Show true route' also draws its game paths and their boulder steps; 'Game path junction' teleport;
//   a 'Game path' readout (which path it's on, which way round, how it fled).
// #365 ?look=shore|stream|overlook|delta: start at that water look spot (a Creek delta teleport too).
// #372 'Gouger reveal' (dusk / day) and ?reveal (&day): the gouger staged on an open 25-35 degree slope with sky behind it,
//   short legs uphill, the cover trampled 3 m round it, a lantern post's pool at its feet, you 6 m downhill looking up.
// #343 The sign trail: 'Show true route' (its real walk and the 3 lead rings), 'Reroll lead signs', 'Go to next lead',
//   sign-density sliders and a 'signs found / dropped' readout.
import { PERF_BUDGET, FLY, flyPlan, flySample, perfVerdict, verdictText } from '../render/perfBudget.js';   // #428
import { DECK_SPOTS, DECK_AT, deckPose } from './deckSpots.js';   // #471
import '../main.js';
import { CULL } from '../render/instanceCull.js';   // #420
import { buildForestLodPanel } from './forestLodPanel.js';   // #473
import { nightAt } from '../maps/daylight.js';   // #432
import { clockAt, elapsedAt, clockPace } from '../hunt/huntLoop.js';   // #441
import { HitchMeter } from '../render/hitchMeter.js';   // #440
import { SLOPE, JUMP, PLAYER } from '../player.js';
import { FATIGUE } from '../survival/fatigue.js';   // #377
import { EXHAUST } from '../survival/exhaustion.js';   // #396
import { HYDRATION } from '../survival/hydration.js';
import { TERRAIN_INJURY, FALLS } from '../survival/terrainInjury.js';
import * as THREE from 'three';
import { ORO, ORO_BANK, ORO_CLIFFS, ORO_CAMPS, oroTreadEdge } from '../maps/oroMedonte.js';
import { WILD } from '../art/oroWildlife.js';   // #435
import { roughStoneGeometry } from '../maps/roughStone.js';
import { graniteTexture } from '../art/saguenayTex.js';
import { pixelMaterial } from '../art/pixelTex.js';
import { creekInfo, WATER } from '../maps/oroWater.js';   // #365
import { SCRAMBLE } from '../scramble.js';
import { scrambleRock } from '../maps/scrambleRocks.js';
import { ramp } from '../art/palette.js';
import { groundAt } from '../maps/ground.js';
import { makeRng } from '../core/rng.js';
import { READING, coneContains } from '../clues/trackReading.js';
import { WEDGE, wedgeContains } from '../clues/signWedge.js';
import { findLedge } from '../mantle.js';
import { nearestIndex, storyAge, ageRead, fmtAge } from '../clues/trailHint.js';
import { WOODS } from '../wildlife/woodsLife.js';   // #410
import { pointAtArc, nearestOnLine } from '../clues/leadSigns.js';
import { tintPrintPair } from '../clues/clueTypes.js';
import { addYardLight } from '../maps/oroYardLight.js';   // #372

const G = window.__game, { player, map, hunt, survival, terrainInjury, expedition, cryptids } = G;
// #406 the gym carries an empty canteen, so E at the water has something to fill
Object.assign(survival.hydration, { hasCanteen: true }); Object.assign(survival.hydration.canteen, { litres: 0, safe: true, purifyLeft: 0 });
const L = map.landmarks, H = map.heightAt;

// Straight into play: no briefing, the trip committed on the throwaway career, the clock not running until asked.
if (expedition && !expedition.committed) expedition.commit();
hunt.start();
const clock = { scale: 0 };
// #488 the world's multiplier while you sit (3x), shown in the clock readouts
const restX = () => (G.exhaustion?.sitting ? ` · RESTING world ×${G.exhaustion.timeScale}${G.exhaustion.byFire ? ' by the fire' : ' (no fire)'}` : '');
const huntUpdate = hunt.update.bind(hunt);
// #396 sitting down to rest runs the clock (at least 1× per world step, #488 ×3 world steps a second) even while it's paused here
hunt.update = (dt) => { const t = hunt.elapsed; huntUpdate(dt); if (hunt.stage === 'search' || hunt.stage === 'extract') hunt.elapsed = t + dt * (clock.scale || (G.exhaustion?.sitting || G.campSite?.building ? 1 : 0)); };   // #446 building a fire too

// The Gouger at the meadow, grazing, with a profile of its own the sliders can change.
const gouger = cryptids.cryptids.find((c) => c.profile.id === 'gouger');
if (gouger) {
  const cl = gouger.profile.clues;   // #343 the sign specs too, so the density sliders write them live
  gouger.profile = { ...gouger.profile, stalk: { ...gouger.profile.stalk },
    clues: { ...cl, footprint: { ...cl.footprint }, hair: { ...cl.hair, every: [...cl.hair.every] }, scat: { ...cl.scat, every: [...cl.scat.every] }, graze: { ...cl.graze } } };
  const at = (x, z) => { gouger.agent.x = x; gouger.agent.z = z; gouger.agent.stop(); gouger.home = { x, z }; gouger.home0 = { x, z }; gouger.contourY = groundAt(x, z); gouger.perception?.reset?.(); gouger.enterRoam?.('gym: at the meadow'); };
  // #343 With lead signs its route (and its sign trail) runs from the hiking trail to its bed: leave it there.
  if (!G.levelFlow?.leadPlan) at(L.meadow.x, L.meadow.z);
  G.gymGouger = { at };
}

// ---- teleports -------------------------------------------------------------------------------------------------
// yaw 0 faces north (-z). Each spot faces the thing you go there to try.
const face = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));
// #413 a camp seen from where the trail comes in: on the tread, a few metres back, the fire and the tent ahead
const campSpot = (C, name) => ({ name, x: C.at.x - C.m.x * 1 - C.t.x * 6, z: C.at.z - C.m.z * 1 - C.t.z * 6, look: [(C.fire.x + C.tent.x) / 2, (C.fire.z + C.tent.z) / 2], pitch: -0.1 });
const SPOTS = {
  car: { name: 'Car', x: map.exit.x + 1, z: map.exit.z - 2.5, look: [map.exit.x, map.exit.z - 40] },   // #405 inside the drive-out ring (H works here)
  trailEnd: campSpot(ORO_CAMPS.lower, 'Lower campsite'),   // #413 at the trail's way in, looking over the fire to the tent
  bank: { name: 'Rocky bank', x: ORO_BANK.x, z: ORO_BANK.shelf + 1, look: [ORO_BANK.x, ORO_BANK.foot + 20] },   // on top, facing down it
  // #430 at its foot, facing up it: sprint up for the footing warning (stop and it clears; keep going ~1.5 s and you sprain)
  bankFoot: { name: 'Rocky bank (foot, facing up)', x: ORO_BANK.x, z: ORO_BANK.foot + 3, look: [ORO_BANK.x, ORO_BANK.back] },
  // #358 mid-stream, in its channel, facing up it
  stream: { name: 'Stream', x: (map.creek[1].x + map.creek[2].x) / 2, z: (map.creek[1].z + map.creek[2].z) / 2, look: [map.creek[1].x, map.creek[1].z] },
  shore: { name: 'Lake shore', x: L.shore.x, z: L.shore.z, look: [map.lake.x, map.lake.z] },
  meadow: { name: 'Meadow', x: L.meadow.x, z: L.meadow.z + 19, look: [L.meadow.x, L.meadow.z] },   // #359 inside the clearing (was in a tree)
  den: { name: 'Den', x: L.den.x, z: L.den.z + 9, look: [L.den.x, L.den.z] },
  // #346 the cliffs: the trail's gap in the middle ridge (standing south of it, facing through), the fork, the den gap
  ridgeGap: { name: 'Middle ridge gap', x: -57, z: 90, look: [-40, 58] },   // #359 on the trail below the ramp (was in a tree)
  fork: { name: 'Trail fork', x: -22, z: 5, look: [-5, -12] },   // #359 on the trail, facing the fork's split boulder and snag
  denGap: { name: 'Den gap (north cliffs)', x: -80, z: -209, look: [-96, -236] },   // #359 on the game path, at the foot of the ramp up through the gap
  // #359 on top of the ledges, a few steps back from the lip, looking out over it
  northCliffFoot: { name: 'North cliff (from below)', x: -132, z: ORO_CLIFFS[1].line(-132) + 24, look: [-132, ORO_CLIFFS[1].line(-132) - 6], pitch: 0.12 },
  northCliffTop: { name: 'North cliff top', x: -120, z: ORO_CLIFFS[1].line(-120) - 6, look: [-120, ORO_CLIFFS[1].line(-120) + 40], pitch: -0.2 },
  ridgeTop: { name: 'Middle ridge ledge top', x: -5, z: ORO_CLIFFS[0].line(-5) - 6, look: [-5, ORO_CLIFFS[0].line(-5) + 40], pitch: -0.2 },
  // #351 the test face (built below) and the map's scramble spots
  wall: { name: 'Scramble wall', x: -52, z: 324, look: [-52, 312] },
  overlookRock: { name: 'Overlook scramble rock', x: L.overlookRock.x - 4, z: L.overlookRock.z, look: [L.overlookRock.x, L.overlookRock.z] },
  // #354 on top of it, a step back from the west edge, facing out over the drop (jump off, or Hold C to climb down)
  overlookTop: { name: 'Overlook rock, on top (edge)', x: L.overlookRock.x - 1.9, z: L.overlookRock.z, look: [L.overlookRock.x - 20, L.overlookRock.z], onTop: true },
  // #352 where the fork path crosses the hiking trail north of the ridge (a lead spot), facing along the game path
  ...(map.gamePaths ? (() => { const c = map.gamePaths.crossings(map.trails[0])[1], a = map.gamePaths.at(c.s - 1.5), b = map.gamePaths.at(c.s + 14); return { junction: { name: 'Game path junction', x: a.x, z: a.z, look: [b.x, b.z], pitch: -0.32 } }; })() : {}),
  upperCamp: campSpot(ORO_CAMPS.upper, 'Upper campsite'),   // #413
};
// #351 The scramble wall, south of the car park: marked rocks 1.2, 2 and 3 m tall, climbed from the south (sunlit) side,
// and a plain 6 m cliff block that refuses.
const WALL = { z: 312, rocks: [[-62, 1.2], [-56, 2.0], [-50, 3.0]], cliff: -43 };   // #436 moved 28 m west, off the Line 7 sideroad
if (map.climbables) {
  for (const [x, h] of WALL.rocks) scrambleRock(G.scene, map.colliders, map.climbables, H, { x, z: WALL.z, w: 4, d: 4, h, face: '+z', name: `scramble:wall-${h}m` });
  // #359 rough stone, not a box (the collider keeps the block's full size)
  const y0 = H(WALL.cliff, WALL.z + 3), cliff = new THREE.Mesh(roughStoneGeometry(6, 6.6, 4, { seed: 351, rough: 0.12, taper: 0.2 }), pixelMaterial(graniteTexture(1), { flatShading: true }));
  cliff.position.set(WALL.cliff, y0 + 3 - 0.3, WALL.z); cliff.name = 'scramble:wall-cliff'; G.scene.add(cliff);
  const box = new THREE.Box3(new THREE.Vector3(WALL.cliff - 3, y0 - 0.6, WALL.z - 2), new THREE.Vector3(WALL.cliff + 3, y0 + 6.0, WALL.z + 2)); box.userData = { cliff: true };
  map.colliders.push(box); map.unclimbable.push(box);
}
// #350 the steepest run of rock steps on the trail (standing on the trail below it, facing up it), and the lake overlook
{
  const steps = map.rocks?.steps ?? [];
  let best = null;
  for (const st of steps) {   // a run: the steps within 12 m along the same trail; score = the climb they make
    const run = steps.filter((o) => o.trail === st.trail && o.s >= st.s && o.s < st.s + 12);
    const climb = Math.abs(run[run.length - 1].top - st.top);
    if (!best || climb > best.climb) best = { st, climb };
  }
  if (best) {
    const tr = map.trails[best.st.trail], up = best.st.grade > 0 ? 1 : -1;
    const at = pointAtArc(tr, best.st.s - up * 7), to = pointAtArc(tr, best.st.s + up * 12);
    SPOTS.climb = { name: 'Rocky trail climb', x: at.x, z: at.z, look: [to.x, to.z] };
    // #357 the stone stair steps: the steepest run on the main hiking trail (or, if that's the climb, the next one 40 m+ off)
    let st2 = null;
    for (const st of steps) {
      if (st.trail !== 0 || Math.abs(st.s - best.st.s) < 40 && st.trail === best.st.trail) continue;
      const run = steps.filter((o) => o.trail === st.trail && o.s >= st.s && o.s < st.s + 10), climb = Math.abs(run[run.length - 1].top - st.top);
      if (!st2 || climb > st2.climb) st2 = { st, climb };
    }
    if (st2) {
      const t2 = map.trails[st2.st.trail], u2 = st2.st.grade > 0 ? 1 : -1;
      const a2 = pointAtArc(t2, st2.st.s - u2 * 3), b2 = pointAtArc(t2, st2.st.s + u2 * 10);
      SPOTS.stairs = { name: 'Stone stair steps', x: a2.x, z: a2.z, look: [b2.x, b2.z], pitch: -0.12 };
    }
  }
  // #357 a waist-high boulder near the climb you can run at and mantle onto (found when you first go there)
  if (SPOTS.climb) SPOTS.mantle = { name: 'Waist-high boulder (mantle)', x: SPOTS.climb.x, z: SPOTS.climb.z, look: SPOTS.climb.look, find: true };
  if (map.overlook) SPOTS.overlook = { name: 'Lake overlook', x: map.overlook.x, z: map.overlook.z, look: [map.overlook.look.x, map.overlook.look.z] };
}
// #350 Every teleport lands on open ground: if a rock or a tree stands on the spot, step out to the nearest clear one.
function openGround(x, z) {
  // #359 a trunk (a thin, tall collider) is kept 1.6 m off, so the view isn't a tree's bark or branches
  const padOf = (b) => (b.max.x - b.min.x < 1.2 && b.max.z - b.min.z < 1.2 && b.max.y - H((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2) > 3 ? 1.6 : 0.45);
  const solidAt = (px, pz) => map.colliders.some((b) => { if (b.step || b.max.y <= H(px, pz) + 0.4) return false; const q = padOf(b); return px > b.min.x - q && px < b.max.x + q && pz > b.min.z - q && pz < b.max.z + q; });
  if (!solidAt(x, z)) return { x, z };
  for (let r = 0.5; r < 12; r += 0.5) for (let a = 0; a < 16; a++) { const px = x + Math.cos(a / 16 * 6.283) * r, pz = z + Math.sin(a / 16 * 6.283) * r; if (!solidAt(px, pz)) return { x: px, z: pz }; }
  return { x, z };
}
/** #357 A real rock near (x, z) you can pull up onto: its edge 0.7-1.3 m above the ground, room on top; you stand 4 m back. */
function mantleSpot(x, z) {
  const near = map.colliders.filter((b) => Math.abs((b.min.x + b.max.x) / 2 - x) < 70 && Math.abs((b.min.z + b.max.z) / 2 - z) < 70);
  const cands = near.filter((b) => !b.step && !b.userData?.cliff && b.max.x - b.min.x > 0.9 && b.max.z - b.min.z > 0.9)
    .sort((a, b) => Math.hypot((a.min.x + a.max.x) / 2 - x, (a.min.z + a.max.z) / 2 - z) - Math.hypot((b.min.x + b.max.x) / 2 - x, (b.min.z + b.max.z) / 2 - z));
  const open = (px, pz) => !near.some((b) => b.max.y > H(px, pz) + 0.3 && b.min.y < H(px, pz) + 1.8 && px > b.min.x - 0.35 && px < b.max.x + 0.35 && pz > b.min.z - 0.35 && pz < b.max.z + 0.35);
  for (const b of cands.slice(0, 600)) {
    const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
    for (const [dx, dz, half] of [[1, 0, (b.max.x - b.min.x) / 2], [-1, 0, (b.max.x - b.min.x) / 2], [0, 1, (b.max.z - b.min.z) / 2], [0, -1, (b.max.z - b.min.z) / 2]]) {
      const sx = cx + dx * (half + 0.5), sz = cz + dz * (half + 0.5);
      if (!open(sx, sz)) continue;
      const yaw = face(sx, sz, cx, cz), L = findLedge(new THREE.Vector3(sx, H(sx, sz), sz), yaw, near);
      if (!L?.target || L.height < 0.7 || L.height > 1.3) continue;
      const rx = cx + dx * (half + 4.5), rz = cz + dz * (half + 4.5);
      const back = open(rx, rz) && Math.abs(H(rx, rz) - H(sx, sz)) < 0.6 ? { x: rx, z: rz } : { x: sx + dx * 1.2, z: sz + dz * 1.2 };
      return { ...back, look: [cx, cz], height: L.height };
    }
  }
  return null;
}
function teleport(id) {
  if (SPOTS[id]?.go) { SPOTS[id].go(); return; }   // #435 a spot that places itself (Squirrel on trunk)
  if (SPOTS[id]?.find) { const m = mantleSpot(SPOTS[id].x, SPOTS[id].z); if (m) Object.assign(SPOTS[id], m, { find: false, onTop: false, exact: true }); }
  const s0 = SPOTS[id], s = s0.onTop || s0.exact ? { ...s0 } : { ...s0, ...openGround(s0.x, s0.z) };
  const top = s0.onTop ? map.colliders.reduce((y, b) => (s.x > b.min.x && s.x < b.max.x && s.z > b.min.z && s.z < b.max.z ? Math.max(y, b.max.y + 0.01) : y), -Infinity) : -Infinity;
  const lip = top > -Infinity ? top : map.colliders.reduce((y, b) => (b.max.y < H(s.x, s.z) + 0.5 && s.x > b.min.x - 0.3 && s.x < b.max.x + 0.3 && s.z > b.min.z - 0.3 && s.z < b.max.z + 0.3 ? Math.max(y, b.max.y + 0.01) : y), H(s.x, s.z));   // #357 the body's width, not just its centre   // on a slab or a step: stand on it
  player.position.set(s.x, lip, s.z); player.velocity.set(0, 0, 0);
  player.yaw = face(s.x, s.z, ...s.look); player.pitch = s.pitch ?? (id === 'bank' ? -0.25 : 0);
  if (id === 'meadow' && gouger && Math.hypot(gouger.agent.x - L.meadow.x, gouger.agent.z - L.meadow.z) > 30) G.gymGouger.at(L.meadow.x, L.meadow.z);
}
// #364 The camera post's view over the meadow: the nearest spot to the post (within 10 m) with a clear 14 m line of
// sight toward the meadow (no trunk or rock in the way at eye height).
{
  const P = L.cameraPost, M = L.meadow;
  const blocked = (x, z) => map.colliders.some((b) => !b.step && b.max.y > H(x, z) + 1.2 && x > b.min.x - 0.5 && x < b.max.x + 0.5 && z > b.min.z - 0.5 && z < b.max.z + 0.5);
  const clearView = (x, z) => { const d = Math.hypot(M.x - x, M.z - z); for (let t = 0; t <= 14; t += 0.5) if (blocked(x + (M.x - x) / d * t, z + (M.z - z) / d * t)) return false; return true; };
  let at = { x: P.x, z: P.z };
  search: for (let r = 0; r <= 10; r += 1) for (let a = 0; a < 16; a++) { const x = P.x + Math.cos(a / 16 * 6.283) * r, z = P.z + Math.sin(a / 16 * 6.283) * r; if (clearView(x, z)) { at = { x, z }; break search; } }
  SPOTS.cameraPost = { name: 'Camera post', ...at, look: [M.x, M.z], pitch: -0.05 };
}
// #489 the ranger cabin: on the path a few steps below its porch, facing the door (E opens it; the supplies are inside)
if (map.cabin?.toWorld) SPOTS.cabin = { name: 'Ranger cabin', go: () => {
  const C = map.cabin, at = C.toWorld(0, 0, C.door.z + 2.2 + 3), door = C.toWorld(0, 0, C.door.z);
  player.position.set(at.x, H(at.x, at.z) + 0.02, at.z); player.velocity.set(0, 0, 0);
  player.yaw = face(at.x, at.z, door.x, door.z); player.pitch = 0.02;
} };
// #388 A windthrow: a fallen tree with its root plate standing up and the pit it tore out (the one nearest the car),
// seen three-quarter from the pit side, so the plate's roots, the pit and the trunk behind it all show.
if (map.windthrows?.length) {
  const C = L.car, w = map.windthrows.reduce((a, b) => (Math.hypot(b.x - C.x, b.z - C.z) < Math.hypot(a.x - C.x, a.z - C.z) ? b : a));
  SPOTS.windthrow = { name: 'Windthrow (root plate)', x: w.x - w.ux * 5.2 + w.uz * 3.2, z: w.z - w.uz * 5.2 - w.ux * 3.2, look: [w.x + w.ux * 1.5, w.z + w.uz * 1.5], pitch: -0.1 };
}
// #393 The three new clearings: the glade from the trail beside it, the sedge meadow from its landward side looking
// out over the sedge to the lake, the ridge opening from its uphill side looking down its cut toward the lake.
for (const c of map.clearings ?? []) {
  let x, z, look, pitch = -0.04;
  if (c.view) { const vx = c.view.tx - c.x, vz = c.view.tz - c.z, vl = Math.hypot(vx, vz); x = c.x - vx / vl * c.r * 0.45; z = c.z - vz / vl * c.r * 0.45; look = [c.view.tx, c.view.tz]; pitch = -0.1; }
  else if (c.wet) { const dx = c.x - map.lake.x, dz = c.z - map.lake.z, dl = Math.hypot(dx, dz); x = c.x + dx / dl * c.r * 0.8; z = c.z + dz / dl * c.r * 0.8; look = [c.x - dx / dl * c.r * 2, c.z - dz / dl * c.r * 2]; }
  else {   // #424 on the trail, 9 m before it passes closest, looking along it with the glade opening beside it
    let best = null;
    map.trails.forEach((t, ti) => { for (let i = 1; i < t.length; i++) { const d = Math.hypot(t[i].x - c.x, t[i].z - c.z); if (!best || d < best.d) best = { t, i, d }; } });
    const walk = (dir, m) => { let i = best.i, run = 0; while (i + dir >= 0 && i + dir < best.t.length && run < m) { run += Math.hypot(best.t[i + dir].x - best.t[i].x, best.t[i + dir].z - best.t[i].z); i += dir; } return best.t[i]; };
    const from = walk(-1, 9), to = walk(1, 12);
    x = from.x; z = from.z; look = [to.x + (c.x - to.x) * 0.25, to.z + (c.z - to.z) * 0.25]; pitch = -0.14;
    SPOTS[`clearing_${c.id}`] = { name: c.name, x, z, look, pitch, exact: true }; continue;
  }
  SPOTS[`clearing_${c.id}`] = { name: c.name, x, z, look, pitch };
}
// #405 H drives out from the car straight away: the gym's trip clock is paused, so the hunt's 'look around for 20 s
// first' wait would never run out here.
G.HUNT.giveUpAfter = 0;
G.gymTeleport = teleport;
// #364 ?look=<spot> starts at a look spot (meadow, cameraPost / camera-post, trailhead, or any teleport id), and again
// on the first click into the game, so the director lands there. #394 With no ?look the gym always starts at the
// parked car (never wherever the last visit ended).
{
  const want = new URLSearchParams(location.search).get('look');
  let id = want && ({ trailhead: 'car', camerapost: 'cameraPost', 'camera-post': 'cameraPost' }[want.toLowerCase()] ?? want);
  if (!id || !SPOTS[id]) id = 'car';
  {
    setTimeout(() => teleport(id), 0);
    document.getElementById('overlay')?.addEventListener('click', () => setTimeout(() => teleport(id), 50), { once: true });
  }
}
G.gym350 = { SPOTS, openGround };

// ---- #348 jump & falls greybox: three ledges side by side (2, 4 and 8 m drops off their north edge) and a rock hop
// (a 1 m step, then two 1 m rocks 2 m apart). Beside the car park, solid to the player. #359 flat-topped rough stone
// (was plain grey boxes); the yellow strips still mark the drop edges.
const GREY = pixelMaterial(graniteTexture(2), { flatShading: true }), EDGE = new THREE.MeshStandardMaterial({ color: 0xf0b040, roughness: 1 });
const greybox = new THREE.Group(); greybox.name = 'gym-jump-greybox'; G.scene.add(greybox);
const site = { x: L.car.x + 16, z: L.car.z - 4 };
function block(x, z, w, d, top, edge = false) {   // w × d footprint centred on x, z; top at world height `top`
  const lo = Math.min(H(x - w / 2, z - d / 2), H(x + w / 2, z - d / 2), H(x - w / 2, z + d / 2), H(x + w / 2, z + d / 2)) - 0.5;
  const m = new THREE.Mesh(roughStoneGeometry(w, top - lo, d, { seed: Math.round(x * 7 + z * 3), rough: 0.025, taper: 0.03 }), GREY); m.position.set(x, (top + lo) / 2, z); m.name = 'gym-jump-rock'; greybox.add(m);
  if (edge) { const e = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, 0.25), EDGE); e.position.set(x, top + 0.02, z - d / 2 + 0.125); greybox.add(e); }
  player.colliders.push(new THREE.Box3(new THREE.Vector3(x - w / 2, lo, z - d / 2), new THREE.Vector3(x + w / 2, top, z + d / 2)));
  return { x, z, w, d, top };
}
// A flat landing pad in front of everything (the hillside slopes), so each drop is exactly its height.
let padTop = -Infinity;
for (let x = site.x - 2; x <= site.x + 21; x += 1) for (let z = site.z - 12; z <= site.z + 7; z += 1) padTop = Math.max(padTop, H(x, z));
padTop += 0.05;
block(site.x + 9.5, site.z - 2.5, 25, 19, padTop);
const LEDGES = {};
[2, 4, 8].forEach((h, i) => {   // drop off the north edge onto the pad: exactly h
  const x = site.x + i * 6, z = site.z;
  LEDGES[h] = block(x, z, 3, 3, padTop + h, true);
});
const hopX = site.x + 18, hopZ = site.z;
const HOP = [block(hopX, hopZ, 2.5, 2.5, padTop + 1), block(hopX, hopZ - 4.5, 2.5, 2.5, padTop + 1)];   // 1 m step, then a 2 m gap
function dropTest(h) {   // on the ledge, 1 m back from its yellow edge, facing over it
  const l = LEDGES[h];
  player.position.set(l.x, l.top + 0.001, l.z - l.d / 2 + 1); player.velocity.set(0, 0, 0); player.yaw = 0; player.pitch = -0.35;
}
function rockHop() {   // 3 m short of the 1 m step, facing it
  player.position.set(hopX, padTop + 0.001, hopZ + 4.25); player.velocity.set(0, 0, 0); player.yaw = 0; player.pitch = -0.1;
}
G.gym348 = { LEDGES, HOP, dropTest, rockHop, greybox };

// #365 Look spots: ?look=shore | stream | overlook | delta lands you there straight away (stream: the 'Stream bank'
// spot, on the bank at a riffle looking down the creek (#358's 'Stream' teleport stands you in it); shore: at the water's edge; delta: where the creek fans into the lake).
{
  const ci = creekInfo();
  if (ci) {
    const at = (s) => ci.pts[Math.max(0, Math.min(ci.pts.length - 1, ci.pts.findIndex((p) => p.s >= s)))];
    const r = WATER.riffles[2], a = at(r - 9), b = at(r + 6), dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
    SPOTS.streamBank = { name: 'Stream bank (riffle)', x: a.x + (-dz / L) * 3.2, z: a.z + (dx / L) * 3.2, look: [b.x, b.z], pitch: -0.28 };
    const m0 = at(ci.mouthS - 24), m1 = at(ci.mouthS - 20), mt = at(ci.mouthS + 6), ux = m1.x - m0.x, uz = m1.z - m0.z, ul = Math.hypot(ux, uz) || 1;
    SPOTS.delta = { name: 'Creek delta', x: m0.x + (-uz / ul) * 6.5, z: m0.z + (ux / ul) * 6.5, look: [mt.x, mt.z], pitch: -0.22 };
  }
  SPOTS.shore = { ...SPOTS.shore, pitch: -0.18 };
  const look0 = new URLSearchParams(location.search).get('look'), look = look0 === 'stream' && SPOTS.streamBank ? 'streamBank' : look0;
  if (look && SPOTS[look]) { teleport(look); G.gymLook = look; }
}
// #361 The 8 Oro-Medonte look spots, for the look-development round: gyms/oro-medonte.html?look=<spot> stands you at a
// fixed spot framed on a still, the trip clock held at 3:30 PM (&dusk: 7:00 PM), the panel hidden (F1 toggles it).
// They reuse the teleports: trailhead = the car, ridgegap = the middle ridge gap, meadow = from the camera post,
// stream = the bank at a riffle. trail = deep woods on the hiking trail, past the open first stretch.
{
  const tr = map.trails[0], a = pointAtArc(tr, 175), b = pointAtArc(tr, 200);
  SPOTS.trailWoods = { name: 'Trail (deep woods)', ...openGround(a.x, a.z), look: [b.x, b.z], pitch: -0.04 };
}
// #390 the trailhead look frames the parked car itself (3/4 from the front, about 8 m off), not the trail ahead of it.
SPOTS.carView = { name: 'Trailhead car (3/4 view)', x: map.exit.x - 5.5, z: map.exit.z - 2.65, look: [map.exit.x, map.exit.z + 3.85], pitch: -0.1 };
// #436 `road`: from the back of the car, looking back down the sideroad you drove in on (the gate, the bend into the
// trees); `Road gate`: up at the gate, where walking out stops.
if (map.road?.gate) {
  const g = map.road.gate;
  SPOTS.road = { name: 'Road behind the car', x: map.exit.x + 0.3, z: map.exit.z + 8.6, look: [g.x, g.z], pitch: -0.05, exact: true };
  SPOTS.roadGate = { name: 'Road gate (walking out)', x: g.x - g.dx * 5, z: g.z - g.dz * 5, look: [g.x + g.dx * 10, g.z + g.dz * 10], pitch: -0.08, exact: true };
}
// #437 `treebase`: a white pine and a sugar maple standing 3-6 m apart, 3-14 m off a trail, seen side by side from
// 4.2 m out, looking down at the two bases (the root flares, the needle duff, the leaf litter): the pair nearest the car
// with the camera clear of other trunks and nothing standing in the way of either base.
const treeBaseSpot = () => {
  if (!ORO.liveTrees) return null;
  const T = ORO.liveTrees(), car = map.exit, cands = [];
  for (const p of T) if (p.sp === 'whitePine') for (const m of T) {
    if (m.sp !== 'maple') continue;
    const d = Math.hypot(p.x - m.x, p.z - m.z), cx = (p.x + m.x) / 2, cz = (p.z + m.z) / 2, e = oroTreadEdge(cx, cz).e;
    if (d >= 3 && d <= 6 && e > 3 && e < 14) cands.push({ p, m, cx, cz, d, far: Math.hypot(cx - car.x, cz - car.z) });
  }
  cands.sort((a, b) => a.far - b.far);
  const near = (x, z, r, skip) => T.some((t) => !skip.includes(t) && Math.hypot(t.x - x, t.z - z) < r);
  const blocks = (x0, z0, x1, z1, skip) => T.some((t) => {   // a trunk within 1.3 m of the sight line
    if (skip.includes(t)) return false;
    const dx = x1 - x0, dz = z1 - z0, L2 = dx * dx + dz * dz, u = Math.max(0, Math.min(1, ((t.x - x0) * dx + (t.z - z0) * dz) / L2));
    return Math.hypot(t.x - x0 - dx * u, t.z - z0 - dz * u) < 1.3;
  });
  for (const c of cands) for (const side of [1, -1]) {
    const nx = -(c.m.z - c.p.z) / c.d * side, nz = (c.m.x - c.p.x) / c.d * side, x = c.cx + nx * 4.2, z = c.cz + nz * 4.2, skip = [c.p, c.m];
    if (near(x, z, 2.5, skip) || blocks(x, z, c.p.x, c.p.z, skip) || blocks(x, z, c.m.x, c.m.z, skip) || oroTreadEdge(x, z).e < -0.5) continue;
    return { name: 'Tree bases: pine and maple', x, z, look: [c.cx, c.cz], pitch: -0.42, exact: true, pair: c };
  }
  return null;
};
{ const tb = treeBaseSpot(); if (tb) SPOTS.treeBase = tb; }
// #437 `trailedge`: the woods trail spot, looking down at the tread and its edges in front of your feet
if (SPOTS.trailWoods) SPOTS.trailEdge = { ...SPOTS.trailWoods, name: 'Trail edge (looking down)', pitch: -0.62 };
// #423 The fire lookout: `tower` is where the hiking trail (walking in from the car) first sees the lookout's cab over the
// ground and the trunks; `towerbase` stands in front of the locked gate, back far enough to take in all four footings.
if (map.tower) {
  const T = map.tower, tw = T.world, gate = T.gate, ray = new THREE.Ray(), to = new THREE.Vector3(), eye = new THREE.Vector3();
  const cab = new THREE.Vector3(tw.x, tw.y + T.deckY + 1.5, tw.z);
  const tall = map.colliders.filter((b) => b.max.y - H((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2) > 2 && Math.hypot((b.min.x + b.max.x) / 2 - tw.x, (b.min.z + b.max.z) / 2 - tw.z) > 4);
  const sees = (x, z) => {
    eye.set(x, H(x, z) + 1.65, z); to.subVectors(cab, eye); const d = to.length(); to.normalize();
    for (let t = 4; t < d - 6; t += 3) { const px = eye.x + to.x * t, pz = eye.z + to.z * t; if (H(px, pz) + 0.5 > eye.y + to.y * t) return false; }   // the ground
    ray.set(eye, to);
    for (const b of tall) { const hit = ray.intersectBox(b, new THREE.Vector3()); if (hit && hit.distanceTo(eye) < d - 6) return false; }   // trunks, rocks
    return true;
  };
  const trail = map.trails[0], at = trail.find((p) => Math.hypot(p.x - tw.x, p.z - tw.z) < 190 && sees(p.x, p.z)) ?? trail.reduce((a, p) => (Math.hypot(p.x - tw.x, p.z - tw.z) < Math.hypot(a.x - tw.x, a.z - tw.z) ? p : a));
  SPOTS.tower = { name: 'Fire tower (first seen from the trail)', x: at.x, z: at.z, look: [tw.x, tw.z], pitch: Math.atan2(cab.y - (H(at.x, at.z) + 1.65), Math.hypot(tw.x - at.x, tw.z - at.z)) * 0.6, exact: true };
  const gx = tw.x + gate.x, gz = tw.z + gate.z;
  SPOTS.towerBase = { name: 'Fire tower gate', x: gx + 8.5, z: gz - 0.5, look: [tw.x + 1.5, tw.z + 1.5], pitch: 0.1, exact: true };
}
// #424 The trail marks: `forkpost` walks up trail 0 to the fork's marker post; `blaze` stands on the trail facing the
// first painted trunk past the lower campsite.
if (map.trailMarks) {
  const t0 = map.trails[0], back = (p, m) => { let i = t0.reduce((b, q, k) => (Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(t0[b].x - p.x, t0[b].z - p.z) ? k : b), 0), run = 0; while (i > 0 && run < m) { run += Math.hypot(t0[i].x - t0[i - 1].x, t0[i].z - t0[i - 1].z); i--; } return t0[i]; };
  const f = map.trailMarks.forks[0];
  if (f) { const a = back(f, 8); SPOTS.forkPost = { name: 'Trail fork marker post', x: a.x, z: a.z, look: [f.post.x, f.post.z], pitch: -0.12, exact: true }; }
  { const a = t0[0], b = t0.find((p) => Math.hypot(p.x - a.x, p.z - a.z) > 22) ?? t0[4]; SPOTS.trailStart = { name: 'Trail start (from the car)', x: a.x + (a.x - b.x) * 0.15, z: a.z + (a.z - b.z) * 0.15, look: [b.x, b.z], pitch: -0.12, exact: true }; }
  const lc = map.places.find((p) => p.id === 'lowerCamp') ?? t0[0];
  // the main trail's blazes are #431's (map.blazes.marks: { at, yaw }); the shore branch's are map.trailMarks.blazes
  const m431 = (map.blazes?.marks ?? []).filter((q) => !q.post).map((q) => ({ x: q.at.x, z: q.at.z, nx: Math.sin(q.yaw), nz: Math.cos(q.yaw) }));
  const b = m431.find((q) => Math.hypot(q.x - lc.x, q.z - lc.z) > 40 && q.z < lc.z) ?? m431[0] ?? map.trailMarks.blazes[0];
  // #463 the lit campfire: the lower campsite from the trail's way in, and from 80 m back along the trail (toward the car)
  // (the campsite from the trail side, 6 m off the fire, looking over it to the log seat and the tent; the far view from the
  // trail point 60-100 m off (straight line) with the clearest sight of the flames between the trunks, nearest 80 m)
  { const C = ORO_CAMPS.lower, F = C.fire, fy = H(F.x, F.z) + 0.6;
    SPOTS.campFire = { name: 'Campsite (fire lit)', x: F.x - C.m.x * 6, z: F.z - C.m.z * 6, look: [(F.x * 2 + C.tent.x) / 3, (F.z * 2 + C.tent.z) / 3], pitch: -0.16 };
    const blocked = (x, z) => { const ey = H(x, z) + 1.65, d = Math.hypot(F.x - x, F.z - z); let n = 0;
      for (let t = 2; t < d - 3; t += 0.5) { const k = t / d, px = x + (F.x - x) * k, pz = z + (F.z - z) * k, py = ey + (fy - ey) * k;
        if (H(px, pz) > py - 0.1 || map.colliders.some((b) => !b.step && py > b.min.y && py < b.max.y && px > b.min.x - 0.05 && px < b.max.x + 0.05 && pz > b.min.z - 0.05 && pz < b.max.z + 0.05)) n++; }
      return n; };
    let best = null;
    for (const T of map.trails) for (const q of T) { const d = Math.hypot(q.x - F.x, q.z - F.z); if (d < 60 || d > 100) continue;
      const sc = blocked(q.x, q.z) * 10 + Math.abs(d - 80) / 10; if (!best || sc < best.sc) best = { x: q.x, z: q.z, sc, d }; }
    const a = best ?? back(F, 80);
    SPOTS.campFire80 = { name: 'Campfire from the trail, 80 m', x: a.x, z: a.z, look: [F.x, F.z], pitch: Math.atan2(fy - (H(a.x, a.z) + 1.65), Math.hypot(F.x - a.x, F.z - a.z)), exact: true };
    G.gym463 = { far: best }; }
  if (b) { const a = back({ x: b.x + b.nx * 4, z: b.z + b.nz * 4 }, 5); SPOTS.blaze = { name: 'Blaze on a trunk', x: a.x, z: a.z, look: [b.x, b.z], pitch: -0.02, exact: true }; }
}
// #425 `gap`: the widest canopy gap in the woods (outside the meadow and the clearings), from 4 m in off its edge,
// looking across it.
if (map.gaps?.cells?.length) {
  const c = map.gaps.cells.reduce((a, b) => (b.d > a.d ? b : a)), a = 0.6;
  const r = Math.max(4, c.d - 4);
  SPOTS.bigGap = { name: 'Widest canopy gap', x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r, look: [c.x - Math.cos(a) * r, c.z - Math.sin(a) * r], pitch: -0.12 };
}
// #435 `Squirrel on trunk`: a squirrel perched at eye height on the trunk of the nearest maple, white pine or birch to
// the car (each press goes on to the next species; ?look=squirrel&sp=maple|whitePine|birch picks one), you standing
// 1.3 m off it, the climbers pinned so you can walk right up and round it.
const CLIMB_SP = ['maple', 'whitePine', 'birch'];
let climbI = 0;
function setPin(on) {
  WILD.pin = on;
  const b = document.getElementById('og-pin');
  if (b) { b.classList.toggle('on', on); b.textContent = `Wildlife: pin climbers: ${on ? 'on' : 'off'}`; }
}
function squirrelOnTrunk(sp, opts) {
  const q = new URLSearchParams(location.search), viaLook = q.get('look') === 'squirrel' && !sp;
  const want = sp ?? q.get('sp') ?? (viaLook ? 'maple' : CLIMB_SP[climbI++ % CLIMB_SP.length]);
  const o = opts ?? (viaLook ? { old: q.has('oldclimb'), orbit: q.get('orbit'), d: q.get('d') } : {});
  const sq = (map.wildlife?.critters ?? []).find((c) => c.kind === 'squirrel');
  const tr = sq && ORO.climbTrunk?.(want, map.exit.x, map.exit.z);
  if (!tr) return false;
  // stand on the open side: the bearing whose spot 1.3 m off the bark has no rock, trunk or wall and the flattest ground
  const b0 = tr.surf.at(1.5, 0), H0 = H(tr.x, tr.z);
  let best = null, bs = Infinity;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2, b = tr.surf.at(1.5, a), x = b.p.x + b.n.x * 1.3, z = b.p.z + b.n.z * 1.3;
    const hit = map.colliders.some((c) => !c.step && c.max.y > H(x, z) + 0.4 && x > c.min.x - 0.35 && x < c.max.x + 0.35 && z > c.min.z - 0.35 && z < c.max.z + 0.35);
    const score = (hit ? 100 : 0) + Math.abs(H(x, z) - H0) * 3 + Math.hypot(x - map.exit.x, z - map.exit.z) * 0.01;
    if (score < bs) { bs = score; best = { x, z, a }; }
  }
  sq.off = false;
  // &oldclimb (for the before stills): the old guess, a plain cylinder of 0.18 m + 1.2 cm per metre of height, 5 cm out
  const trunk = o.old ? { x: tr.x, z: tr.z, y: tr.y, r: 0.18 + tr.h * 0.012 + 0.05 + WILD.grip, h: tr.h } : tr;
  sq.home = { ...sq.home, x: best.x, z: best.z, trunk };
  setPin(true);
  sq.perchAt(1.5, best.x, best.z);
  // &orbit=deg &d=m (stills): stand round the trunk from it, d metres off the bark, still looking at it
  let st = best;
  if (o.orbit != null || o.d != null) {
    const b = tr.surf.at(1.5, best.a + (Number(o.orbit) || 0) * Math.PI / 180), d = Number(o.d) || 1.3;
    st = { x: b.p.x + b.n.x * d, z: b.p.z + b.n.z * d };
  }
  player.position.set(st.x, H(st.x, st.z), st.z); player.velocity.set(0, 0, 0);
  player.yaw = face(st.x, st.z, sq.o.position.x, sq.o.position.z);
  player.pitch = Math.atan2(sq.o.position.y - (H(st.x, st.z) + 1.65), Math.hypot(sq.o.position.x - st.x, sq.o.position.z - st.z));
  G.gym435 = { go: squirrelOnTrunk, sp: want, trunk: { x: tr.x, z: tr.z, key: tr.surf.key }, squirrel: sq, h: sq.h, b0 };
  return true;
}
G.gym435 = { go: squirrelOnTrunk };
SPOTS.squirrel = { name: 'Squirrel on trunk', x: map.exit.x, z: map.exit.z, look: [map.exit.x + 1, map.exit.z], go: () => squirrelOnTrunk() };
// #471 The lookout deck look spots (deckSpots.js): at the rail facing out each way, at 7:16 PM.
for (const D of DECK_SPOTS) SPOTS[D.id] = { name: D.name, heading: D.heading, go: () => {
  const d = map.tower?.ladderWorld?.deck ?? map.ladders?.[0]?.deck; if (!d) return;
  const q = deckPose(d, D.heading);
  player.position.set(q.x, q.y, q.z); player.velocity.set(0, 0, 0); player.yaw = q.yaw; player.pitch = q.pitch;
} };
export const LOOK_SPOTS = {
  gap: { id: 'bigGap', name: 'Widest canopy gap' },   // #425
  campfire: { id: 'campFire', name: 'Campsite (fire lit)', fire: true }, campfire80: { id: 'campFire80', name: 'Campfire from the trail, 80 m', fire: true },   // #463
  forkpost: { id: 'forkPost', name: 'Trail fork marker post' }, blaze: { id: 'blaze', name: 'Trail blaze' }, trailstart: { id: 'trailStart', name: 'Trail start (from the car)' },   // #424
  tower: { id: 'tower', name: 'Fire tower (from the trail)' }, towerbase: { id: 'towerBase', name: 'Fire tower gate' },   // #423
  treebase: { id: 'treeBase', name: 'Tree bases: pine and maple (#437)' }, trailedge: { id: 'trailEdge', name: 'Trail edge, looking down (#437)' },
  trailhead: { id: 'carView', name: 'Trailhead (car)' }, road: { id: 'road', name: 'Road behind the car (#436)' }, trail: { id: 'trailWoods', name: 'Trail (woods)' }, ridgegap: { id: 'ridgeGap', name: 'Middle ridge gap' },
  meadow: { id: 'cameraPost', name: 'Meadow (from the camera post)' }, overlook: { id: 'overlook', name: 'Lake overlook' },
  shore: { id: 'shore', name: 'Lake shore' }, glade: { id: 'clearing_glade', name: 'Glade (trail)' }, sedge: { id: 'clearing_sedge', name: 'Sedge meadow (creek mouth)' },
  squirrel: { id: 'squirrel', name: 'Squirrel on trunk (#435)' },
  ridgeopening: { id: 'clearing_ridge', name: 'Ridge opening' }, stream: { id: SPOTS.streamBank ? 'streamBank' : 'stream', name: 'Stream' }, den: { id: 'den', name: 'Den' },
  ...Object.fromEntries(DECK_SPOTS.map((D) => [D.key, { id: D.id, name: D.name, at: DECK_AT }])),   // #471
};
// #464 The evidence sampler: every kind of ground sign laid out in two rows on one ground (litter, needles or meadow),
// fresh in the near row (Gouger print pair, hair, droppings, scuff, grazed grass, and a deer's print) and old behind
// (the same five), seen from 2.4 m with the eyes on them. Signs are laid when you go there (and cleared when you go again).
{
  const tr = map.trails[0], at = (s) => pointAtArc(tr, s), nearConifer = (x, z) => map.conifers.some((c) => Math.hypot(c.x - x, c.z - z) < 3 + c.h * 0.12 + 1.5);
  const soft = (x, z, tall = false) => map.groundKind(x, z) === 'soil' && (tall || !(map.flora?.coverAt?.(x, z, 0.6) > 0.2)) && !map.colliders.some((b) => !b.step && b.max.y > H(x, z) + 0.3 && x > b.min.x - 0.8 && x < b.max.x + 0.8 && z > b.min.z - 0.8 && z < b.max.z + 0.8);
  // (tall: the meadow, where laying a sign tramples the grass round it anyway)
  const room = (x, z, ux, uz, tall = false) => [-1.6, 0, 1.6].every((l) => [-1, 0, 1].every((f) => soft(x - uz * l + ux * f, z + ux * l + uz * f, tall))) && soft(x - ux * 2.4, z - uz * 2.4, tall);
  const layoutAt = (x, z, ux, uz, name) => ({ name, x: x - ux * 2.4, z: z - uz * 2.4, look: [x, z], pitch: -0.62, exact: true, centre: { x, z, ux, uz } });
  // litter: just off the trail in the deep woods (the trail look spot's stretch), clear of needle carpets and tall cover
  for (let s = 175; s < 700 && !SPOTS.samplerLitter; s += 6) {
    const a = at(s), b = at(s + 2), d = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / d, nz = (b.x - a.x) / d;
    for (const side of [1, -1]) {
      const x = a.x + nx * side * 4.5, z = a.z + nz * side * 4.5;
      if (!nearConifer(x, z) && room(x, z, nx * side, nz * side)) { SPOTS.samplerLitter = layoutAt(x, z, nx * side, nz * side, 'Evidence sampler (leaf litter)'); break; }
    }
  }
  // needles: on the carpet under a big pine or hemlock near the trail, looking toward its trunk
  const t0 = tr[Math.floor(tr.length * 0.3)] ?? tr[0];
  for (const c of [...map.conifers].filter((c) => c.h > 9).sort((a, b) => Math.hypot(a.x - t0.x, a.z - t0.z) - Math.hypot(b.x - t0.x, b.z - t0.z)).slice(0, 80)) {
    let hit = null;
    for (let k = 0; k < 8 && !hit; k++) { const ux = Math.cos(k * Math.PI / 4), uz = Math.sin(k * Math.PI / 4), x = c.x + ux * 2.6, z = c.z + uz * 2.6; if (room(x, z, -ux, -uz)) hit = layoutAt(x, z, -ux, -uz, 'Evidence sampler (pine needles)'); }
    if (hit) { SPOTS.samplerNeedles = hit; break; }
  }
  // meadow: in the feeding meadow, looking across it
  { const M = L.meadow; for (let r = 0; r < 20 && !SPOTS.samplerMeadow; r += 2) for (let k = 0; k < 8; k++) { const x = M.x + Math.cos(k) * r, z = M.z + Math.sin(k) * r; if (room(x, z, 1, 0, true)) { SPOTS.samplerMeadow = layoutAt(x, z, 1, 0, 'Evidence sampler (meadow)'); break; } } }
  const FP = gouger?.profile.clues.footprint ?? { length: 0.2, width: 0.13, uneven: 0.6, pair: true };
  const ROW = [
    ['footprint', { ...FP, pair: true, up: 1 }], ['hair', { size: 1 }], ['scat', { size: 1 }], ['scuff', { pebble: true }], ['grazed', { radius: 0.3 }], ['deerTrack', { pair: true, scale: 1.2 }, 'deer'],
  ];
  let laid = [];
  G.gymSampler = (id) => {
    for (const c of laid) G.clues.remove(c);
    laid = [];
    const sp = SPOTS[id]?.centre; if (!sp) return [];
    const { x, z, ux, uz } = sp, heading = Math.atan2(-ux, -uz);   // the prints' toes point away from you (local -z forward)
    ROW.forEach(([type, data, who], i) => for0(type, data, who, i - 2.5, -0.5, false));
    ROW.slice(0, 5).forEach(([type, data, who], i) => for0(type, data, who, i - 2, 0.6, true));
    function for0(type, data, who, l, f, old) {
      const px = x - uz * l * 0.46 + ux * f, pz = z + ux * l * 0.46 + uz * f;
      laid.push(G.clues.spawn(type, { cryptidId: who ?? 'sampler', position: { x: px, y: 0, z: pz }, rotationY: heading, data: { ...data, old }, lifetime: 1e9 }));
    }
    return laid;
  };
  for (const [k, id] of [['sampler', 'samplerLitter'], ['samplerneedles', 'samplerNeedles'], ['samplermeadow', 'samplerMeadow']]) if (SPOTS[id]) LOOK_SPOTS[k] = { id, name: SPOTS[id].name, sampler: true };
}
const LOOK_TIME = { day: 15 * 60 + 30, dusk: 19 * 60 + 15 };   // dusk: the sunset light (#441 7:15 PM on #438's light)
// #415 &t=HH:MM holds any time of day (18:00 golden hour, 19:00, 19:40 last light, 20:15 just after dark), on a look spot or anywhere.
const parseT = (v) => { const m = /^(\d{1,2}):?(\d{2})$/.exec(v ?? ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const LOOK_T = parseT(new URLSearchParams(location.search).get('t'));
const PERF_ON = new URLSearchParams(location.search).has('perf');   // #428 the budget line and the flythrough
/** Hold the trip clock at a time of day (minutes since midnight). */
function holdClock(min) {
  const C = hunt.clockCfg; clock.scale = 0;
  G.daylight?.snap?.();   // #453 a jump in the clock takes its light at once (the light only eases while the clock runs)
  hunt.elapsed = elapsedAt(min, C);   // #441 on the clock's pace
}
// #427 The lake bed just past the weed line, under the water, looking out over the drop-off into deeper water. The look
// holds you there (eyes 0.9 m over the bed, breath topped up) until you move or press Space or C; then you swim as usual.
{
  const S = L.shore, lk = map.lake, d = Math.hypot(lk.x - S.x, lk.z - S.z), ux = (lk.x - S.x) / d, uz = (lk.z - S.z) / d;
  let m = 4; while (m < 60 && (map.waterAt(S.x + ux * m, S.z + uz * m)?.depth ?? 0) < 2.6) m += 0.5;
  const x = S.x + ux * (m + 2), z = S.z + uz * (m + 2);
  SPOTS.lakebed = { name: 'Lake bed (past the weed line)', x, z, look: [x + ux * 12, z + uz * 12], pitch: -0.14, exact: true, under: 0.9 };
  LOOK_SPOTS.lakebed = { id: 'lakebed', name: 'Lake bed (under the water)' };
}
let lakeHold = null;
/** #427 Hold the camera under the water over the bed (on), or let go (off). */
G.gymLakebedHold = (on, over = 0.9) => {
  const a = G.lake?.aquatic; if (!a) return false;
  if (lakeHold) { a.update = lakeHold.update; removeEventListener('keydown', lakeHold.key); lakeHold = null; }
  if (!on) return true;
  const update = a.update;
  const key = (e) => { if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyC', 'ControlLeft'].includes(e.code)) G.gymLakebedHold(false); };
  lakeHold = { update, key };
  a.update = function () {
    const p = player.position, w = map.waterAt(p.x, p.z);
    if (!w) return update.apply(this, arguments);
    p.y = map.floorAt(p.x, p.z); player.velocity.set(0, 0, 0);
    this.breath = 100; this.sink = Math.max(0, 0.3 - (H(p.x, p.z) + over - w.surface));
    this.setEye(this.eye); this.set('under', 'look');
  };
  addEventListener('keydown', key);
  return true;
};
// #463 light the lower campsite's fire and hold it lit (the gym only: how long a fire burns is the game's rule)
function lightCampFire() {
  const cs = G.campSite, F = ORO_CAMPS.lower.fire; if (!cs) return null;
  const ring = cs.rings.reduce((b, r) => (Math.hypot(r.x - F.x, r.z - F.z) < Math.hypot(b.x - F.x, b.z - F.z) ? r : b), cs.rings[0]);
  if (!ring) return null;
  ring.lit = true; ring.left = 1e9; ring.fire.group.visible = true;
  return ring;
}
G.gymLightFire = lightCampFire;
function goLook(spot, { dusk = new URLSearchParams(location.search).has('dusk'), t = LOOK_T } = {}) {
  const L0 = LOOK_SPOTS[spot]; if (!L0 || !SPOTS[L0.id]) return false;
  if (L0.fire) lightCampFire();
  holdClock(L0.at ?? t ?? (L0.fire ? 20 * 60 + 15 : dusk ? LOOK_TIME.dusk : LOOK_TIME.day));   // #471 a spot with its own time keeps it   // #463 the fire spots open at night
  G.gymLakebedHold?.(false);
  teleport(L0.id); player.velocity.set(0, 0, 0);
  if (L0.sampler) G.gymSampler(L0.id);   // #464
  if (SPOTS[L0.id].under) G.gymLakebedHold(true, SPOTS[L0.id].under);
  G.gymLook = spot;
  return true;
}
{
  const want = (new URLSearchParams(location.search).get('look') ?? '').toLowerCase();
  if (LOOK_SPOTS[want]) {
    goLook(want); setTimeout(() => goLook(want), 60);
    document.getElementById('overlay')?.addEventListener('click', () => setTimeout(() => goLook(want), 120), { once: true });
  }
}
if (LOOK_T != null && !LOOK_SPOTS[(new URLSearchParams(location.search).get('look') ?? '').toLowerCase()]) { holdClock(LOOK_T); setTimeout(() => holdClock(LOOK_T), 60); }
G.gym361 = { LOOK_SPOTS, goLook, holdClock, LOOK_TIME, parseT };
// #443 Stalk now: the light failing (7:05 PM if it's earlier) and the Gouger awake 38 m behind you, out of sight, so it
// takes up shadowing you; walk on without looking back and listen. It only stalks 75 m or more from the car.
function stalkNow() {
  if ((hunt.clockMinutes ?? 0) < 19 * 60 + 5) holdClock(19 * 60 + 5);
  const bx = player.position.x + Math.sin(player.yaw) * 38, bz = player.position.z + Math.cos(player.yaw) * 38;
  const s = gouger.agent.grid.sample?.(bx, bz, 10) ?? { x: bx, z: bz };
  G.gymGouger.at(s.x, s.z);
  gouger.brain?.reset?.();
  const d = Math.hypot(player.position.x - G.HUNT.exit.x, player.position.z - G.HUNT.exit.z);
  if (d < 75) G.captions?.say(`Too near the car to be stalked (${d.toFixed(0)} m): go 75 m or more into the woods.`, null, 4);
}
G.gym443 = { stalkNow };
// #372 The gouger reveal (look critic, round 5: the in-game reveal was a 30 px smear in the reeds). The open slope
// near the meadow's ridge that best fits: 25-35 degrees (gradient 0.47-0.72), an even plane, no trunk or rock within
// 3.5 m, a clear 6 m downhill sightline, and sky (not more hillside) behind the beast as seen from there, so it reads
// dark against the lit sky. The gouger stands on it along the contour, short (left) legs uphill; the tall cover
// within 3 m is trampled; a lantern post (the yard light's kit: pole, sodium head, hard banded cone, ringed pool)
// stands uphill to one side with its pool at the beast's feet, lit at dusk and night; you stand 6 m downhill.
const REVEAL = (() => {
  const C = map.colliders, M = L.meadow;
  const grad = (x, z) => { const gx = (H(x + 1, z) - H(x - 1, z)) / 2, gz = (H(x, z + 1) - H(x, z - 1)) / 2; return { gx, gz, s: Math.hypot(gx, gz) }; };
  const open = (x, z, r) => !C.some((b) => !b.step && b.max.y > H(x, z) + 1.0 && x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r);
  let best = null;
  for (let dx = -170; dx <= 170; dx += 3) for (let dz = -170; dz <= 170; dz += 3) {
    const x = M.x + dx, z = M.z + dz, G = grad(x, z);
    if (G.s < 0.47 || G.s > 0.72 || !open(x, z, 3.5)) continue;
    if ([[2, 0], [-2, 0], [0, 2], [0, -2]].some(([ox, oz]) => Math.abs(grad(x + ox, z + oz).s - G.s) > 0.12)) continue;
    // #374 you stand 6 m along the contour in front of it (it faces you), so the slope tilts across the frame
    const ux = G.gx / G.s, uz = G.gz / G.s, vx = -uz, vz = ux, cx = x + vx * 6, cz = z + vz * 6;
    if (Math.abs(H(cx, cz) - H(x, z)) > 0.6) continue;   // the contour holds: you stand on the same flank
    if (!open(cx, cz, 1.5) || [1, 2, 3, 4, 5].some((t) => !open(x + vx * t, z + vz * t, 0.6))) continue;
    // trees in the frame: trunks within 5 m of the sightline, from the camera to 25 m past the beast (open sky over it)
    let trees = 0;
    for (const b of C) {
      if (b.step || b.max.y < H((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2) + 3) continue;
      const bx = (b.min.x + b.max.x) / 2 - cx, bz = (b.min.z + b.max.z) / 2 - cz, along = -(bx * vx + bz * vz), side = Math.abs(bx * vz - bz * vx);
      if (along > -1 && along < 31 && side < 5 + Math.max(0, along - 6) * 0.35) trees++;
    }
    const ey = H(cx, cz) + 1.65, k = (H(x, z) + 1.1 - ey) / 6;
    let over = -1e9; for (let t = 7; t < 80; t += 2) over = Math.max(over, H(cx - vx * t, cz - vz * t) - (ey + k * t));
    const score = Math.max(0, over) * 2 + trees * 1.5 + Math.abs(G.s - 0.55) * 4 + Math.hypot(dx, dz) * 0.002;
    if (!best || score < best.score) best = { x, z, ux, uz, vx, vz, s: G.s, gx: G.gx, gz: G.gz, score, skyBehind: over <= 0, trees };
  }
  return best;
})();
let revealLamp = null;
function gougerReveal({ dusk = true, dist = 6 } = {}) {
  const R = REVEAL; if (!R || !gouger) return null;
  holdClock(dusk ? 18 * 60 + 30 : LOOK_TIME.day);
  G.gymGouger.at(R.x, R.z);
  const heading = Math.atan2(R.gz, -R.gx);   // its short (left) legs uphill: so it faces (vx, vz), along the contour toward you (#374)
  gouger.agent.heading = heading; gouger.mesh.rotation.y = heading;
  // the cover (meadow grass, saplings, shrubs, ferns, snags; not rocks) cleared 4 m round it and 1.5 m either side of
  // your sightline (hidden, not trampled: a trampled clump lies as a straw disc)
  const near = (x, z) => {
    if (Math.hypot(x - R.x, z - R.z) < 4) return true;
    const px = x - (R.x + R.vx * dist), pz = z - (R.z + R.vz * dist), along = -(px * R.vx + pz * R.vz);
    return along > -0.5 && along < dist && Math.abs(px * R.vz - pz * R.vx) < 1.5;
  };
  const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  G.scene.traverse((o) => {
    if (!o.isInstancedMesh || /slab|cobble|erratic|riverStone|rock|boulder|stone/i.test(o.name)) return;
    let n = 0;
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); v.setFromMatrixPosition(m4); if (near(v.x, v.z)) { o.setMatrixAt(i, zero); n++; } }
    if (n) o.instanceMatrix.needsUpdate = true;
  });
  const sx = R.vx, sz = R.vz;   // along the contour, toward you
  if (!revealLamp) {
    // #374 (critic: the lamp-facing flank was hidden) the post stands downhill and on your side, so the sodium head
    // lights the long-legged flank and the face you see, its cone falls in frame, and the pool is at its feet
    const px = R.x - R.ux * 2.4 + sx * 1.6, pz = R.z - R.uz * 2.4 + sz * 1.6;
    revealLamp = addYardLight(G.scene, map.colliders, H, { x: px, z: pz, toward: { x: R.x, z: R.z }, height: 3.2, radius: 3 });
    revealLamp.group.name = 'gouger-reveal-lantern';
  }
  revealLamp.setNight(dusk ? 1 : 0);
  for (const o of [revealLamp.pool, revealLamp.cone]) o.visible = dusk;   // #374 by day no pool and no cone at all
  const cx = R.x + R.vx * dist, cz = R.z + R.vz * dist;
  player.position.set(cx, H(cx, cz), cz); player.velocity.set(0, 0, 0);
  player.yaw = face(cx, cz, R.x, R.z);
  player.pitch = Math.atan2(H(R.x, R.z) + 0.55 - (H(cx, cz) + 1.65), dist);
  return { ...R, heading };
}
G.gymReveal = { spot: REVEAL, go: gougerReveal, get lamp() { return revealLamp; } };
{
  const q = new URLSearchParams(location.search);
  if (q.has('reveal')) {
    const go = () => gougerReveal({ dusk: !q.has('day') });
    setTimeout(go, 60);
    document.getElementById('overlay')?.addEventListener('click', () => setTimeout(go, 120), { once: true });
  }
}
// #425 &gaps: the open-gap debug view. Gap cells (where the canopy opens 8 m or more) still bare of any plant are tinted
// red, the filled ones faintly green, and the camera hangs 70 m over the player looking straight down (G toggles it
// back to your own eyes; walk to pan). &nofill builds the level without the gap fill, for the before view.
{
  const q = new URLSearchParams(location.search), gp = map.gaps;
  if (q.has('gaps') && gp) {
    const grp = new THREE.Group(); grp.name = 'gap-overlay';
    const quad = new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2), m4 = new THREE.Matrix4();
    const bareSet = new Set(gp.bare);
    for (const [list, color, op] of [[gp.bare, 0xe0302a, 0.7], [gp.cells.filter((c) => !bareSet.has(c)), 0x40c060, 0.28]]) {
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(quad, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, fog: false }), list.length);
      list.forEach((c, i) => im.setMatrixAt(i, m4.makeTranslation(c.x, map.heightAt(c.x, c.z) + 0.35, c.z)));
      im.renderOrder = 5; im.frustumCulled = false; grp.add(im);
    }
    G.scene.add(grp);
    let top = !q.has('eyes');
    const cam = G.camera, saved = { fog: null };
    G.scene.onBeforeRender = (r, sc, c) => {
      if (!top || c !== cam) return;
      cam.position.set(player.position.x, map.heightAt(player.position.x, player.position.z) + 70, player.position.z);
      cam.rotation.set(-Math.PI / 2, 0, 0); cam.updateMatrixWorld(true);
      saved.fog = sc.fog; sc.fog = null;
      saved.kids = cam.children.filter((k) => k.visible); saved.kids.forEach((k) => { k.visible = false; });   // the hands
    };
    G.scene.onAfterRender = (r, sc) => { if (saved.fog) { sc.fog = saved.fog; saved.fog = null; } if (saved.kids) { saved.kids.forEach((k) => { k.visible = true; }); saved.kids = null; } };
    G.kitCull?.setEnabled?.(false);
    addEventListener('keydown', (e) => { if (e.code === 'KeyG') { top = !top; G.kitCull?.setEnabled?.(!top); } });
    G.gym425 = { cells: gp.cells.length, bare: gp.bare.length, filled: gp.filled, get top() { return top; }, set top(v) { top = v; } };
  }
}
// ---- panel -----------------------------------------------------------------------------------------------------
const css = `#oro-gym { position: fixed; top: 0; right: 0; bottom: 0; width: 300px; z-index: 30; overflow-y: auto; box-sizing: border-box; padding: 8px 10px;
  background: #0c0b1ee8; color: #e0dcd0; font: 12px/1.45 monospace; border-left: 1px solid #f0b040; }
#oro-gym h3 { margin: 10px 0 4px; color: #f0b040; font-size: 12px; letter-spacing: 1px; }
#oro-gym .ro { display: grid; grid-template-columns: 120px 1fr; gap: 0 6px; }
#oro-gym .ro b { color: #fff2c0; font-weight: 400; }
#oro-gym .ro .warn { color: #ff8a70; }
#oro-gym label { display: grid; grid-template-columns: 1fr 52px; gap: 0 6px; align-items: center; margin: 2px 0; }
#oro-gym label input { grid-column: 1 / -1; width: 100%; }
#oro-gym label span:last-of-type { text-align: right; color: #fff2c0; }
#oro-gym button { margin: 2px 2px 2px 0; padding: 2px 6px; font: 12px monospace; background: #1f3590; color: #e0dcd0; border: 1px solid #5a5ab0; cursor: pointer; }
#oro-gym button.on { background: #f0b040; color: #3a2814; border-color: #8a6010; }
#oro-gym .hint { color: #c8c4e8; font-size: 11px; }`;
document.head.append(Object.assign(document.createElement('style'), { textContent: css }));
const panel = Object.assign(document.createElement('div'), { id: 'oro-gym' });
// #377 sprint room: 'Sprint drain' scales the flat-ground sprint cost (0.625 = a bar lasts 1.6× the old 6 s); 'Fatigue while
// draining' is how many times the walking rate fatigue builds at while stamina is draining (sprint, uphill, wading).
const sprintLasts = { get v() { return 1 / PLAYER.sprintDrainMul; }, set v(x) { PLAYER.sprintDrainMul = 1 / x; } };
const SLIDERS = [
  ['Critter density (#410, #420: share of squirrels, birds and deer out; 0 = none)', WOODS, 'density', 0, 1, 0.05],
  ['Sprint bar lasts (× the old 6 s)', sprintLasts, 'v', 0.5, 3, 0.05],
  ['Fatigue while draining (× walking)', FATIGUE, 'drainMul', 1, 6, 0.1],
  ['Fatigue from fear (/s at full fear, #482)', FATIGUE, 'fear', 0, 0.2, 0.01],
  ['Fatigue extra cap (/s, fear + exertion, #482)', FATIGUE, 'extraCap', 0.02, 0.5, 0.01],
  ['Uphill drain (stamina/s per grade)', SLOPE, 'uphillDrain', 0, 0.5, 0.01],
  ['Min slope speed', SLOPE, 'minSpeed', 0.2, 1, 0.01],
  ['Thirst drain (per s)', HYDRATION, 'baseDrain', 0, 0.5, 0.005],
  ['Thirst rate (× this trip, #395)', survival.hydration, 'drainMul', 0, 6, 0.1],
  ['Thirst sprint multiplier', survival.hydration, 'sprintMul', 1, 8, 0.1],
  ['Thirst climbing multiplier (#395)', survival.hydration, 'climbMul', 1, 6, 0.1],
  ['Illness chance per drink of untreated water (#395)', HYDRATION.illness, 'chance', 0, 1, 0.05],
  ['Upset stomach starts after (game min, +0-2)', HYDRATION.illness, 'delayMin', 0, 10, 0.5],   // #407
  ['Upset stomach lasts (game min)', HYDRATION.illness, 'lastsMin', 1, 60, 1],   // #407
  ['Injury: steep threshold', TERRAIN_INJURY, 'steep', 0.1, 0.9, 0.01],
  ['Injury: warning before sprain (s)', TERRAIN_INJURY, 'firstAfter', 0, 6, 0.1],
  ...(gouger ? [['Gouger contour speed (m/s)', gouger.profile, 'roamSpeed', 0.2, 4, 0.1], ['Gouger startle distance (m)', gouger.profile.stalk, 'startle', 2, 30, 0.5],
    // #345 stealth: crouch hearing (x the walking range on top of the quieter crouch gait), the crouched freeze, personal space
    ['Gouger crouch hearing multiplier', gouger.perception.cfg, 'crouchHearing', 0, 2, 0.05],
    ['Gouger freeze time, crouched (s)', gouger.profile.stalk, 'holdStareCrouched', 0, 30, 0.5],
    ['Gouger personal space (m)', gouger.profile, 'personalSpace', 0, 15, 0.5]] : []),
];
// #343 sign density: what the Gouger drops as it walks (new sign only; F9 or 'Reroll leads' to re-lay its trail).
const C343 = gouger?.profile.clues;
const every = (spec) => ({ get v() { return (spec.every[0] + spec.every[1]) / 2; }, set v(x) { spec.every = [x * 0.87, x * 1.13]; } });
const life = { get v() { return C343.life / 60; }, set v(x) { C343.life = x * 60; } };
const SIGN_SLIDERS = C343 ? [
  ['Sign rate (× #347 spacing; 0.5 = half)', C343, 'signRate', 0.1, 2, 0.05],   // #378 every gap ÷ this (F9 / Reroll leads re-lays)
  ['Print visibility (dim → bright)', C343.footprint, 'visibility', 0, 1, 0.05],   // #347 recolours the prints already down
  ['Print pair every (m)', C343.footprint, 'stride', 0.4, 4, 0.05],
  ['Uphill print length (×)', C343.footprint, 'uneven', 0.3, 1, 0.01],
  ['Hair tuft every (m)', every(C343.hair), 'v', 4, 60, 1],
  ['Droppings every (m)', every(C343.scat), 'v', 8, 120, 1],
  ['Grazes after standing (s)', C343.graze, 'still', 0.5, 10, 0.1],
  ['Sign lasts (min)', life, 'v', 1, 40, 0.5],
] : [];
SLIDERS.push(...SIGN_SLIDERS);
// #344 the predictive cone (applies to the next sign you read).
const CONE_SLIDERS = [
  ['Cone length (m)', READING, 'coneLength', 8, 50, 1],
  ['Cone far width (m)', READING, 'endWidth', 2, 25, 0.5],
  ['Cone bend (rad/m)', READING, 'bend', 0, 0.8, 0.01],
  ['Full bend at slope', READING, 'fullBendSlope', 0.03, 0.5, 0.01],
];
SLIDERS.push(...CONE_SLIDERS);
// #348 jump & falls
const JUMP_SLIDERS = [
  ['Jump height (m)', JUMP, 'height', 0.3, 2.5, 0.05],
  ['Jump distance, walking (m)', JUMP, 'distance', 0, 6, 0.1],
  ['Jump distance, sprinting (m)', JUMP, 'sprintDistance', 0, 8, 0.1],
  ['Jump stamina cost', JUMP, 'stamina', 0, 0.5, 0.01],
  ['Fall: stumble above (m)', FALLS, 'stumble', 0.5, 10, 0.1],
  ['Fall: sprain above (m)', FALLS, 'sprain', 1, 15, 0.1],
  ['Fall: bad fall above (m)', FALLS, 'bad', 2, 25, 0.1],
];
SLIDERS.push(...JUMP_SLIDERS);
// #351 scrambling
const CLIMB_SLIDERS = [
  ['Climb time, 3 m (s)', SCRAMBLE, 'climbTime', 0.5, 3, 0.05],
  ['Climb stamina cost, 3 m', SCRAMBLE, 'staminaCost', 0, 1, 0.01],
  ['Slip below stamina', SCRAMBLE, 'slipBelow', 0, 1, 0.01],
  ['Max climb height (m)', SCRAMBLE, 'maxHeight', 1, 6, 0.1],
];
const CLIMB0 = SLIDERS.length;
SLIDERS.push(...CLIMB_SLIDERS);
// #396 fatigue at its limit: set it (95 = one hard uphill sprint from spent), and tune rest and coffee.
const FAT_SLIDERS = [
  ['Fatigue (set)', survival.fatigue, 'value', 0, 100, 1],
  ['Rest: clock speed while sitting (×)', EXHAUST.rest, 'speed', 1, 40, 1],
  ['Rest: a full sit burns (game min)', EXHAUST.rest, 'gameMinutes', 2, 60, 1],   // #407
  ['Coffee count (in the pack)', G.exhaustion ?? { coffee: 0 }, 'coffee', 0, 10, 1],   // #407
  ['Coffee: fatigue off', EXHAUST.coffee, 'drop', 5, 70, 1],
  ['Coffee: crash after (game min)', EXHAUST.coffee, 'crashAfterMin', 1, 60, 1],   // #407
  ['Coffee: thirst it brings back', EXHAUST.coffee, 'water', 0, 40, 1],
  ['Coffee: crash after', EXHAUST.coffee, 'crash', 0, 40, 1],
  ['Spent: walking pace (×)', EXHAUST, 'spentWalk', 0.3, 1, 0.01],
  ['Spent: ankle chance on rock (per s)', EXHAUST, 'rockSprain', 0, 0.5, 0.01],
];
const FAT0 = SLIDERS.length;
SLIDERS.push(...FAT_SLIDERS);
panel.innerHTML = `<b style="color:#f0b040">ORO-MEDONTE GYM</b> <span class="hint">· #340 #343 #344 #345 #347 #348 #351 #356 #357 · F1 panel · F9 reset · H drive out (at the car) · Ctrl crouch (hold at a ledge: climb down) · Q drink · Z eat · X first aid · Space jump / climb · hold Space into a waist-high rock: mantle</span>
<h3>LIVE</h3><div class="ro" id="og-ro"></div>
<h3>LOOK SPOTS (#361)</h3><select id="og-look"><option value="">Look spots…</option>${Object.entries(LOOK_SPOTS).sort(([, a], [, b]) => a.name.localeCompare(b.name)).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('')}</select> <label style="display:inline"><input type="checkbox" id="og-dusk"> dusk (7 PM)</label>
<div class="hint">Day spots hold 3:30 PM. F1 hides / shows this panel. H at the car drives out.</div>
<h3>WILDLIFE (#435)</h3><button data-tp="squirrel">Squirrel on trunk</button><button id="og-pin">Wildlife: pin climbers: off</button><span class="hint"> each press: maple, pine, birch</span>
<h3>FRAME RATE (#420)</h3><button id="og-cull" class="on">Draw near only: on</button><span class="hint"> compare with off; critter density is the first slider</span>
<h3>TELEPORT</h3>${Object.entries(SPOTS).sort(([, a], [, b]) => a.name.localeCompare(b.name)).map(([id, s]) => `<button data-tp="${id}">${s.name}</button>`).join('')}
<h3>GOUGER</h3><button id="og-startle">Startle Gouger</button><button id="og-gmeadow">Gouger to meadow</button><button id="og-gnear">Gouger 15 m ahead (#422)</button><button id="og-gnear7">Gouger 7 m ahead</button><button id="og-reveal">Gouger reveal (dusk)</button><button id="og-reveal-day">Gouger reveal (day)</button><button id="og-stalk">Stalk now (#443)</button>
<h3>SIGN TRAIL (#343)</h3><button id="og-route">Show true route</button><button id="og-reroll">Reroll lead signs</button><button id="og-lead">Go to next lead</button><button id="og-leadspots">Show lead spots</button><button id="og-onrock">Prints on rock</button>
<div class="hint">Blue rings: the 3 lead signs on the hiking trail. Yellow line: where it really walked. Orange line: its game paths (posts: boulder steps, blue = scramble).</div>
<h3>TRACK READING (#344, #356, #487)</h3><button id="og-fit">Heading vs true route</button><button id="og-rims" class="on">Sign rims: on</button>
<div class="hint">Unread signs carry a soft pale rim within ~8 m (deer prints a blue one). E on a sign: a heading arc at the top of the screen shows roughly the way it went (no cone on the ground). This shows the real route beside it and how much of its next stretch the heading's wedge holds.</div>
<h3>BAIT (#356)</h3><button id="og-baitg">Gouger 50 m behind me</button>
<div class="hint">G drops bait. Walk ~20 m off and wait: out of sight you hear it taken, and the spot becomes a torn-up sign with fresh prints leading off.</div>
<h3>JUMP &amp; FALLS (#348)</h3><button data-drop="2">Drop test ledge 2 m</button><button data-drop="4">4 m</button><button data-drop="8">8 m</button><button id="og-hop">Rock hop (1 m step, 2 m gap)</button>
<div class="ro" id="og-fall"></div>
<div class="hint">Space jump (sprint for distance), Ctrl mid-jump cancels it. Walk off a ledge's yellow edge. The grey boxes are beside the car park.</div>
<h3>CLIMB (#351)</h3><button data-tp="wall">Scramble wall</button><button id="og-tired">Tire me out</button>
<div class="hint">Face a marked rock (light stone, dark notches) holding W and press Space or E. Under the slip threshold you can come off part way. Tire me out: stamina to 10%.</div>
${CLIMB_SLIDERS.map((_, j) => `<label><span>${SLIDERS[CLIMB0 + j][0]}</span><span id="og-v${CLIMB0 + j}"></span><input type="range" min="${SLIDERS[CLIMB0 + j][3]}" max="${SLIDERS[CLIMB0 + j][4]}" step="${SLIDERS[CLIMB0 + j][5]}" value="${SLIDERS[CLIMB0 + j][1][SLIDERS[CLIMB0 + j][2]]}" data-i="${CLIMB0 + j}"></label>`).join('')}
<h3>WATER (#395)</h3><button data-tp="stream">Stream</button><button data-tp="shore">Lake shore</button><button data-tp="cabin">Ranger cabin</button><button id="og-dry">Empty my water</button><button data-thirst="30">Start thirsty (30)</button><button data-thirst="80">Thirst 80</button><button id="og-cure">Cure illness</button>
<button id="og-canteen">Empty canteen</button><button id="og-bottle">Bottle 1 L</button>
<div class="hint">#406 Q always drinks what you carry (bottle, then canteen), even in the water. Crouch (or stand in it) and look at the water within ~2 m: E fills the canteen (untreated), crouch + hold Q cups your hands: 3-4 quick swallows, untreated. A while later you may get cramps (Ill: untreated water). The gym starts you with an empty canteen.</div>
<h3>FATIGUE (#396)</h3><button data-fat="95">Fatigue 95</button><button data-fat="100">Spent (100)</button><button data-fat="30">Reset (30)</button><button id="og-coffee">+2 coffee</button>
<div class="hint">Set 95 and sprint uphill until spent. Hold N standing still (out of the water) to sit and rest: watch the clock jump. 3 drinks a coffee.</div>
${FAT_SLIDERS.map((_, j) => `<label><span>${SLIDERS[FAT0 + j][0]}</span><span id="og-v${FAT0 + j}"></span><input type="range" min="${SLIDERS[FAT0 + j][3]}" max="${SLIDERS[FAT0 + j][4]}" step="${SLIDERS[FAT0 + j][5]}" value="${SLIDERS[FAT0 + j][1][SLIDERS[FAT0 + j][2]]}" data-i="${FAT0 + j}"></label>`).join('')}
<h3>DUSK CLOCK &amp; LIGHT (#453)</h3>${[[0, 'Paused'], [1, '1×'], [10, '10×'], [60, '60×']].map(([v, n]) => `<button data-clock="${v}">${n}</button>`).join('')}<button id="og-timelapse">Sunset timelapse</button><button data-playdusk="10">Play dusk 10×</button><button data-playdusk="30">Play dusk 30×</button><button id="og-real">Real speed: off</button>
<label><span>Clock speed (#441, × play speed)</span><span id="og-speed"></span><input type="range" id="og-clockspeed" min="0" max="60" step="0.5" value="0"></label>
<label><span>Time of day (#441: real minutes into the trip)</span><span id="og-tod"></span><input type="range" id="og-time" min="0" max="${hunt.clockCfg.seconds}" step="5" value="0"></label>
<div class="hint">#441 Clock speed runs the trip clock (× play speed); the time slider is the trip's real minutes (drag through the whole trip, pauses the clock). #457 Dusk holds for the first 3 real minutes (5:30-5:31 PM), then the clock runs so the light falls evenly: sunset light 7:15 (6.3 min), last light 7:45 (8.7 min), night 8:15 PM (10.5 min), deep night 8:55 (12 min). Shadows creep (re-aimed in tiny steps at most 4 times a second) rather than jump. The Sun rows: the sun's path (#438) and how far it actually moved in the last real minute. #438 Sunset timelapse: 5:30 → 9 PM. F4 shows the Gouger's state.</div>
<div class="ro" id="og-sun"></div>
<div class="hint">#453 Drag the time, then Real speed (the game's own 1× pace) and watch the shadows: while the sun casts them its direction should turn under 1° per real minute (the light's colour, haze and brightness carry the evening), and every light value eases over a few seconds.</div>
<h3>TUNING</h3>${SLIDERS.slice(0, CLIMB0).map(([n, o, k, a, b, st], i) => `<label><span>${n}</span><span id="og-v${i}"></span><input type="range" min="${a}" max="${b}" step="${st}" value="${o[k]}" data-i="${i}"></label>`).join('')}
<div class="hint">Esc frees the mouse for the panel; click the view to play again. Stream: look at the water and press E to fill the canteen.</div>`;
document.body.append(panel);
// #473 the FOREST LOD section (tree LOD distances, tier tint, draw calls and frame time, the four deck views)
buildForestLodPanel(G, panel, { goDeck: ([, ox, oz, yaw]) => {
  const d = G.map.tower?.ladderWorld?.deck; if (!d) return;
  const p = G.player; p.position.set(d.x + ox * (d.half - 0.5), d.y, d.z + oz * (d.half - 0.5)); p.velocity.set(0, 0, 0); p.yaw = yaw; p.pitch = -0.1;
} });
// #361 F1 toggles the panel (#405: was H, which ate Drive home; H drives out as in the game); with ?look= it starts hidden.
if (LOOK_SPOTS[(new URLSearchParams(location.search).get('look') ?? '').toLowerCase()]) panel.style.display = 'none';
addEventListener('keydown', (e) => { if (e.code === 'F1' && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); panel.style.display = panel.style.display === 'none' ? '' : 'none'; } }, { capture: true });
panel.querySelector('#og-dusk').checked = new URLSearchParams(location.search).has('dusk');
panel.addEventListener('change', (e) => {
  if (e.target.id === 'og-look' && e.target.value) { goLook(e.target.value, { dusk: panel.querySelector('#og-dusk').checked }); markClock(); }
  if (e.target.id === 'og-dusk' && G.gymLook) goLook(G.gymLook, { dusk: e.target.checked });
});
const showVals = () => SLIDERS.forEach(([, o, k, , , st], i) => { panel.querySelector(`#og-v${i}`).textContent = (+o[k]).toFixed(st < 0.01 ? 3 : 2); });
showVals();
panel.addEventListener('input', (e) => {
  if (e.target.id === 'og-time') { clock.scale = 0; hunt.elapsed = Number(e.target.value); markClock(); return; }   // #441 the time knob, on the trip's real minutes
  if (e.target.id === 'og-clockspeed') { clock.scale = Number(e.target.value); markClock(); return; }   // #441
  const i = e.target.dataset.i; if (i == null) return; const [, o, k] = SLIDERS[i]; o[k] = Number(e.target.value); showVals();
  if (o === WOODS) G.woods?.setDensity(o.density);   // #410
  if (o === C343?.footprint && k === 'visibility') for (const c of G.clues.clues) if (c.type === 'footprint') tintPrintPair(c.object, o.visibility);   // #347 live
});
const markClock = () => {
  panel.querySelectorAll('[data-clock]').forEach((b) => b.classList.toggle('on', Number(b.dataset.clock) === clock.scale));
  const sp = panel.querySelector('#og-clockspeed'); if (sp && Number(sp.value) !== clock.scale) sp.value = clock.scale;   // #441
  const r = panel.querySelector('#og-real'); if (r) { r.classList.toggle('on', clock.scale === 1); r.textContent = `Real speed: ${clock.scale === 1 ? 'on' : 'off'}`; }   // #453
  const sv = panel.querySelector('#og-speed'); if (sv) sv.textContent = clock.scale ? `${clock.scale}×` : 'paused';
};
markClock();
panel.addEventListener('click', (e) => {
  e.stopPropagation();
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.tp) teleport(b.dataset.tp);
  if (b.dataset.drop) dropTest(Number(b.dataset.drop));
  if (b.id === 'og-pin') setPin(!WILD.pin);   // #435
  if (b.id === 'og-hop') rockHop();
  if (b.id === 'og-cull' && G.kitCull) { const on = !b.classList.contains('on'); G.kitCull.setEnabled(on); b.classList.toggle('on', on); b.textContent = `Draw near only: ${on ? 'on' : 'off'}`; }   // #420
  if (b.dataset.clock != null) { clock.scale = Number(b.dataset.clock); lapse.on = false; markClock(); }
  if (b.id === 'og-real') { clock.scale = clock.scale === 1 ? 0 : 1; lapse.on = false; markClock(); }   // #453
  if (b.dataset.playdusk) playDusk(Number(b.dataset.playdusk));   // #462
  if (b.id === 'og-timelapse') { holdClock(C.startMin); clock.scale = lapse.scale; lapse.on = true; markClock(); }   // #438
  if (b.id === 'og-startle' && gouger) gouger.enterFlee({ x: player.position.x, z: player.position.z }, 'gym: startled');
  if (b.id === 'og-tired') { player.stamina = 0.1; player.sinceSprint = 0; }   // #351
  if (b.dataset.fat) { survival.fatigue.value = Number(b.dataset.fat); const ex = G.exhaustion; if (ex && b.dataset.fat === '30') { ex.caffeine = 0; ex.crashLeft = 0; ex.spent = false; } showVals(); }   // #396
  if (b.id === 'og-coffee' && G.exhaustion) G.exhaustion.coffee += 2;
  if (b.id === 'og-canteen') { const c = survival.hydration.canteen; survival.hydration.hasCanteen = true; c.litres = 0; c.safe = true; c.purifyLeft = 0; }   // #406
  if (b.id === 'og-bottle') survival.hydration.bottles?.set(1);   // #417 the packed bottle refilled, canteen untouched
  if (b.id === 'og-dry') { const hy = survival.hydration; hy.bottles?.set(0); hy.canteen.litres = 0; }   // #395
  if (b.dataset.thirst) { survival.hydration.value = Number(b.dataset.thirst); survival.hydration.absorbing = []; }
  if (b.id === 'og-cure') { const hy = survival.hydration; if (hy.illness) { hy.illness = null; survival.health.exposure('Unsafe water', 0, 0, false); } }
  if (b.id === 'og-gmeadow' && gouger) G.gymGouger.at(L.meadow.x, L.meadow.z);
  if (b.id === 'og-gnear' && gouger) gougerAhead(15);
  if (b.id === 'og-gnear7' && gouger) gougerAhead(7);
  if (b.id === 'og-stalk' && gouger) stalkNow();   // #443
  if (b.id === 'og-reveal' || b.id === 'og-reveal-day') gougerReveal({ dusk: b.id === 'og-reveal' });   // #372
  if (b.id === 'og-baitg' && gouger) {   // #356 within smelling range of bait you drop here, out of sight behind you
    const bx = player.position.x + Math.sin(player.yaw) * 50, bz = player.position.z + Math.cos(player.yaw) * 50;
    const s = gouger.agent.grid.sample?.(bx, bz, 12) ?? { x: bx, z: bz };
    G.gymGouger.at(s.x, s.z);
  }
  if (b.id === 'og-rims' && G.clueOutlines) { G.clueOutlines.enabled = !G.clueOutlines.enabled; b.classList.toggle('on', G.clueOutlines.enabled); b.textContent = `Sign rims: ${G.clueOutlines.enabled ? 'on' : 'off'}`; }   // #487 compare
  if (b.id === 'og-route') { signs.route = !signs.route; b.classList.toggle('on', signs.route); showRoute(); }
  if (b.id === 'og-reroll' && gouger) { G.levelFlow.rerollLeads({ cryptid: gouger, cryptids, clueTrails: G.clueTrails, clues: G.clues, rand: makeRng(++signs.rerolls * 7919 + Date.now() % 100000) }); signs.found = 0; refreshRings(); showLeadSpots(); teleport('car'); }
  if (b.id === 'og-lead') goToLead();
  if (b.id === 'og-leadspots') { signs.spots = !signs.spots; b.classList.toggle('on', signs.spots); showLeadSpots(); }   // #479
  if (b.id === 'og-onrock' && C343) { C343.footprint.onRock = !C343.footprint.onRock; b.classList.toggle('on', C343.footprint.onRock); }   // #347 new prints only
  if (b.id === 'og-fit') { signs.fit = !signs.fit; if (G.trackReader) { G.trackReader.overlay = signs.fit; for (const r of G.trackReader.readings) r.mesh?.traverse((m) => { if (m.material) { m.material.depthTest = !signs.fit; m.renderOrder = signs.fit ? 12 : 0; } }); } b.classList.toggle('on', signs.fit); signs.route = signs.fit || signs.route; panel.querySelector('#og-route').classList.toggle('on', signs.route); showRoute(); }
  b.blur();
});
// ---- #343 the sign trail ---------------------------------------------------------------------------------------
const signs = { route: false, rerolls: 0, found: 0, next: 0, fit: false };
G.journal.on((ev, entry) => { if (ev === 'record' && G.clues.clues.find((c) => c.id === entry.clueId)?.cryptidId === 'gouger') signs.found++; });
const gTrail = () => gouger && G.clueTrails.trailFor(gouger);
function refreshRings() {   // levelFlow's debug rings include the leads: rebuild them for the new spots
  const lf = G.levelFlow; if (lf.debugGroup) { lf.debugGroup.removeFromParent(); lf.debugGroup = null; }
  showRoute();
}
// #352 the game paths drawn over everything (a bright line a metre up, the boulder steps as posts) with the route
let pathLines = null;
function showGamePaths(on) {
  if (!map.gamePaths) return;
  if (!pathLines) {
    pathLines = new THREE.Group(); pathLines.name = 'gym-game-paths';
    const gp = map.gamePaths, pts = [];
    for (let s = 0; s <= gp.length; s += 2) { const p = gp.at(s); pts.push(new THREE.Vector3(p.x, H(p.x, p.z) + 1.0, p.z)); }
    const mat = new THREE.LineBasicMaterial({ color: 0xff9a3a, depthTest: false, transparent: true });
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat); line.renderOrder = 11; pathLines.add(line);
    for (const st of map.pathSteps ?? []) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 4, 6), new THREE.MeshBasicMaterial({ color: st.climb ? 0x7ad0ff : 0xffe070, depthTest: false, transparent: true }));
      post.position.set(st.x, H(st.x, st.z) + 2, st.z); post.renderOrder = 11; pathLines.add(post);
    }
    G.scene.add(pathLines);
  }
  pathLines.visible = on;
}
function showRoute() { gTrail()?.showPath(G.scene, signs.route); G.levelFlow.setDebug(signs.route || G.clueTrails.debug); showGamePaths(signs.route); }
function goToLead() {   // stand on the trail 4 m short of the next lead, looking at it
  const leads = G.levelFlow.leadPlan?.leads; if (!leads?.length) return;
  const l = leads[signs.next++ % leads.length];
  const x = l.x - l.dx * 4, z = l.z - l.dz * 4, c = l.clue ?? l;
  player.position.set(x, H(x, z), z); player.velocity.set(0, 0, 0); player.yaw = face(x, z, c.x, c.z);
  player.pitch = -Math.atan2(H(x, z) + 1.6 - (c.y ?? H(c.x, c.z)), Math.hypot(c.x - x, c.z - z));   // looking at the sign itself
}
// #479 'Show lead spots': a tall bright post over each lead sign (seen through everything) and its number; the readout
// gives each one's metres along the trail from the car, and how far its sign sits off the centre line.
let leadSpots = null, leadSpotsFor = null;
function leadSpotsText() {
  const leads = [...(G.levelFlow.leadPlan?.leads ?? [])].sort((a, b) => a.s - b.s);
  return leads.map((l, i) => { const c = l.clue ?? l, off = nearestOnLine(map.trails[0], c.x, c.z).d;
    return `${i + 1}: ${Math.round(l.s)} m (${l.kind}${l.last ? ', fresh' : ''}, ${off.toFixed(1)} m off centre)`; }).join(' · ') || 'none';
}
function showLeadSpots() {
  const plan = G.levelFlow.leadPlan;
  if (leadSpots && leadSpotsFor !== plan) { leadSpots.removeFromParent(); leadSpots = null; }
  if (!leadSpots && plan) {
    leadSpots = new THREE.Group(); leadSpots.name = 'gym-lead-spots'; leadSpotsFor = plan;
    const mat = new THREE.MeshBasicMaterial({ color: 0x40e0ff, depthTest: false, transparent: true, opacity: 0.85 });
    const ring = new THREE.MeshBasicMaterial({ color: 0xffe040, depthTest: false, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    for (const l of plan.leads) {
      const c = l.clue ?? l, y = H(c.x, c.z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6, 6), mat); post.position.set(c.x, y + 3, c.z); post.renderOrder = 12;
      const r = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.8, 24).rotateX(-Math.PI / 2), ring); r.position.set(c.x, y + 0.08, c.z); r.renderOrder = 12;
      leadSpots.add(post, r);
    }
    G.scene.add(leadSpots);
  }
  if (leadSpots) leadSpots.visible = !!signs.spots;
}
G.gym343 = { signs, showRoute, goToLead, SIGN_SLIDERS, showLeadSpots };
/** #344 (gym only) How well the newest reading's cone holds the real route over its length: share of the route inside. */
export function coneFit(reading, path, cfg = READING) {
  if (reading?.wedge && path?.length) {   // #356 the share of the route's next WEDGE.length metres inside the wedge
    const w = reading.wedge, i = nearestIndex(path, w.at.x, w.at.z), p = path[i];
    if (Math.hypot(p.x - w.at.x, p.z - w.at.z) > 3) return { onRoute: false };
    let inside = 0, n = 0, metres = 0;
    for (let q = i; q + 1 < path.length && metres < WEDGE.length; q++) {
      metres += Math.hypot(path[q + 1].x - path[q].x, path[q + 1].z - path[q].z);
      n++; if (wedgeContains(w, path[q + 1].x, path[q + 1].z)) inside++;
    }
    return { onRoute: true, inside: n ? inside / n : 0, metres: Math.round(metres), toward: `${Math.round(w.angle * 180 / Math.PI)}°` };
  }
  if (!reading?.centre || !path?.length) return null;
  const i = nearestIndex(path, reading.at.x, reading.at.z), p = path[i];
  if (Math.hypot(p.x - reading.at.x, p.z - reading.at.z) > 3) return { onRoute: false };
  const j = Math.min(path.length - 1, i + 8), k = Math.max(0, i - 8);
  const fwd = (path[j].x - path[k].x) * reading.dir.x + (path[j].z - path[k].z) * reading.dir.z >= 0 ? 1 : -1;
  let inside = 0, n = 0, metres = 0;
  for (let q = i; q + fwd >= 0 && q + fwd < path.length && metres < cfg.coneLength; q += fwd) {
    const a = path[q], b = path[q + fwd]; metres += Math.hypot(b.x - a.x, b.z - a.z);
    n++; if (coneContains(reading, b.x, b.z, cfg)) inside++;
  }
  return { onRoute: true, inside: n ? inside / n : 0, metres: Math.round(metres), toward: fwd > 0 ? 'newer' : 'older' };
}
G.gym344 = { coneFit, CONE_SLIDERS };
addEventListener('keydown', (e) => { if (e.code === 'F9') { e.preventDefault(); location.reload(); } });

// ---- readouts --------------------------------------------------------------------------------------------------
const C = hunt.clockCfg;
const fmtTime = () => { const m = clockAt(hunt.elapsed, C) + Math.max(0, hunt.elapsed - C.seconds) * (C.endMin - C.startMin) / C.seconds; /* #441 on the pace */ const h = Math.floor(m / 60) % 24, mm = Math.floor(m % 60); return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
// #432 the clock's speed: trip minutes per real minute (1x in play: 12.5), and the light it has reached
const clockRate = () => clockPace(hunt.elapsed, C) * (clock.scale || 0);   // #441 the pace here (slow while dusk holds)
const lightWord = () => { const n = nightAt(hunt.clockMinutes, C); return n == null ? '' : n <= 0 ? (hunt.clockMinutes < (C.sunsetMin ?? 0) ? 'golden' : 'sunset') : n < 1 ? `light failing ${(n * 100).toFixed(0)}%` : 'night'; };
// #438 the sun: elevation and azimuth now, and how fast they move per real minute at the clock's speed (1× when paused).
// The timelapse runs 5:30 PM → 9:00 PM at 30× (375 trip min a real min: about 34 real seconds), then pauses.
const lapse = { on: false, scale: 30, stopMin: 21 * 60 };
// #462 Play dusk: 6:30 PM -> 8:30 PM at 10x or 30x play speed (about a minute / 20 s) with the camera held where it stands
// (a look spot), so the smoothness of the light can be judged. &play=10|30 starts it on load (after ?look=).
const duskRun = { on: false, from: 18 * 60 + 30, to: 20 * 60 + 30, pose: null };
function playDusk(scale) {
  holdClock(duskRun.from); G.daylight?.snap?.();
  const p = player; duskRun.pose = { x: p.position.x, y: p.position.y, z: p.position.z, yaw: p.yaw, pitch: p.pitch };
  lapse.on = false; clock.scale = scale; duskRun.on = true; markClock();
}
{
  const hu = hunt.update.bind(hunt);
  hunt.update = (dt) => {
    hu(dt);
    if (!duskRun.on) return;
    const q = duskRun.pose; player.position.set(q.x, q.y, q.z); player.velocity.set(0, 0, 0); player.yaw = q.yaw; player.pitch = q.pitch;
    if (hunt.clockMinutes >= duskRun.to) { holdClock(duskRun.to); duskRun.on = false; markClock(); }
  };
  const want = Number(new URLSearchParams(location.search).get('play'));
  if (want) document.getElementById('overlay')?.addEventListener('click', () => setTimeout(() => playDusk(want), 900), { once: true });
}
G.gymPlayDusk = Object.assign(playDusk, { run: duskRun });
const sunWord = () => {
  const m = hunt.clockMinutes, s = map.sunPath?.(m); if (!s) return '-';
  if (!s.sun) return `set · moon lights the scene${G.daylight ? ` · ${G.daylight.reaims ?? 0} shadow re-aims` : ''}`;
  const s2 = map.sunPath(m + 1), rate = clockRate() || clockPace(hunt.elapsed, C);   // #441 the pace here
  const dEl = s2?.sun ? (s2.el - s.el) * rate : 0, dAz = s2?.sun ? (s2.az - s.az) * rate : 0;
  return `el ${s.el.toFixed(1)}° az ${s.az.toFixed(1)}° · ${dEl >= 0 ? '+' : ''}${dEl.toFixed(2)}° el / ${dAz >= 0 ? '+' : ''}${dAz.toFixed(2)}° az a real min${clock.scale ? '' : ' (at 1×)'}`
    + `${s.dim < 1 ? ` · key ${Math.round(s.dim * 100)}%` : ''}${G.daylight ? ` · ${G.daylight.reaims ?? 0} shadow re-aims` : ''}`;
};
const realMinAt = (m) => (elapsedAt(m, C) / 60).toFixed(1);   // #441
// #441 how far the sun (the key light) has moved over the last real minute, and its height: the shadow-creep check
const sunLog = [];
const sunWatch = () => {
  const d = G.night?.moonDir; if (!d) return '-';
  const now = performance.now() / 1000; sunLog.push([now, d.clone()]); while (sunLog.length > 2 && now - sunLog[1][0] > 60) sunLog.shift();
  const moved = sunLog[0][1].angleTo(d) * 180 / Math.PI, span = now - sunLog[0][0];
  return `sun ${(Math.asin(Math.max(-1, Math.min(1, d.y))) * 180 / Math.PI).toFixed(1)}° up · moved ${moved.toFixed(2)}° in the last ${Math.min(60, span).toFixed(0)} s · shadow re-aims ${G.daylight?.reaims ?? 0} · grade ${(G.daylight?.u ?? 0).toFixed(3)}`;
};
const compass = (deg) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((deg % 360) + 360) % 360 / 45) % 8];
export function gougerState(g) {
  if (!g) return '-';
  if (g.state === 'flee') return 'flee';
  // #434 the danger ladder's stages (alert, display, attack) show only in the F4 AI debug
  if (g.ladder && ['alert', 'display', 'charge'].includes(g.state)) return G.aiDebug?.visible ? `${g.state} (danger ${g.ladder.stage})` : 'reacting to you (F4 shows how)';
  if (g.state === 'display') return 'huff + stamp (personal space)';   // #345
  if (g.state === 'bluff') return g.bluffPhase === 'rear' ? 'BLUFF: rearing up' : 'BLUFF: charging';   // #422
  if (g.state === 'stalk') return g.perception?.observed ? 'watched-freeze' : 'stalk (shadowing)';
  if (g.state === 'roam' && g.lyingUp) return 'lying up (day, by its bed)';   // #421
  if (g.state === 'return' && g.lyingUp) return 'back to its bed (day)';
  if (g.state === 'roam' || g.state === 'feed') return 'graze/contour';
  return g.state;
}
/** #398 (debug overlay only) each sign's real age and how far the Gouger is from it: the last one read, and the nearest few. */
export function signAges() {
  if (!G.aiDebug?.visible) return [['Sign ages', 'F4 (debug overlay) to show']];
  const gx = gouger?.agent.x, gz = gouger?.agent.z, p = player.position;
  const line = (c) => `${c.type} ${fmtAge(storyAge(c))} (${ageRead(storyAge(c)).split(',')[0].toLowerCase()})${c.gait ? ` ${c.gait}` : ''} · ${gouger ? Math.hypot(c.x - gx, c.z - gz).toFixed(0) : '-'} m to it`;
  const own = G.clues.clues.filter((c) => c.cryptidId === 'gouger');
  const last = G.trackReader?.last && own.find((c) => c.id === G.trackReader.last.id);
  const near = own.map((c) => [Math.hypot(c.x - p.x, c.z - p.z), c]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, c]) => line(c));
  const tail = G.levelFlow.leadPlan?.zone?.tail;
  return [['Last sign read', last ? line(last) : '-'], ['Nearest signs', near.join('<br>') || '-'], ['Bed', tail ? `${tail} m on round its path from the car-side lead` : '-']];
}
// #422 Stealth check: put it 15 m ahead of you, then see how close you get before it bolts (or huffs, or bluffs).
const approach = { closest: Infinity, hiddenAt: null, last: null };
function gougerAhead(d = 15) {
  if (!gouger) return;
  const x = player.position.x - Math.sin(player.yaw) * d, z = player.position.z - Math.cos(player.yaw) * d, s = gouger.agent.grid.sample?.(x, z, 6) ?? { x, z };
  gouger.brain?.reset?.(); G.gymGouger.at(s.x, s.z); gouger.lastBluff = -1e9; gouger.rear = 0; gouger.selfMove = false;
  Object.assign(approach, { closest: Infinity, hiddenAt: null, last: null });
}
G.gougerAhead = gougerAhead; G.approach = approach;
setInterval(() => {
  if (!gouger || approach.last) return;
  const d = Math.hypot(gouger.agent.x - player.position.x, gouger.agent.z - player.position.z);
  if (['flee', 'display', 'bluff', 'charge'].includes(gouger.state) || (!gouger.ladder && gouger.perception?.detected)) {   // #434 on the ladder, detected isn't a bolt
    if (approach.closest < Infinity) approach.last = { closest: approach.closest, hidden: !!approach.hiddenAt, how: gouger.state };
    return;
  }
  if (d < approach.closest) { approach.closest = d; approach.hiddenAt = player.inCover ? d : null; }
}, 100);
const ro = panel.querySelector('#og-ro');
function readouts() {
  const p = player.position, hy = survival.hydration, inj = terrainInjury;
  const gr = player.grade, dir = Math.abs(gr) < 0.02 ? 'flat' : gr > 0 ? 'uphill' : 'downhill';
  const cx = map.exit.x - p.x, cz = map.exit.z - p.z, brg = (Math.atan2(cx, -cz) * 180 / Math.PI + 360) % 360;
  const gd = gouger ? Math.hypot(gouger.agent.x - p.x, gouger.agent.z - p.z) : null;
  const rows = [
    ['Grade', `${gr.toFixed(2)} ${dir}${gr > SLOPE.minGrade ? ' · costs stamina' : ''}`],
    ['Speed factor', `${(player.speedFactor * player.slopeFactor).toFixed(2)} (ground ${player.speedFactor.toFixed(2)} × slope ${player.slopeFactor.toFixed(2)})`],
    ['Stamina', `${Math.round(player.stamina * 100)}%${player.exhausted ? ' · exhausted' : ''}${player.sprinting ? ' · sprinting' : ''} · flat sprint ${(1 / (PLAYER.staminaDrain * PLAYER.sprintDrainMul * (player.loadFactor ?? 1))).toFixed(1)} s/bar`],
    ['Fatigue', (() => { const f = survival.fatigue; return f ? `${f.value.toFixed(1)} / 100 · ${f.band} · +${((f.rate ?? 0) * 60).toFixed(1)}/min${(() => { const d = f.drivers ?? {}, m = (x) => ((x ?? 0) * 60).toFixed(1); return ` (exertion ${m(d.sprint)} · fear ${m(d.fear)}${d.owed ? ` · flat bar ${m(d.owed)}` : ''}${d.capped ? ' · capped' : ''})`; })()}` : 'off'; })()],   // #377 #482 what is driving it
    ['Exhaustion', (() => { const ex = G.exhaustion; if (!ex) return 'off'; const last = ex.log.filter((l) => l.what === 'rest').at(-1);   // #396
      return `${ex.band ?? 'fine'}${ex.sitting ? ` · SITTING ${(ex.restClock / 60).toFixed(1)} world min` : ''} · coffee ${ex.coffee}${ex.caffeine > 0 ? ` (on: ${ex.caffeine.toFixed(0)} s left)` : ''}${ex.crashLeft > 0 ? ` · crash +${ex.crashLeft.toFixed(1)} to come` : ''} · vignette ${Math.round(ex.vignette * 100)}% · stumbles ${ex.stumbles ?? 0} · rock sprains ${ex.sprains}${last ? ` · last rest ${Math.round(last.from)}→${Math.round(last.to)} in ${Math.round(last.world * (ex.minutesPerSecond ?? 0))} trip min` : ''}`; })()],
    ['Thirst', `${hy.value.toFixed(1)} / 100 · ${hy.band} · −${(HYDRATION.baseDrain * hy.drainMul * 60).toFixed(1)}/min walking${hy.cupping ? ` · DRINKING FROM HANDS (${hy.cupping.left} swallows to go)` : ''}`],
    ['Heard', (() => { const gs = G.gougerSounds; const h = gs?.heard?.at(-1); return !gs ? 'n/a' : !h ? 'nothing yet (grazing ≤35 m, crashing ≤50 m)' : `${h.name ?? h.file} · ${h.mode} · ${Math.round(h.d)} m · ${Math.round(h.bearing * 180 / Math.PI)}° from your view · ${gs.heard.length} sounds`; })()],   // #408
    ['Ill', (() => { const i = hy.illness; return !i ? `no · hands reach: ${hy.waterHere() ?? 'no water'}` : i.incubate > 0 ? `coming on: in ${(i.incubate * hy.minutesPerSecond).toFixed(1)} game min (${Math.ceil(i.incubate)} s)` : `UPSET STOMACH · ${(i.left * hy.minutesPerSecond).toFixed(1)} game min left · cramps ${i.cramps ?? 0} · thirst ×${HYDRATION.illness.thirstMul}${hy.getTired() ? ` ×${HYDRATION.tiredThirstMul} tired` : ''} · stamina cap ${Math.round(player.staminaCap * 100)}%`; })()],   // #395
    ['Water', (() => { const w = map.waterAt?.(p.x, p.z); return w ? `${w.kind} · ${w.depth.toFixed(2)} m deep · ${map.surfaceAt(p.x, p.z) === 'deep' ? 'swimming' : 'wading'}${G.lake?.aquatic ? ` (${G.lake.aquatic.mode})` : ''}` : 'dry land'; })()],   // #358
    ['Canteen', hy.hasCanteen ? `${hy.canteen.litres.toFixed(2)} L · ${hy.canteenState}` : 'none'],
    ['Carried water (#417)', `${hy.drinkable.toFixed(2)} L · ${hy.waterSummary()}`],
    ['Tired camera (#417)', (() => { const ex = G.exhaustion; if (!ex) return 'off'; return `sway ${Math.round(ex.swayK * 100)}% (from fatigue 85)${G.photo?.raise > 0.5 ? ` · ${ex.sway.speed.toFixed(1)}°/s` : ' · raise the camera'}${ex.spent ? ' · SPENT: photos blurred + tilted' : ''} · car ${ex.nearCar ? 'within 20 m: no stumbles' : 'over 20 m'}`; })()],
    ['Health', `${survival.health.value.toFixed(0)}`],
    ['Injuries', inj ? `${inj.count} · cooldown ${inj.cooldown.toFixed(1)} s${inj.scripted ? ` · scripted next${inj.warned ? ' (warned)' : ''}` : ''}` : 'off'],
    ['Footing (#430)', inj ? `${inj.footing ? 'RISKY' : 'ok'} · warning ${inj.rushFor.toFixed(1)} / ${TERRAIN_INJURY.firstAfter.toFixed(1)} s · slope ${(Math.atan(inj.slope ?? 0) * 180 / Math.PI).toFixed(0)}° (${(inj.slope ?? 0).toFixed(2)}, risky from ${(Math.atan(TERRAIN_INJURY.steep) * 180 / Math.PI).toFixed(0)}° sprinting) · warnings ${inj.warnings ?? 0}` : 'off'],
    ['Gouger', gouger ? `${gougerState(gouger)} · ${gd.toFixed(0)} m` : 'none'],
    ['Gouger hit cooldown / still (#442)', gouger?.ladder ? (() => { const L = gouger.ladder, pc = gouger.perception, S = pc?.stillCfg;
      return `${L.cooldown > 0 ? `${L.cooldown.toFixed(0)} s left: no attack` : 'no cooldown'} · ${!S ? 'stillness off' : pc.still ? 'STILL: it has lost you' : player.crouching ? `crouched, still for ${pc.stillTime.toFixed(1)} / ${S.holdSec} s` : 'not crouched'}`; })() : '-'],
    ['Woods (#410)', G.woods ? `${(G.woods.wildlife?.critters ?? []).filter((c) => !c.off).length} small + ${G.woods.deer.filter((d) => d.on).length} deer out · deer ${G.woods.deer.filter((d) => d.on).map((d) => `${d.state} ${Math.hypot(d.x - p.x, d.z - p.z).toFixed(0)} m`).join(', ') || '-'}${G.woods.heard.length ? ` · last heard: ${G.woods.heard.at(-1).kind}` : ''}` : '-'],
    ['Game path', gouger && map.gamePaths ? (() => { const n = map.gamePaths.nearest(gouger.agent.x, gouger.agent.z); return `${n.d < 4 ? 'on' : `${n.d.toFixed(0)} m off`} the ${map.gamePaths.pathAt(n.s)} · ${gouger.pathDir > 0 ? 'anticlockwise' : 'clockwise'}${gouger.state === 'flee' && gouger.fleeHow ? ` · fled ${gouger.fleeHow}` : ''}`; })() : '-'],
    ['Stealth', `${G.noisePip?.state ?? '-'}${gouger?.perception ? ` · hear ${gouger.perception.hearLevel.toFixed(2)} aware ${gouger.perception.awareness.toFixed(2)}` : ''}`],
    ['Signs found / dropped', gouger ? `${signs.found} / ${gTrail()?.dropped ?? 0}` : '-'],
    ['Sign gap', (() => { const t = gTrail(); if (!t?.gaps?.length) return '-'; const g = t.gaps, avg = g.reduce((a, b) => a + b, 0) / g.length;
      return `${t.lastGap.toFixed(0)} m between the last two · avg ${avg.toFixed(0)} m (last ${g.length}) · rate ${(C343?.signRate ?? 1).toFixed(2)}×`; })()],   // #378
    ['Underfoot', `${map.groundKind?.(p.x, p.z) ?? '-'} · prints ${C343?.footprint.onRock ? 'everywhere' : 'soil only'}${gTrail() ? ` · ${gTrail().skippedOnRock} missed on rock` : ''}`],   // #347
    ['Lead signs', (G.levelFlow.leadPlan?.leads ?? []).map((l) => `${l.kind} ${Math.round(l.s)} m`).join(' · ') || 'none'],
    ['Lead spots (along the trail from the car)', leadSpotsText()],   // #479
    ...signAges(),   // #398 behind the F4 debug overlay
    ['Track reading', (() => { const tr = G.trackReader, r = tr?.readings.at(-1); if (!r) return tr?.last ? 'one sign: find another' : 'none'; const f = signs.fit ? coneFit(r, gTrail()?.path) : null;
      return `${r.wedge ? `wedge ${Math.round(r.wedge.angle * 180 / Math.PI)}°${r.wedge.agree ? ` (${r.wedge.agree} agree)` : ''}` : r.contour ? 'contour' : 'straight'} · ${tr.readings.length} kept · lost in ${Math.max(0, (tr.aheadOf ? WEDGE.lostAfter : READING.lostAfter) - tr.since).toFixed(0)} s${f ? (f.onRoute ? ` · fit ${Math.round(f.inside * 100)}% of ${f.metres} m (${f.toward})` : ' · not on its route') : ''}`; })()],
    ['Climbable here', (() => { const sc = G.scramble; if (!sc) return 'no scramble on this map'; if (sc.active) return 'climbing…'; if (sc.falling) return 'slipping!'; const pr = sc.probe;
      return pr ? (pr.climb ? `yes · ${pr.height.toFixed(1)} m` : `no · ${pr.height.toFixed(1)} m (${pr.why.toLowerCase()})`) : 'no'; })()],
    ['Climbs / slips', G.scramble ? `${G.scramble.count} / ${G.scramble.slips}${G.scramble.lastFall ? ` · last fall ${G.scramble.lastFall.drop} m ${G.scramble.lastFall.out}` : ''}` : '-'],
    ['Car', `${Math.hypot(cx, cz).toFixed(0)} m · ${Math.round(brg)}° ${compass(brg)}`],
    ['Sun (#438)', sunWord()],
    ['Time', `${fmtTime()} · ${(hunt.elapsed / 60).toFixed(1)} real min in · clock ${clock.scale ? `${clock.scale}× = ${clockRate().toFixed(1)} trip min a real min` : 'paused'} · ${lightWord()}${hunt.elapsed < 300 ? ' (dusk holding)' : ''}${restX()}`],
    ['Sun moved (#441)', sunWatch()],
    ['Stealth (#422)', `${player.inCover ? 'HIDDEN (crouched in cover)' : player.crouching ? 'crouched, in the open' : 'standing'} · cover here ${(map.flora?.coverAt?.(p.x, p.z, 0.9) ?? 0).toFixed(2)} m · ${approach.last ? `got to ${approach.last.closest.toFixed(1)} m ${approach.last.hidden ? 'hidden' : 'in the open'} before it ${approach.last.how === 'bluff' ? 'bluff-charged' : approach.last.how === 'charge' ? 'charged you' : approach.last.how === 'display' ? 'warned you off' : 'bolted'}` : approach.closest < Infinity ? `closest so far ${approach.closest.toFixed(1)} m` : 'Gouger 15 m ahead to start'} · charges ${gouger?.attacks ?? 0}, hits ${gouger?.hits ?? 0}`],
    ['Night (#421)', (() => { const n = gouger?.night ?? null, f = G.fear; return `${n == null ? '-' : `${Math.round(n * 100)}% dark${n <= 0 ? ' (day)' : n >= 1 ? ' (night)' : ' (light failing)'}`} · fear ${f ? f.value.toFixed(0) : '-'}${f?.reasons?.length ? ` (${f.reasons.join(', ')})` : ''} · woods out ${G.woods ? Math.round(G.woods.out * 100) : '-'}%`; })()],
  ];
  ro.innerHTML = rows.map(([k, v]) => `<span>${k}</span><b${/exhausted|flee|dehydrated|ILL/.test(v) ? ' class="warn"' : ''}>${v}</b>`).join('');
}
const fallRo = panel.querySelector('#og-fall');
function fallReadout() {
  const l = player.lastLanding, r = terrainInjury?.last;
  const res = { none: 'nothing', stumble: 'stumble', sprain: 'sprain', 'bad fall': 'bad fall + limp', rushed: 'ankle (jump onto a slope)', warned: 'ankle warning' };
  fallRo.innerHTML = `<span>Last fall</span><b${r && r.result !== 'none' ? ' class="warn"' : ''}>${l ? `${l.fall.toFixed(1)} m → ${res[r?.result] ?? 'nothing'}${l.jumped ? ' (jump)' : ''}` : '—'}</b>`
    + `<span>Sprain risk</span><b${/risk|warning/.test(terrainInjury?.risk ?? '') ? ' class="warn"' : ''}>${{ warning: 'warning (sprinting on steep)', 'at risk': 'at risk (sprinting on steep)' }[terrainInjury?.risk] ?? terrainInjury?.risk ?? '—'}</b>`
    + `<span>Jump</span><b>${player.airborne ? (player.jumped ? 'in the air' : 'falling') : 'grounded'}${player.jumpDenied > 0 ? ' · too tired' : ''}${player.jumpSprained > 0 ? ' · ankle sprained: can\'t jump' : ''}${player.limping ? ` · limping${player.sprained ? ' (sprain)' : ` ${player.limpFor.toFixed(0)} s`}` : ''}</b>`;
}
// #453 the sun's readout: its height and bearing, and how far the light's direction turned over the last 20 real seconds,
// as degrees per real minute (the target is under 1 while it casts shadows), and the shadow re-aims so far
const sunHist = [];
function sunReadout() {
  const el = panel.querySelector('#og-sun'), n = G.night, d = G.daylight; if (!el || !n || !d) return;
  const now = performance.now() / 1000, dir = (n.aimDir ?? n.moonDir).clone();
  sunHist.push([now, dir]); while (sunHist.length > 2 && now - sunHist[1][0] > 20) sunHist.shift();
  const [t0, d0] = sunHist[0], span = now - t0, rate = span > 2 ? THREE.MathUtils.radToDeg(d0.angleTo(dir)) * 60 / span : 0;
  const elv = THREE.MathUtils.radToDeg(Math.asin(dir.y)), az = THREE.MathUtils.radToDeg(Math.atan2(dir.x, dir.z));
  const key = d.sun ? (d.sun.sun ? `sun, key ${(d.sun.dim * 100).toFixed(0)}%` : 'moon') : 'day sun';
  el.textContent = `Light: ${key} · elevation ${elv.toFixed(1)}° · bearing ${az.toFixed(1)}°\nTurning ${rate.toFixed(2)}°/real min (over ${span.toFixed(0)} s) ${rate < 1 ? 'OK' : 'over 1°'} · shadow re-aims ${d.reaims ?? 0}`;
}
setInterval(() => { readouts(); fallReadout(); sunReadout();
  if (lapse.on && hunt.clockMinutes >= lapse.stopMin) { lapse.on = false; clock.scale = 0; markClock(); }   // #438 the timelapse stops at 9 PM
  { const t = panel.querySelector('#og-time'); panel.querySelector('#og-tod').textContent = fmtTime(); if (t && document.activeElement !== t) t.value = hunt.elapsed; }   // #421 (#441 real seconds into the trip)
  const fi = panel.querySelector(`input[data-i="${FAT0}"]`);   // #396 the fatigue slider follows the live value
  if (fi && document.activeElement !== fi) { fi.value = survival.fatigue.value; panel.querySelector(`#og-v${FAT0}`).textContent = survival.fatigue.value.toFixed(0); } }, 100);
readouts(); fallReadout();
G.gym351 = { WALL, CLIMB_SLIDERS };
G.gym340 = { SPOTS, clock, gouger, readouts, gougerState };

// #420 Frame rate: an always-on corner readout (also with the panel hidden, F1): fps and frame time (average and worst
// over the last 2 s), draw calls and triangles for the whole frame (every pass), the kit instances drawn of all, the
// critters out and the signs drawn. Draw calls count every pass, so the renderer's info isn't reset per pass here.
{
  const box = Object.assign(document.createElement('div'), { id: 'og-fps' });
  Object.assign(box.style, { position: 'fixed', left: '8px', bottom: '64px', zIndex: 61, padding: '3px 6px', background: '#0c0b1ed0', color: '#d8e4ff', font: '12px/1.35 monospace', whiteSpace: 'pre', pointerEvents: 'none' });
  document.body.append(box);
  const info = G.renderer.info; info.autoReset = false;
  // #440 hitches: frames over 50 ms while you play (not in the flythrough, not just after a teleport), with their cause
  const placeNear = () => { const p = player.position, q = (map.places ?? []).map((c) => [c, Math.hypot(c.x - p.x, c.z - p.z)]).sort((a, b) => a[1] - b[1])[0];
    return q && q[1] < 45 ? `${q[0].name ?? q[0].id}${q[1] > 8 ? ` (${Math.round(q[1])} m)` : ''}` : `${Math.round(p.x)}, ${Math.round(p.z)}`; };
  const hitches = new HitchMeter(G.renderer, { live: () => !!document.pointerLockElement && !perfRun && !document.hidden, where: placeNear, pos: () => player.position, scene: G.scene }).wrap(G.sim);
  G.hitches = hitches;
  addEventListener('keydown', (e) => { if (e.code === 'KeyK' && e.shiftKey) hitches.reset(); });   // Shift+K: zero the counters
  const ts = []; let last = 0, shown = 0, calls = 0, tris = 0;
  const tick = (t) => {
    hitches.frame();
    if (last) { ts.push([t, t - last]); while (ts.length && t - ts[0][0] > 2000) ts.shift(); }
    last = t; calls = info.render.calls; tris = info.render.triangles; info.reset();
    G.frameStats = { calls, tris };   // #428 the last whole frame, for the &perf flythrough
    if (t - shown > 250 && ts.length) {
      shown = t;
      const ms = ts.map((x) => x[1]), avg = ms.reduce((a, b) => a + b, 0) / ms.length, worst = Math.max(...ms);
      const k = G.kitCull?.stats, crit = (G.map.wildlife?.critters ?? []).filter((c) => c.o.visible).length + (G.woods?.deer ?? []).filter((d) => d.on && d.o.visible).length;
      const signs = G.clues?.clues ?? [], drawn = signs.filter((c) => c.object.visible).length;
      box.textContent = `${(1000 / avg).toFixed(0).padStart(3)} fps  ${avg.toFixed(1)} ms (worst ${worst.toFixed(0)})\n${calls} draws  ${(tris / 1e6).toFixed(2)} M tris\n`
        + `kit ${k && CULL.enabled ? `${k.drawn}/${k.instances} (${k.shadowed ?? '-'} shadowed, to ${k.reach ?? '-'} m)` : 'all'} · critters ${crit} · signs ${drawn}/${signs.length}\n`
        + `clock ${fmtTime()} · ${clock.scale ? `${clock.scale}× (${clockRate().toFixed(1)} trip min / real min)` : 'paused'} · ${lightWord()} · night at ${realMinAt(C.darkMin ?? C.endMin)} real min${restX()}`   // #432
        + `\nambient fade ${Math.round((G.hush?.level ?? 0) * 100)}%${G.hush?.on ? ' (woods quiet)' : ''} · Gouger ${gouger ? `${gougerState(gouger)} ${Math.hypot(gouger.agent.x - player.position.x, gouger.agent.z - player.position.z).toFixed(0)} m` : '-'}`   // #443
          + (G.gougerSounds?.mode === 'stalk' && G.gougerSounds.every ? ` · next sound every ${G.gougerSounds.every.map((x) => x.toFixed(1)).join('-')} s` : '')
        + (PERF_ON ? `\n${hitches.text()}` : '')   // #440
        + (PERF_ON ? `\nbudget: avg ≤ ${PERF_BUDGET.avgMs} ms · worst ≤ ${PERF_BUDGET.worstMs} ms · draws ≤ ${PERF_BUDGET.draws} · tris ≤ ${(PERF_BUDGET.tris / 1e6).toFixed(2)} M${G.kitCull?.tiers?.length ? ` · impostors ${G.kitCull.tiers.map((x) => x.mesh.count && x.mesh.name.replace('lod-', '')).filter(Boolean).length} tiers` : ''}`
          + (perfRun ? `\nFLYTHROUGH ${perfRun.at.toFixed(1)} / ${perfRun.plan.seconds.toFixed(0)} s · ${perfRun.spot}` : '') + (G.perfRun ? `\n${verdictText(G.perfRun)}` : '') : '');
      if (PERF_ON) box.style.color = G.perfRun ? (G.perfRun.ok ? '#a0f0a0' : '#ffa080') : avg > PERF_BUDGET.avgMs || worst > PERF_BUDGET.worstMs ? '#ffc080' : '#d8e4ff';
    }
    if (perfRun) perfStep(t);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  // #428 &perf: a 30 s flythrough of the look spots, after the briefing is clicked away (or press P to run it again).
  // Each frame's time, draws and triangles are kept; at the end the corner box shows the verdict against the budget,
  // and window.__game.perfRun holds it (the capture tool reads it).
  let perfRun = null;
  const perfStart = () => {
    const keep = { p: player.position.clone(), yaw: player.yaw, pitch: player.pitch, look: G.gymLook };
    const spots = FLY.spots.filter((k) => LOOK_SPOTS[k] && SPOTS[LOOK_SPOTS[k].id]).map((k) => {
      goLook(k); return { name: k, x: player.position.x, z: player.position.z, yaw: player.yaw, pitch: player.pitch };
    });
    if (!spots.length) return false;
    holdClock(LOOK_T ?? LOOK_TIME.day);
    G.perfRun = null;
    perfRun = { plan: flyPlan(spots), t0: null, at: 0, spot: spots[0].name, frames: [], last: 0, keep };
    return true;
  };
  const perfStep = (t) => {
    const r = perfRun;
    if (r.t0 == null) r.t0 = t + FLY.warm * 1000;   // a moment to settle before counting
    r.at = Math.max(0, (t - r.t0) / 1000);
    const s = flySample(r.plan, r.at);
    G.gymLakebedHold?.(false);
    player.position.set(s.x, map.floorAt ? map.floorAt(s.x, s.z) : H(s.x, s.z), s.z); player.velocity.set(0, 0, 0);
    player.yaw = s.yaw; player.pitch = s.pitch; r.spot = s.spot;
    if (t >= r.t0 && r.last) r.frames.push({ ms: t - r.last, draws: calls, tris, spot: s.spot });
    r.last = t;
    if (s.done) {
      G.perfRun = perfVerdict(r.frames); perfRun = null;
      // #440 back where you were, and the hitch counters start from here (the flythrough's own loads don't count)
      player.position.copy(r.keep.p); player.velocity.set(0, 0, 0); player.yaw = r.keep.yaw; player.pitch = r.keep.pitch; hitches.reset();
      console.log('PERF', JSON.stringify(G.perfRun));
    }
  };
  G.perfFly = { start: perfStart, get running() { return !!perfRun; } };
  if (PERF_ON) {
    // (#440 &nofly: no flythrough at the start, for walking from a cold load; P still runs it)
    if (!new URLSearchParams(location.search).has('nofly')) document.getElementById('overlay')?.addEventListener('click', () => setTimeout(perfStart, 1500), { once: true });
    addEventListener('keydown', (e) => { if (e.code === 'KeyP' && !perfRun && document.pointerLockElement) perfStart(); });
  }
}
// #460 ?hunt: the territorial Gouger, 15 m off and hostile, with its own small panel (gyms/gougerHuntGym.js)
if (new URLSearchParams(location.search).has('hunt')) import('./gougerHuntGym.js');
